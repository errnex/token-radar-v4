'use strict';
/* Token Radar v4 dashboard. Renders window.RADAR (data.js, written by main.ts from
   the same board as board.json). No network, no fetch: every number on this page
   comes from the snapshot through lib/model.ts, and the formulas below are the
   page's own restatement of that model for the reader. */
const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const WATCH = new Set(R.watchlist);
const PER_PAGE = 25;
const M = R.model;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const usd = (n) => {
  const a = Math.abs(n);
  if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + n.toFixed(0);
};
const usd2 = (n) => (n < 0 ? '-$' : '+$') + Math.abs(n).toFixed(2);
const pct = (n, d) => (n === null || n === undefined ? 'n/a' : (n >= 0 ? '+' : '') + n.toFixed(d === undefined ? 1 : d) + '%');
const oddsPct = (o) => Math.round(o * 100) + '%';
const ageTxt = (r) => (r.age_days === null ? 'unknown age' : r.age_days >= 365 ? (r.age_days / 365).toFixed(1) + ' yr' : r.age_days + ' d');

/* The model, as this page states it. value: implied = tvl x baseMultiple x growthMult
   x maturityMult. odds: the protocol's category x age-band peer cohort, shrunk toward
   its age band's rate. econ: net $/h = (implied x odds x 7.5% / farmers - gas - fees
   - forgone yield) / 52 h. Farmers = clamp(300 x sqrt(TVL in $M), 500, 30000). */
function netClass(n) { return n >= 10 ? 'pos' : n >= 0 ? '' : 'neg'; }

const state = { view: 'board', q: '', cat: '', chain: '', verdict: '', sort: 'rank', watch: false, minNet: null, page: 1, sel: null };

function renderStats() {
  const bestNet = Math.max(...R.rows.map((r) => r.net_per_hour_usd));
  $('stats').innerHTML =
    '<div class="stat"><b>' + R.board_size + '</b><span>board rows</span></div>' +
    '<div class="stat"><b>' + R.watchlist_size + '</b><span>watchlist</span></div>' +
    '<div class="stat"><b>' + R.verdict_counts.FARM + '</b><span>FARM verdicts</span></div>' +
    '<div class="stat"><b>' + R.verdict_counts.WATCH + '</b><span>WATCH</span></div>' +
    '<div class="stat"><b>' + usd2(bestNet) + '</b><span>best net $/h</span></div>' +
    '<div class="stat"><b>' + R.as_of + '</b><span>snapshot</span></div>';
}

function renderMethod() {
  const ho = R.held_out.map((h) =>
    '<tr><td>' + esc(h.term) + '</td><td>' + h.brier_a_to_b.toFixed(4) + '</td><td>' + h.brier_b_to_a.toFixed(4) + '</td><td class="' + (h.kept ? 'kept' : 'drop') + '">' + (h.kept ? 'KEPT' : 'dropped') + '</td></tr>').join('');
  const ages = R.age_rates.map((a) =>
    '<tr><td>' + esc(a.band) + '</td><td>' + a.n + ' peers</td><td>' + a.launched + ' launched</td><td>' + Math.round(a.rate * 100) + '%</td></tr>').join('');
  $('method').innerHTML =
    '<h2>Method — fitted, then tested held-out twice, then kept or dropped</h2>' +
    '<p><b>Value.</b> <code>implied = TVL x ' + M.base_multiple + ' x growthMult x maturityMult</code>. The ' + M.base_multiple +
    ' is fitted, not chosen: the median mcap/TVL of the ' + M.base_multiple_n + ' launched peers that carry both figures. ' +
    'growthMult = 1 + clamp(7d change, -60, 120)% x 0.5. maturityMult = 0.6 + min(age, 1095d)/1095 x 0.4 (age unknown: 365d). ' +
    'Rankable rows record no token and are not a wrapped, staked, bridged or exchange product under the snapshot&rsquo;s own rule ' +
    '(categories Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC, CEX; names carrying wrapped, staked or staking; ' +
    'names beginning with an exchange&rsquo;s name; version markers), so a wrapped product of a token that already trades never ranks as a launch to come.</p>' +
    '<p><b>Odds.</b> Peers are split in two by slug hash; each term is fitted on one half and scored on the other, then swapped. ' +
    'Only the category rate, the age-band rate and their cohort survive: the fitted odds are the protocol&rsquo;s <b>category x age-band peer cohort</b> ' +
    'launched share, shrunk toward the age band&rsquo;s rate when the cohort is thin. TVL band, growth band and chain count failed and were dropped.</p>' +
    '<p><b>Farm economics, net per hour.</b> Expected payout = implied x odds x ' + (M.airdrop_share * 100) + '% of supply to farmers, split over ' +
    'farmers = clamp(300 x sqrt(TVL in $M), 500, 30000). Costs: gas $' + M.gas_eth_usd + '/tx on Ethereum, $' + M.gas_other_usd +
    ' elsewhere, ' + M.tx_per_week + ' tx/week for ' + M.farm_weeks + ' weeks, +$' + M.setup_fee_usd + ' setup, plus ' + (M.opp_apy * 100) + '% APY forgone on the farmed capital. Hours: ' + M.farm_weeks + ' weeks x ' + M.farm_hours_per_week + ' h/week = ' + (M.farm_weeks * M.farm_hours_per_week) + ' h. ' +
    'Verdict: <b>FARM</b> at net &ge; $' + M.farm_threshold_usd + '/h, <b>WATCH</b> at net &ge; $0, else <b>SKIP</b>.</p>' +
    '<div class="mgrid"><div><table class="mini"><tr><th>Held-out test (Brier, lower wins)</th><th>half A&rarr;B</th><th>half B&rarr;A</th><th></th></tr>' + ho + '</table></div>' +
    '<div><table class="mini"><tr><th>Age-band launch rate (peers&rsquo; record)</th><th>peers</th><th>launched</th><th>rate</th></tr>' + ages + '</table></div></div>';
}

function fillSelects() {
  const cats = [...new Set(R.rows.map((r) => r.category).filter(Boolean))].sort();
  const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
  $('fCat').innerHTML = '<option value="">All categories</option>' + cats.map((c) => '<option>' + esc(c) + '</option>').join('');
  $('fChain').innerHTML = '<option value="">All chains</option>' + chains.map((c) => '<option>' + esc(c) + '</option>').join('');
}

function filtered() {
  const q = state.q.trim().toLowerCase();
  let rows = R.rows.filter((r) =>
    (!q || r.name.toLowerCase().includes(q) || r.slug.includes(q)) &&
    (!state.cat || r.category === state.cat) &&
    (!state.chain || r.chains.includes(state.chain)) &&
    (!state.verdict || r.verdict === state.verdict) &&
    (!state.watch || WATCH.has(r.slug)) &&
    (state.minNet === null || r.net_per_hour_usd >= state.minNet));
  const key = state.sort;
  const by = {
    rank: (a, b) => a.rank - b.rank,
    net: (a, b) => b.net_per_hour_usd - a.net_per_hour_usd || a.rank - b.rank,
    odds: (a, b) => b.odds - a.odds || a.rank - b.rank,
    tvl: (a, b) => b.tvl_usd - a.tvl_usd || a.rank - b.rank,
    ev: (a, b) => b.gross_ev_usd - a.gross_ev_usd || a.rank - b.rank,
    growth: (a, b) => (b.change_7d || 0) - (a.change_7d || 0) || a.rank - b.rank,
  }[key];
  return rows.sort(by);
}

function rowHtml(r) {
  const g = r.change_7d === null ? 'n/a' : pct(r.change_7d);
  const gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
  return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '>' +
    '<td class="num">' + r.rank + '</td>' +
    '<td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + ' &middot; ' + esc(r.category || 'no category') + ' &middot; ' + esc(r.chains.slice(0, 2).join(', ')) + (WATCH.has(r.slug) ? ' &middot; watchlist' : '') + '</span></td>' +
    '<td class="num">' + usd(r.tvl_usd) + '</td>' +
    '<td class="num ' + gc + '">' + g + '</td>' +
    '<td class="num">' + ageTxt(r) + '</td>' +
    '<td class="num">' + usd(r.implied_value_usd) + '</td>' +
    '<td class="num">' + oddsPct(r.odds) + '<br><span style="color:var(--dim);font-size:11px">' + r.cohort_n + ' peers</span></td>' +
    '<td class="num ' + netClass(r.net_per_hour_usd) + '">' + usd2(r.net_per_hour_usd) + '</td>' +
    '<td><span class="pill ' + r.verdict + '">' + r.verdict + '</span></td></tr>';
}

function renderBoard() {
  const rows = filtered();
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  if (state.page > pages) state.page = pages;
  const slice = rows.slice((state.page - 1) * PER_PAGE, state.page * PER_PAGE);
  $('count').textContent = rows.length + ' of ' + R.board_size + ' rows';
  const body = slice.length ? slice.map(rowHtml).join('') : '<tr><td colspan="9" class="empty">No protocols match these filters.</td></tr>';
  $('board').innerHTML =
    '<table class="board"><thead><tr><th>#</th><th>Protocol</th><th style="text-align:right">TVL</th><th style="text-align:right">7d</th><th style="text-align:right">Age</th><th style="text-align:right">Implied value</th><th style="text-align:right">Launch odds</th><th style="text-align:right">Net $/h</th><th>Verdict</th></tr></thead><tbody>' + body + '</tbody></table>' +
    '<div class="pager"><button id="prev" ' + (state.page <= 1 ? 'disabled' : '') + '>Previous</button><span>Page ' + state.page + ' of ' + pages + '</span><button id="next" ' + (state.page >= pages ? 'disabled' : '') + '>Next</button></div>';
  $('board').setAttribute('aria-busy', 'false');
  const prev = $('prev'), next = $('next');
  if (prev) prev.onclick = () => { state.page--; renderBoard(); };
  if (next) next.onclick = () => { state.page++; renderBoard(); };
  $('board').querySelectorAll('tbody tr[data-slug]').forEach((tr) => {
    tr.onclick = () => { location.hash = '#/p/' + tr.getAttribute('data-slug'); };
  });
}

function renderDetail() {
  const el = $('detail');
  const r = R.rows.find((x) => x.slug === state.sel);
  if (!r) { el.innerHTML = ''; return; }
  const base = r.tvl_usd * M.base_multiple;
  const gasTx = r.chains.includes('Ethereum') ? M.gas_eth_usd : M.gas_other_usd;
  const capital = r.tvl_usd >= 5e9 ? 250 : r.tvl_usd >= 1e9 ? 150 : r.tvl_usd >= 1e8 ? 100 : 50;
  const steps = r.farm_steps.map((s) => '<li>' + esc(s) + '</li>').join('');
  el.innerHTML = '<div class="card"><h2>#' + r.rank + ' ' + esc(r.name) + ' <span class="pill ' + r.verdict + '">' + r.verdict + '</span></h2>' +
    '<p class="meta">' + esc(r.slug) + ' &middot; ' + esc(r.category || 'no category') + ' &middot; ' + esc(r.chains.join(', ')) +
    ' &middot; TVL ' + usd(r.tvl_usd) + ' &middot; 7d ' + pct(r.change_7d) + ' &middot; listed ' + (r.listed_at || 'unknown') +
    ' (' + ageTxt(r) + ', band ' + esc(r.age_band) + ') &middot; records no token' + (WATCH.has(r.slug) ? ' &middot; on the watchlist' : '') + '</p>' +
    '<div class="dgrid">' +
    '<div class="box"><h3>Value breakdown</h3><dl>' +
    '<dt>TVL x ' + M.base_multiple + ' (fitted median)</dt><dd>' + usd(base) + '</dd>' +
    '<dt>Growth multiplier</dt><dd>' + r.growth_multiplier.toFixed(2) + 'x</dd>' +
    '<dt>Maturity multiplier</dt><dd>' + r.maturity_multiplier.toFixed(2) + 'x</dd>' +
    '<dt>Implied value</dt><dd>' + usd(r.implied_value_usd) + '</dd></dl></div>' +
    '<div class="box"><h3>Peer cohort — launch odds</h3><dl>' +
    '<dt>Cohort (' + esc(r.category || 'none') + ', ' + esc(r.age_band) + ')</dt><dd>' + r.cohort_n + ' peers</dd>' +
    '<dt>Launched in cohort</dt><dd>' + r.cohort_launched + '</dd>' +
    '<dt>Age-band rate</dt><dd>' + oddsPct(r.age_rate) + '</dd>' +
    '<dt>Fitted odds</dt><dd>' + oddsPct(r.odds) + '</dd></dl></div>' +
    '<div class="box"><h3>Farm economics — net per hour</h3><dl>' +
    '<dt>Expected payout</dt><dd>' + usd(r.gross_ev_usd) + '</dd>' +
    '<dt>Farmers sharing it</dt><dd>' + r.farmers.toLocaleString('en-US') + '</dd>' +
    '<dt>Gas, fees, forgone yield</dt><dd>' + usd(r.farm_cost_usd) + '</dd>' +
    '<dt>Net per hour (' + (M.farm_weeks * M.farm_hours_per_week) + ' h)</dt><dd>' + usd2(r.net_per_hour_usd) + '</dd></dl></div></div>' +
    '<p class="econline">Priced trade: ' + oddsPct(r.odds) + ' launch odds x ' + usd(r.implied_value_usd) + ' implied x ' + (M.airdrop_share * 100) + '% to farmers / ' +
    r.farmers.toLocaleString('en-US') + ' farmers = ' + usd(r.gross_ev_usd) + ' expected, minus ' + usd(r.farm_cost_usd) +
    ' of gas at $' + gasTx + '/tx, fees and ' + (M.opp_apy * 100) + '% APY forgone on $' + capital + ' capital, over ' + (M.farm_weeks * M.farm_hours_per_week) + ' hours = <b>' + usd2(r.net_per_hour_usd) + ' per hour</b> — verdict ' + r.verdict + '.</p>' +
    '<ol class="steps">' + steps + '</ol></div>';
}

function renderCohorts() {
  const top = R.cohorts.slice(0, 16).map((c) =>
    '<tr><td>' + esc(c.category) + ' &middot; ' + esc(c.age_band) + '</td><td>' + c.n + '</td><td>' + c.launched + '</td><td>' + Math.round(c.rate * 100) + '%</td></tr>').join('');
  $('cohorts').innerHTML = '<h2 class="secttl">Peer cohorts <span>— every category x age-band cohort with its launched share; the odds model reads this table, shrunk toward the age-band rate. ' + R.cohorts.length + ' cohorts in all.</span></h2>' +
    '<div class="card"><table class="mini"><tr><th>Cohort (category &middot; age band)</th><th>Peers</th><th>Launched</th><th>Fitted odds</th></tr>' + top + '</table></div>';
}

function renderLive() {
  const rows = R.live.map((p) =>
    '<tr><td class="name"><b>' + esc(p.name) + '</b><span>' + esc(p.category || 'no category') + ' &middot; ' + esc(p.chains.slice(0, 2).join(', ')) + '</span></td>' +
    '<td class="num">' + usd(p.mcap_usd || 0) + '</td><td class="num">' + usd(p.tvl_usd) + '</td>' +
    '<td class="num ' + (p.change_7d === null ? '' : p.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(p.change_7d) + '</td></tr>').join('');
  $('live').innerHTML = '<h2 class="secttl">Live tokens <span>— their token already trades, so the board shows the market&rsquo;s own value and never ranks them. Kept apart from the pre-token board.</span></h2>' +
    '<div class="card"><table class="mini"><tr><th>Protocol</th><th style="text-align:right">Market cap</th><th style="text-align:right">TVL</th><th style="text-align:right">7d</th></tr>' + rows + '</table></div>';
}

function setView(v) {
  state.view = v;
  document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.getAttribute('data-view') === v));
  $('controls').style.display = v === 'board' ? '' : 'none';
  $('board').style.display = v === 'board' ? '' : 'none';
  $('detail').style.display = v === 'board' ? '' : 'none';
  $('cohorts').style.display = v === 'cohorts' ? '' : 'none';
  $('live').style.display = v === 'live' ? '' : 'none';
  /* The method block stays visible in every view: it is the model's proof, and the
     board screenshot must show it beside the board. */
  if (v === 'cohorts') renderCohorts();
  if (v === 'live') renderLive();
}

function applyRoute() {
  const h = location.hash || '';
  const m = h.match(/^#\/p\/([A-Za-z0-9._-]+)$/);
  const f = h.match(/^#\/f\/(.+)$/);
  if (m) {
    setView('board');
    state.sel = m[1];
    renderBoard();
    renderDetail();
    const card = document.querySelector('#detail .card');
    if (card) card.scrollIntoView();
    return;
  }
  if (f) {
    const params = new URLSearchParams(f[1].replace(/;/g, '&'));
    state.view = 'board';
    state.q = params.get('q') || '';
    state.cat = params.get('cat') || '';
    state.chain = params.get('chain') || '';
    state.verdict = params.get('verdict') || '';
    state.sort = params.get('sort') || 'rank';
    state.watch = params.get('watch') === '1';
    state.minNet = params.get('minnet') ? Number(params.get('minnet')) : null;
    state.page = 1;
    state.sel = null;
    $('q').value = state.q; $('fCat').value = state.cat; $('fChain').value = state.chain;
    $('fVerdict').value = state.verdict; $('fSort').value = state.sort; $('fWatch').checked = state.watch;
    $('fMinNet').value = state.minNet === null ? '' : String(state.minNet);
    setView('board');
    renderBoard();
    renderDetail();
    return;
  }
  setView(state.view === 'board' ? 'board' : state.view);
  renderBoard();
  renderDetail();
}

function bind() {
  document.querySelectorAll('#views button').forEach((b) => {
    b.onclick = () => { setView(b.getAttribute('data-view')); if (b.getAttribute('data-view') === 'board') renderBoard(); };
  });
  $('q').addEventListener('input', () => { state.q = $('q').value; state.page = 1; renderBoard(); });
  $('fCat').addEventListener('change', () => { state.cat = $('fCat').value; state.page = 1; renderBoard(); });
  $('fChain').addEventListener('change', () => { state.chain = $('fChain').value; state.page = 1; renderBoard(); });
  $('fVerdict').addEventListener('change', () => { state.verdict = $('fVerdict').value; state.page = 1; renderBoard(); });
  $('fSort').addEventListener('change', () => { state.sort = $('fSort').value; state.page = 1; renderBoard(); });
  $('fWatch').addEventListener('change', () => { state.watch = $('fWatch').checked; state.page = 1; renderBoard(); });
  $('fMinNet').addEventListener('change', () => { state.minNet = $('fMinNet').value === '' ? null : Number($('fMinNet').value); state.page = 1; renderBoard(); });
  window.addEventListener('hashchange', applyRoute);
}

renderStats();
renderMethod();
fillSelects();
bind();
applyRoute();
window.__shotReady = true;
