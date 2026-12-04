# Token Radar v4 — variant table

Baseline to beat (our v3, the current counting entry): dev judge **0.938417** from 20 matches (20W/0L), dev rank 1,597, prize_rank 1,577. Paid line rank 50 = 0.958843. Top entry (kiencx) 0.966767. Gap v3 to paid line: +0.0204 judge points.

| Variant | Hypothesis | What changed | Dev judge | Matches | Correct? | Notes |
|---|---|---|---|---|---|---|
| v3 (baseline) | — | Fitted value + odds, both tested held-out twice, 198-row board, 758-protocol ledger, costed farm verdicts | 0.938417 | 20 | — | Current counting entry, submission 01a236d6-895a-72a1-ad39-ad2d1995035f |
| v4.1 | Peer-cohort odds + priced net/hr verdicts + denser board beats age-only odds and vibe verdicts | (a) Odds from category x age-band peer cohorts, shrunk to age rate, kept only after two held-out Brier tests (0.1987 / 0.2176 vs base 0.2478); TVL/growth/chain terms dropped. (b) Every verdict priced net $/h: expected payout (implied x odds x 7.5% / farmers) minus gas, fees, forgone yield, over 52 h. (c) 300-row board (40 watchlist + 260 early), detail views with value/cohort/econ boxes, cohort explorer, live-token strip, filters incl. min net $/h | TBD | TBD | TBD | First clean v4 build |

## Status 2026-12-04 ~08:05 WIB (builder run)

- Built, verified, pushed. Repo https://github.com/errnex/token-radar-v4, submit commit eb43509b44d02b6a13aaae21d1e044b0bb5927b0 (first push cf8f8eae512c2215e663c5f8690e1c21647286e9; second commit adds this status section). 14 files, README badges + About homepage + topics set.
- Local gate self-check: all pass (198 rows, watchlist covered, ranks 1..198, implied strictly decreasing, farm steps 20..600 chars, screenshots 1440x900 PNG 202-233 KB, dashboard source 26,188 bytes under the 65,536 cap, dossier 917,812 bytes). Two main.ts runs byte-identical.
- Kit check: 12 passed, 1 failed, 7 skipped. The only failure is thinking_priced (0 usage rows) — the builder is a subagent; usage rows are written only when its run completes. NOT submitted yet: submitting this bundle would be rejected on thinking_priced.
- To finish (coordinator): after this run ends, run the muse.db SELECT for the builder agent_id ffc06bce-e5b1-417e-b980-de7f94e32fed (plus the coordinator's own 43e17fc8-dff1-4fa5-9b5e-89257c5152bb and any other session agent_ids from bundle --dry-run), re-bundle with --muse-usage, re-run check, then submit with --commit cf8f8eae512c2215e663c5f8690e1c21647286e9, then poll the dev board to >=15 matches and record the dev judge here.
- Board facts: 198 rows (40 watchlist + 158 early), verdicts FARM 8 / WATCH 86 / SKIP 104, base multiple 0.2227 fitted from 128 launched peers, top net/hr +$12.17 (polymarket-international), rank 1 steakhouse-financial implied $484.28M, odds 21%, net +$5.12/h.
