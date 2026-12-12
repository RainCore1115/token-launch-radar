# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/RainCore1115/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/RainCore1115/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A deterministic launch-radar model for pre-token DeFi protocols. It turns a sealed DefiLlama snapshot into a ranked, inspectable board and operator-specific usage plans. The separately listed live-token comps make the calibration evidence visible without mixing those projects into candidate ranks.

## Model: comp-calibrated radar v2

For token-recorded protocols with positive market cap and at least $5M TVL, calculate mcap/TVL and winsorize each comp to `[0.02, 4]`. Compute the global and category medians from those guarded multiples. Shrink each category toward the global median using `shrunk = n/(n+12) × categoryMedian + 12/(n+12) × globalMedian`, then apply `multiple_used = clamp(shrunk, 0.03, 1.0)`. Categories without comps use the global median before the same final clamp. Twelve global pseudo-observations reduce small-sample noise, while the comp and final clamps limit outlier influence. A single-comp category receives only 1/13 category weight. The drawer exposes the comp count, guarded category median, shrinkage weight, shrunk multiple, and final multiple used. The live-token evidence panel shows actual, unguarded mcap/TVL ratios.

Each candidate's value is `TVL × multiple_used × growthMult × maturityMult × breadthMult`. Growth is `1 + clamp(change_7d, −50, 100)/100 × 0.35`; breadth adds 1.5% per additional chain, capped at 13.5%. The maturity hump is `0.75 + 0.45 × exp(−(age−540)²/(2×620²))`: protocols around 540 days old have demonstrated persistence, while a new launch has less history and an older veteran is less likely to be a forthcoming launch. Age is measured against snapshot `as_of`; unknown dates use 365 days.

Confidence tier A means watchlist member with at least 8 category comps; B means at least 4 comps; C is otherwise. Scenario bands are 0.45–2.2× implied value for A/B and 0.3–3× for C. The board includes every watchlist member and fills to 220 with largest-TVL eligible pre-token protocols, excluding exchange, bridge, canonical bridge, and wrapped/staked products. “Records no token” means token identifiers are absent in this snapshot; it does not prove that no token exists.

## Farm plan generation

Category-specific plans cover all 38 categories on this snapshot's board, including DEXs, lending, RWA, prediction markets, and insurance. Plans prefer a lower-cost supported chain, size core positions by TVL tier, and adjust for protocol age. Every plan has 5–7 steps with a funding route, a category action, dollar budgets, a cadence in minutes per week, a duration in weeks, and risk/exit triggers. Actions require checking documented features and eligibility before funding. Age does not establish reward weighting. Capital is at risk and plans do not imply rewards.

## Run

Node 22.18 or later runs the TypeScript directly using only the standard library

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Or specify `--output <dir>`. The program writes `board.json`, `data.js`, a dashboard copy, screenshots if present, and the make.fun dossier. Add at least three real PNG/JPEG screenshots in `screenshots/` before final submission; without screenshots the program warns and skips dossier generation.

## Offline dashboard

Open `out/dashboard/index.html` directly with `file://` after generating output. It loads `../data.js` locally and uses plain HTML, CSS, and JavaScript. The snapshot statistics cover the full board. Search, category, chain, minimum TVL, confidence, and watchlist filters scope the leaders chart and board together. Header buttons sort rank, implied value, TVL, 7D change, age, and multiple with a visible direction indicator. The Top 10 chart uses linear lengths from zero; the compact board bars use `log(1 + implied)`, normalized against the board maximum.

Rows and chart bars open protocol details with factor calculations, scenarios, category rank, numbered farm plans, and facts. Cost and time chips are extracted from the plan text. Close with the × button or Esc. Deep links open a protocol with `#detail=gauntlet` or filter a category with `#filter=Risk%20Curators`.

## Data source and caveats

Input is the sealed DefiLlama protocol snapshot supplied with the bounty, including its own timestamp and source. Values are model-implied estimates derived only from snapshot figures, not circulating token prices, a promised issuance, or predictions of an actual launch. The snapshot's “no token recorded” state may be incomplete. TVL, market caps, category comps, and protocol activity can change; scenario bands are sensitivity ranges, not confidence intervals. Farm plans involve smart-contract, bridge, liquidity, liquidation, issuer, and market risks; no airdrop or financial outcome is guaranteed. No financial advice.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
