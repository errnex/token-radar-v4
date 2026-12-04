# token-radar-v4

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/errnex/token-radar-v4/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/errnex/token-radar-v4/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar v4: pre-token protocols ranked by implied value, with launch odds fitted from peer cohorts and every farm verdict priced net per hour farmed. The value multiple is the median mcap/TVL of launched peers; the odds are the protocol's category-by-age peer cohort, kept only after two held-out tests; each verdict shows expected payout against gas, fees and forgone yield per hour. A 300-row board (40 watchlist + 260 early finds), per-protocol detail views, a peer-cohort explorer and a live-token strip.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

Node 22.18 or later. Reads the sealed snapshot, writes the ranked board to out/board.json, the dashboard data to out/data.js, and copies dashboard/ and screenshots/ to out/ with out/dossier.json.

---

<sub>Entered on [make.fun](https://make.fun/?ref=zerich&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
