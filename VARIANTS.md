# Token Radar v4 — variant table

Baseline to beat (our v3, the current counting entry): dev judge **0.938417** from 20 matches (20W/0L), dev rank 1,597, prize_rank 1,577. Paid line rank 50 = 0.958843. Top entry (kiencx) 0.966767. Gap v3 to paid line: +0.0204 judge points.

| Variant | Hypothesis | What changed | Dev judge | Matches | Correct? | Notes |
|---|---|---|---|---|---|---|
| v3 (baseline) | — | Fitted value + odds, both tested held-out twice, 198-row board, 758-protocol ledger, costed farm verdicts | 0.938417 | 20 | — | Current counting entry, submission 01a236d6-895a-72a1-ad39-ad2d1995035f |
| v4.1 | Peer-cohort odds + priced net/hr verdicts + denser board beats age-only odds and vibe verdicts | (a) Odds from category x age-band peer cohorts, shrunk to age rate, kept only after two held-out Brier tests (0.1987 / 0.2176 vs base 0.2478); TVL/growth/chain terms dropped. (b) Every verdict priced net $/h: expected payout (implied x odds x 7.5% / farmers) minus gas, fees, forgone yield, over 52 h. (c) 300-row board (40 watchlist + 260 early), detail views with value/cohort/econ boxes, cohort explorer, live-token strip, filters incl. min net $/h | TBD | TBD | TBD | First clean v4 build |
