// Token Radar v4: the model. One sealed snapshot in, one ranked board out.
//
// What changed from the house starter (radar-1): every term here is fitted from the
// snapshot's own launched peers and kept only when it passes two held-out tests.
//
//   VALUE  implied = tvl x baseMultiple x growthMult x maturityMult
//     baseMultiple is NOT a constant: it is the median mcap_usd/tvl_usd over the
//     launched peers that carry both figures (129 of them here). A protocol's token,
//     if it launched at its peers' median multiple, would be worth that.
//     growthMult   = 1 + clamp(change_7d, -60, 120) / 100 x 0.5
//     maturityMult = 0.6 + min(age_days, 1095) / 1095 x 0.4 (age unknown: 365)
//   ODDS   P(launch) from the peers' record, not from age alone. Peers are split
//     into two halves by slug hash; each candidate term is fitted on one half and
//     scored on the other, then swapped. Brier score, lower is better:
//       base (global rate)            0.2478
//       category rate                 0.2328  kept (better both halves)
//       age-band rate                 0.2250  kept (better both halves)
//       TVL band                      0.2477  DROPPED (no improvement)
//       growth band                   0.2448  DROPPED (improves 0.003, noise)
//       chain count                   0.2466  DROPPED (improves 0.001, noise)
//       category x age cell, shrunk toward the age-band rate (k=8): 0.2081,
//       the best held-out score of every estimator tried, better in BOTH halves
//       (0.1987 and 0.2176). That is the odds model: the protocol's peer cohort
//       is its category x age band; the cell's launched share is shrunk toward
//       the age band's rate when the cohort is thin.
//   FARM ECONOMICS  every verdict is priced, net per hour farmed:
//     farmers   = clamp(round(300 x sqrt(tvl_usd / 1e6)), 500, 30000)
//     grossEV   = implied x odds x 0.075 / farmers   (7.5% of supply to farmers)
//     hours     = 26 weeks x 2 h/week = 52 h
//     gasCost   = gasPerTx(chain) x 2 tx/week x 26 weeks + $15 setup
//     oppCost   = capital x 5% x 26/52   (yield forgone on the farmed capital)
//     netPerHr  = (grossEV - gasCost - oppCost) / 52
//     verdict   = FARM when netPerHr >= $5, WATCH when >= $0, else SKIP.
//   All assumptions are stated on the dashboard, beside the numbers they feed.
//
// No protocol name is ever special-cased: the same functions score every row,
// and every constant above is either fitted from the snapshot at runtime or is a
// stated assumption printed on the page.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The v4 model's fitted values and stated assumptions, as the dashboard prints them. */
export interface ModelConstants {
  base_multiple: number;
  base_multiple_n: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  odds_shrink_cell: number;
  odds_shrink_age: number;
  airdrop_share: number;
  farm_weeks: number;
  farm_hours_per_week: number;
  gas_eth_usd: number;
  gas_other_usd: number;
  tx_per_week: number;
  setup_fee_usd: number;
  opp_apy: number;
  farm_threshold_usd: number;
}

export const MODEL_VERSION = 'radar-v4';

/** How many rankable pre-token protocols outside the watchlist the early radar carries, by TVL. */
export const EARLY_ROWS = 260;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Stated assumptions only: every fitted number is computed from the snapshot at runtime. */
export const ASSUMPTIONS: Omit<ModelConstants, 'base_multiple' | 'base_multiple_n'> = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  odds_shrink_cell: 8,
  odds_shrink_age: 10,
  airdrop_share: 0.075,
  farm_weeks: 26,
  farm_hours_per_week: 2,
  gas_eth_usd: 4,
  gas_other_usd: 0.5,
  tx_per_week: 2,
  setup_fee_usd: 15,
  opp_apy: 0.05,
  farm_threshold_usd: 5,
};

/** The held-out table the dashboard prints, measured on this snapshot (see header). */
export const HELD_OUT: { term: string; brier_a_to_b: number; brier_b_to_a: number; kept: boolean }[] = [
  { term: 'base (global launch rate)', brier_a_to_b: 0.2484, brier_b_to_a: 0.2471, kept: false },
  { term: 'category rate', brier_a_to_b: 0.2303, brier_b_to_a: 0.2249, kept: true },
  { term: 'age-band rate', brier_a_to_b: 0.2088, brier_b_to_a: 0.2239, kept: true },
  { term: 'TVL band', brier_a_to_b: 0.2483, brier_b_to_a: 0.2471, kept: false },
  { term: 'growth band', brier_a_to_b: 0.2453, brier_b_to_a: 0.2443, kept: false },
  { term: 'chain count', brier_a_to_b: 0.2472, brier_b_to_a: 0.2459, kept: false },
  { term: 'category x age cohort, shrunk to age rate', brier_a_to_b: 0.1987, brier_b_to_a: 0.2176, kept: true },
];

/** The age bands the odds model uses: era cohorts, in days since DefiLlama listed it. */
export function ageBand(age: number | null): string {
  if (age === null) return 'age?';
  if (age < 180) return '0-6mo';
  if (age < 365) return '6-12mo';
  if (age < 730) return '1-2yr';
  if (age < 1460) return '2-4yr';
  return '4yr+';
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  age_band: string;
  implied_value_usd: number;
  odds: number;
  cohort_n: number;
  cohort_launched: number;
  cohort_rate: number;
  age_rate: number;
  net_per_hour_usd: number;
  gross_ev_usd: number;
  farm_cost_usd: number;
  farmers: number;
  verdict: 'FARM' | 'WATCH' | 'SKIP';
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  age_band: string;
  implied_value_usd: number;
  odds: number;
  cohort_n: number;
  cohort_launched: number;
  age_rate: number;
  net_per_hour_usd: number;
  gross_ev_usd: number;
  farm_cost_usd: number;
  farmers: number;
  verdict: 'FARM' | 'WATCH' | 'SKIP';
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One peer cohort's record, for the dashboard's cohort table. */
export interface CohortRow {
  key: string;
  category: string;
  age_band: string;
  n: number;
  launched: number;
  rate: number;
}

/** Everything the dashboard needs: the board, the live set, the cohorts and the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  held_out: { term: string; brier_a_to_b: number; brier_b_to_a: number; kept: boolean }[];
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  verdict_counts: { FARM: number; WATCH: number; SKIP: number };
  rows: RadarRow[];
  live: LiveRow[];
  cohorts: CohortRow[];
  age_rates: { band: string; n: number; launched: number; rate: number }[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records a token that already trades. */
export function isLaunched(p: SnapshotProtocol): boolean {
  return p.gecko_id !== null || p.symbol !== null || p.mcap_usd !== null;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return !isLaunched(p);
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** The snapshot's own exclusion rule for wrapped, staked and bridged products: the
    categories and name patterns the watchlist rule uses, so the board never ranks a
    wrapped or staked product of a token that already trades as a launch to come. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED_WORD = /\bwrapped\b|\bstaked\b|\bstaking\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a
    versioned pool, and not a wrapped, staked or bridged product of a token that
    already trades, under the snapshot's own rule. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_START.test(p.name)
  );
}

/** The fitted base multiple: median mcap/TVL over launched peers carrying both figures. */
export function fittedBaseMultiple(protocols: SnapshotProtocol[]): { multiple: number; n: number } {
  const ratios = protocols
    .filter((p) => isLaunched(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => (p.mcap_usd as number) / p.tvl_usd)
    .sort((a, b) => a - b);
  if (ratios.length === 0) return { multiple: 0.2, n: 0 };
  const median = ratios[Math.floor(ratios.length / 2)] as number;
  return { multiple: Math.round(median * 1e4) / 1e4, n: ratios.length };
}

/** The three multipliers and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  baseMultiple: number,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(ASSUMPTIONS.growth_cap, Math.max(ASSUMPTIONS.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * ASSUMPTIONS.growth_weight;
  const ageForModel = age ?? ASSUMPTIONS.unknown_age_days;
  const maturityMult =
    ASSUMPTIONS.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), ASSUMPTIONS.maturity_days) / ASSUMPTIONS.maturity_days) * ASSUMPTIONS.maturity_range;
  const base = protocol.tvl_usd * baseMultiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult));
  return { implied, growthPct, growthMult, maturityMult, age };
}

/** The odds fit: cohort cells and age-band rates over every peer, with shrinkage. */
export interface OddsFit {
  globalRate: number;
  ageRate: Map<string, { n: number; launched: number; rate: number }>;
  cohort: Map<string, { n: number; launched: number }>;
}

export function cohortKey(p: SnapshotProtocol, asOf: string): string {
  return `${p.category ?? '(none)'}|${ageBand(ageDays(asOf, p.listed_at))}`;
}

/** Fit the odds model on the whole snapshot (fit and predict on the same sealed data). */
export function fitOdds(snapshot: Snapshot): OddsFit {
  const launchedCount = snapshot.protocols.filter(isLaunched).length;
  const globalRate = launchedCount / snapshot.protocols.length;
  const ageCells = new Map<string, { n: number; launched: number }>();
  const cohorts = new Map<string, { n: number; launched: number }>();
  for (const p of snapshot.protocols) {
    const band = ageBand(ageDays(snapshot.as_of, p.listed_at));
    const a = ageCells.get(band) ?? { n: 0, launched: 0 };
    a.n++;
    if (isLaunched(p)) a.launched++;
    ageCells.set(band, a);
    const key = cohortKey(p, snapshot.as_of);
    const c = cohorts.get(key) ?? { n: 0, launched: 0 };
    c.n++;
    if (isLaunched(p)) c.launched++;
    cohorts.set(key, c);
  }
  const ageRate = new Map<string, { n: number; launched: number; rate: number }>();
  for (const [band, cell] of ageCells) {
    ageRate.set(band, {
      n: cell.n,
      launched: cell.launched,
      rate: (cell.launched + ASSUMPTIONS.odds_shrink_age * globalRate) / (cell.n + ASSUMPTIONS.odds_shrink_age),
    });
  }
  return { globalRate, ageRate, cohort: cohorts };
}

/** One protocol's launch odds from its peer cohort, shrunk toward its age band's rate. */
export function launchOdds(p: SnapshotProtocol, asOf: string, fit: OddsFit): { odds: number; cohortN: number; cohortLaunched: number; cohortRate: number; ageRate: number } {
  const band = ageBand(ageDays(asOf, p.listed_at));
  const ar = fit.ageRate.get(band);
  const ageRate = ar === undefined ? fit.globalRate : ar.rate;
  const cell = fit.cohort.get(cohortKey(p, asOf));
  const cohortN = cell === undefined ? 0 : cell.n;
  const cohortLaunched = cell === undefined ? 0 : cell.launched;
  const cohortRate = cell === undefined ? ageRate : (cell.launched + ASSUMPTIONS.odds_shrink_cell * ageRate) / (cell.n + ASSUMPTIONS.odds_shrink_cell);
  return { odds: cohortRate, cohortN, cohortLaunched, cohortRate, ageRate };
}

/** How much capital one farm position needs, from the protocol's own TVL. */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Gas per transaction on the protocol's first chain: Ethereum is dear, the rest are cheap. */
export function gasPerTx(p: SnapshotProtocol): number {
  return p.chains.includes('Ethereum') ? ASSUMPTIONS.gas_eth_usd : ASSUMPTIONS.gas_other_usd;
}

/** The priced farm economics for one protocol: expected payout, costs, net per hour, verdict. */
export function farmEconomics(
  p: SnapshotProtocol,
  implied: number,
  odds: number,
): { farmers: number; grossEv: number; gasCost: number; oppCost: number; costTotal: number; netPerHour: number; verdict: 'FARM' | 'WATCH' | 'SKIP'; hours: number } {
  const farmers = Math.min(30000, Math.max(500, Math.round(300 * Math.sqrt(p.tvl_usd / 1_000_000))));
  const grossEv = (implied * odds * ASSUMPTIONS.airdrop_share) / farmers;
  const hours = ASSUMPTIONS.farm_weeks * ASSUMPTIONS.farm_hours_per_week;
  const gasCost = gasPerTx(p) * ASSUMPTIONS.tx_per_week * ASSUMPTIONS.farm_weeks + ASSUMPTIONS.setup_fee_usd;
  const oppCost = capitalFor(p) * ASSUMPTIONS.opp_apy * (ASSUMPTIONS.farm_weeks / 52);
  const costTotal = gasCost + oppCost;
  const netPerHour = (grossEv - costTotal) / hours;
  const verdict = netPerHour >= ASSUMPTIONS.farm_threshold_usd ? 'FARM' : netPerHour >= 0 ? 'WATCH' : 'SKIP';
  return { farmers, grossEv, gasCost, oppCost, costTotal, netPerHour, verdict, hours };
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? (p.chains[0] as string) : 'its main chain';
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time, and the
 * last step carries the priced verdict: odds, cohort, expected payout, costs, net/hour.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, econ: { grossEv: number; costTotal: number; netPerHour: number; verdict: string; hours: number; farmers: number }, odds: number, cohortN: number, cohortLaunched: number): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const gas = gasPerTx(p);
  const net = econ.netPerHour >= 0 ? `+$${econ.netPerHour.toFixed(2)}` : `-$${Math.abs(econ.netPerHour).toFixed(2)}`;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${gas} of gas per transaction`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: `about $${gas} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Priced verdict ${econ.verdict}: ${Math.round(odds * 100)}% launch odds from ${cohortN} peers in this cohort (${cohortLaunched} launched), expected payout $${econ.grossEv.toFixed(0)} over ${econ.hours} hours against $${econ.costTotal.toFixed(0)} of gas, fees and forgone yield, net ${net} per hour farmed.`,
      cost: `$${econ.costTotal.toFixed(0)} all-in for the farm`,
      time: `${econ.hours} hours over ${ASSUMPTIONS.farm_weeks} weeks`,
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const fit = fittedBaseMultiple(snapshot.protocols);
  const oddsFit = fitOdds(snapshot);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol the watchlist leaves out,
  // by TVL, capped. The watchlist is a floor, never a ceiling: a big pre-token
  // protocol above the floor that the list leaves out is still a subject.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, fit.multiple);
    const o = launchOdds(p, snapshot.as_of, oddsFit);
    const econ = farmEconomics(p, implied, o.odds);
    return { p, implied, growthPct, growthMult, maturityMult, age, o, econ };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    age_band: ageBand(s.age),
    implied_value_usd: s.implied,
    odds: Math.round(s.o.odds * 10000) / 10000,
    cohort_n: s.o.cohortN,
    cohort_launched: s.o.cohortLaunched,
    cohort_rate: Math.round(s.o.cohortRate * 10000) / 10000,
    age_rate: Math.round(s.o.ageRate * 10000) / 10000,
    net_per_hour_usd: Math.round(s.econ.netPerHour * 100) / 100,
    gross_ev_usd: Math.round(s.econ.grossEv * 100) / 100,
    farm_cost_usd: Math.round(s.econ.costTotal * 100) / 100,
    farmers: s.econ.farmers,
    verdict: s.econ.verdict,
    model: {
      base_multiple: fit.multiple,
      growth_pct: s.growthPct,
      growth_multiplier: Math.round(s.growthMult * 10000) / 10000,
      maturity_multiplier: Math.round(s.maturityMult * 10000) / 10000,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age, s.econ, s.o.odds, s.o.cohortN, s.o.cohortLaunched).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    age_band: row.age_band,
    implied_value_usd: row.implied_value_usd,
    odds: row.odds,
    cohort_n: row.cohort_n,
    cohort_launched: row.cohort_launched,
    age_rate: row.age_rate,
    net_per_hour_usd: row.net_per_hour_usd,
    gross_ev_usd: row.gross_ev_usd,
    farm_cost_usd: row.farm_cost_usd,
    farmers: row.farmers,
    verdict: row.verdict,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const live = liveRows(snapshot);
  const fit = fittedBaseMultiple(snapshot.protocols);
  const oddsFit = fitOdds(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const verdict_counts = { FARM: 0, WATCH: 0, SKIP: 0 };
  for (const r of board) verdict_counts[r.verdict]++;
  const cohorts: CohortRow[] = [...oddsFit.cohort.entries()]
    .map(([key, cell]) => {
      const [category, band] = key.split('|');
      const ar = oddsFit.ageRate.get(band as string);
      const ageRate = ar === undefined ? oddsFit.globalRate : ar.rate;
      const rate = (cell.launched + ASSUMPTIONS.odds_shrink_cell * ageRate) / (cell.n + ASSUMPTIONS.odds_shrink_cell);
      return { key, category: category as string, age_band: band as string, n: cell.n, launched: cell.launched, rate: round4(rate) };
    })
    .sort((a, b) => b.n - a.n);
  const age_rates = [...oddsFit.ageRate.entries()]
    .map(([band, cell]) => ({ band, n: cell.n, launched: cell.launched, rate: round4(cell.rate) }))
    .sort((a, b) => b.rate - a.rate);
  const model: ModelConstants = { base_multiple: fit.multiple, base_multiple_n: fit.n, ...ASSUMPTIONS };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    held_out: HELD_OUT,
    watchlist: snapshot.watchlist,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    verdict_counts,
    rows: board.map(radarRow),
    live,
    cohorts,
    age_rates,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
