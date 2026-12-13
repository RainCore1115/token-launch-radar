# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/RainCore1115/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/RainCore1115/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

## Evidence · v2

Computed only from the sealed DefiLlama snapshot **2026-11-14**, with **758/758 protocols accounted for**, **220 board rows**, and **104 live-token calibration comps**. Pooled five-fold held-out valuation error is **0.717391 dex** median absolute log10 error (**92.1517% median APE**); only **27/104 = 25.9615%** of held-out market caps fall inside the fixed **0.45–2.2×** scenario band. This is weak valuation accuracy and low band coverage: these estimates are exploratory comparisons, and the bands are not calibrated confidence intervals. The single-snapshot age split has **0.684988 dex**, **89.6234% median APE**, and **11/39 = 28.2051%** band coverage.

Snapshot token-recorded propensity has **OOF AUC 0.638966, Brier 0.232385, log loss 0.657076**, versus **in-sample AUC 0.654282, Brier 0.228423, log loss 0.647833**. The target base rate is **416/758 = 54.8813%**. These are diagnostics of token records in the current snapshot, not future issuance probabilities. Calibration bootstrap uses **200 category-stratified resamples**, **mulberry32 seed 20261114**. Every row includes structured cost assumptions, gross break-even reward, propensity, rank p10/p50/p90, and implied p10/p90. All calculations and audit predictions are exported in `board.json` and `data.js`; the dashboard leads with the evidence strip.

## 1. Every protocol accounted for

Classification is exclusive, in this order: **selected board → excluded category/name → eligible live-token comp → token recorded but not comp → pre-token outside TVL selection**. Watchlist membership is a separate annotation, not another bucket. All 40 watchlist entries are selected first, including any potential token/category override; eligible pre-token protocols then fill the board to 220 in descending TVL order, with slug ties. The current watchlist has no token/exclusion conflicts.

| Exclusive bucket | Count | Detail |
|---|---:|---|
| Board candidate | 220 | 40 watchlist + 180 TVL-selected |
| Live-token comp | 104 | Token identifier, positive market cap, TVL ≥ $5M; no exclusion |
| Token recorded, not comp | 241 | 241 missing/nonpositive market cap only; 0 TVL < $5M only; 0 both |
| Excluded category/name | 174 | CEX 56; Bridge 55; Canonical Bridge 32; wrapped/staked/staking name 31 |
| Pre-token not selected | 19 | Eligible, outside TVL selection |
| **Total** | **758** | **220 + 104 + 241 + 174 + 19 = 758** |

The exclusion first checks exact categories CEX/Bridge/Canonical Bridge, then the case-insensitive whole words `wrapped|staked|staking` in the name. This preserves the existing name rule; it does not blanket-exclude the Liquid Staking category. `gecko_id != null OR symbol != null` defines a token record (empty strings count as records; null/undefined do not). Snapshot records may be incomplete. The snapshot minimum TVL is $5,007,171, so the below-$5M reasons currently have zero members.

`evidence.accounted.assignments` exports every slug, bucket, reason, and watchlist flag. Only the **104-member live-token comp bucket** trains calibration; 24 v1 comps that now fall into exclusions are removed. `live` remains the top 24 calibration comps by actual snapshot market cap, with unguarded actual multiples.

## 2. Comp calibration and held-out validation

For each training comp, winsorize mcap/TVL to `[0.02, 4]`. Recompute the training global median and each category median, then shrink with `shrunk = n/(n+12) × categoryMedian + 12/(n+12) × globalMedian`. Use `multiple_used = clamp(shrunk, 0.03, 1.0)`. A category absent from training uses the training global median before the same clamp. Twelve global pseudo-observations reduce small-category instability. The full-data guarded global median is **0.2045723603×**.

Deterministic five-fold assignment hashes **UTF-8 slug bytes with unsigned 32-bit FNV-1a** (offset **2166136261**, prime **16777619**, XOR each byte then `Math.imul`, unsigned after each multiplication), then takes **hash % 5**. Each fold recalculates all medians, sample counts, shrinkage, and final clamps using only the other four folds. Predictions are **TVL × calibrated multiple**, with **no growth, maturity, or breadth factors**, to test the multiple calibration in isolation. Actual market caps remain unguarded. No constants are tuned on test folds.

| Evaluation | Train | Test | Median \|log10(pred/actual)\| | Median APE | 0.45–2.2× coverage |
|---|---:|---:|---:|---:|---:|
| Fold 0 | 77 | 27 | 0.813673 | 96.4133% | 25.9259% |
| Fold 1 | 83 | 21 | 0.667259 | 83.6603% | 28.5714% |
| Fold 2 | 90 | 14 | 0.784333 | 89.2120% | 28.5714% |
| Fold 3 | 82 | 22 | 0.700697 | 137.6811% | 18.1818% |
| Fold 4 | 84 | 20 | 0.646766 | 85.5978% | 30.0000% |
| **Pooled OOF** | — | **104** | **0.717391** | **92.1517%** | **25.9615%** |
| Age split | 40 | 39 | 0.684988 | 89.6234% | 28.2051% |

Metrics pool individual held-out predictions, rather than average fold medians. APE is `abs(pred/actual − 1)`. Coverage tests `0.45 × pred ≤ actual ≤ 2.2 × pred`. A log error of 0.717391 dex corresponds to roughly **5.22× multiplicative discrepancy**.

The age split uses the median valid `listed_at`, **2024-05-01**: 40 older/equal-date comps train and 39 newer comps test; **25 missing-date comps are excluded from this split only**. All market caps and TVL still come from the same sealed snapshot. This is **single-snapshot CV and pseudo walk-forward**, not true historical walk-forward or an out-of-time price backtest. Per-comp predictions are exported for independent recomputation.

Each candidate's value uses the full-data calibration: `TVL × multiple_used × growthMult × maturityMult × breadthMult`. Growth is `1 + clamp(change_7d, −50, 100)/100 × 0.35`; breadth adds 1.5% per extra chain, capped at 13.5%. Maturity is the heuristic `0.75 + 0.45 × exp(−(age−540)²/(2×620²))`; it is not a learned issuance relationship. Age uses snapshot `as_of`, with 365 days for absent/invalid dates. Confidence tier A means watchlist + at least 8 category comps, B at least 4 comps, C otherwise. These are evidence tiers, not empirical probability levels. Board scenario bands are 0.45–2.2× for A/B and 0.3–3× for C; CV consistently tests the requested fixed 0.45–2.2× band, not those tier-dependent widths.

## 3. Snapshot token-recorded propensity

Logistic regression uses all 758 protocols, with target **has token record**, and features in this order: `log10(max(1, TVL))`, `age_days`, chain count, raw snapshot `change_7d`, and `change_7d_missing`. Missing/nonfinite change becomes zero with indicator 1; absent/invalid age becomes 365. Standardize every feature with **training-only population mean and standard deviation**, using std 1 for constant columns. Full refit uses all rows. Sort slugs by code-unit order before optimization.

Use **full-batch gradient descent**, **learning rate 0.1**, **2,000 iterations**, **L2 0.01**, all-zero initialization, stable sigmoid, and unpenalized intercept. Objective: `mean(binary cross entropy) + 0.01/2 × sum(coefficients²)`. Five-fold assignment is the same FNV-1a rule as valuation. AUC gives exact ties half credit; log loss clips probabilities to `[1e-15, 1−1e-15]` for scoring only.

| Evaluation | n | Positive / negative | AUC | Brier | Log loss | Base rate |
|---|---:|---:|---:|---:|---:|---:|
| In-sample | 758 | 416 / 342 | 0.654282 | 0.228423 | 0.647833 | 54.8813% |
| Pooled OOF | 758 | 416 / 342 | 0.638966 | 0.232385 | 0.657076 | 54.8813% |

Every board row's `token_recorded_propensity` comes from the **full-data refit**. Training means/stds, coefficients/intercepts, settings, and per-fold metrics are exported under `evidence.odds`. OOF metrics use held-out predictions. **This is snapshot token-recorded propensity, not probability of future token issuance or an airdrop**, and it does not affect implied-value ranks.

## 4. Costed farm plans

All costs are **fixed planning assumptions**, not measured snapshot fees or live quotes. Select the first supported chain in this fixed order: Base, Arbitrum, Solana, BNB Chain, Optimism, Polygon, Avalanche, Ethereum; unknown chains sort by code unit and use a higher fallback allowance. This is not a measured-cheapest claim.

| Chain type | Networks | Gas / transaction | Fee / transaction |
|---|---|---:|---:|
| EVM L2 | Base, Arbitrum, Optimism | $0.50 | $1.00 |
| Solana | Solana | $0.10 | $0.50 |
| Other L1 | BNB Chain, Polygon, Avalanche | $1.00 | $1.50 |
| Ethereum L1 | Ethereum | $10.00 | $3.00 |
| Unknown | Unrecognized / no network listed | $15.00 | $5.00 |

Usage budgeting horizon is **10 weeks**, with **4 entry/exit transactions** plus category transactions per week. Default: two 15-minute sessions and 2 transactions weekly. DEX: two 15-minute sessions, 3 transactions; derivatives: three 15-minute sessions, 3 transactions; basis trading: two 20-minute sessions, 2 transactions; liquid staking/staking pools: one 15-minute session, 1 transaction. Time is valued at **$25/hour**. The horizon is a budget assumption, not token timing.

Modeled capital uses the lower end of the existing range: TVL >$1B → **$500** ($500–$2,000); ≥$100M → **$250** ($250–$1,000); otherwise **$100** ($100–$500). Principal remains separately at risk. `total_cost_usd = estimated_gas_usd + estimated_fees_usd + time_cost_usd`; `break_even_reward_usd = total_cost_usd`; `break_even_bps = total_cost_usd / implied_value_usd × 10,000`. It is a gross accounting threshold, not an expected reward allocation. Nonpositive/nonfinite implied denominators return null bps.

Example **Steakhouse Financial**: $500 principal separate; 24 transactions on Base; $12 gas + $24 fees + $125 time (30 min/week × 10 weeks at $25/hour) = **$161 total cost and gross break-even**, **0.001036 bps** of its $1,554,580,078 implied value. Sentora Curator costs **$139.40**; Gauntlet **$161**.

No offsets for yield, points, or rewards. Costs exclude principal losses, impermanent loss, liquidation, slashing, depegs, bridge/on-ramp costs, slippage, financing, insurance premiums, taxes, variable fees beyond the flat allowance, capital opportunity cost, and extra research/setup time. Category-specific farm steps use the same structured budget/cadence/duration assumptions, with eligibility and exit checks. `FARM_COST_ASSUMPTIONS` is exported under `evidence.farm_assumptions`; each row has `farm_cost` and `farm_steps`.

## 5. Bootstrap rank sensitivity

Use **mulberry32 seed 20261114**, **B=200**, and sample comps **with replacement within each category**, preserving category sample counts. Sort category names and comp slugs by code unit for deterministic draw order. Recompute global/category calibration, board implied values, and ranks on every replicate. Precompute each row's `TVL × growth × maturity × breadth` once. Rank ties use descending TVL then slug, matching the board. Quantiles use linear interpolation at `(N−1)q`.

| Baseline rank | Protocol | Rank p10 / p50 / p90 | Implied p10 / p90 |
|---|---|---|---|
| 1 | Steakhouse Financial | 1 / 1 / 1 | $1.432645B / $1.781764B |
| 2 | Sentora Curator | 2 / 2 / 2 | $1.330574B / $1.654820B |
| 3 | Gauntlet | 3 / 3 / 3 | $0.843416B / $1.048947B |

**216/220 rows** have different rank p10/p90. For example, baseline #5 USDD has rank **5 / 6 / 7**, with implied **$202.552M–$322.031M**. The top three share the Risk Curators calibration, which has only one comp; stratified resampling cannot reveal additional within-category diversity there. Their unchanged ranks do not establish certainty. These intervals capture only **calibration sampling sensitivity** conditional on the current candidate set, snapshot, and fixed non-multiple factors; they are not full statistical confidence intervals or future market/rank forecasts.

## Run and offline dashboard

Node 22.18+ runs the TypeScript with only the standard library:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Or use `--output <dir>`. Output includes backward-compatible `rows/live/stats` plus `evidence`, `as_of`, `source`, and `floor_usd` in `board.json`; identical model data in `data.js`; dashboard; screenshots; and dossier when screenshots exist. No wall clock or unseeded randomness enters model output. Re-running the same snapshot must produce byte-identical `board.json` and `data.js`.

Open `out/dashboard/index.html` with **file://**. There are **no external HTTP resources**. Evidence tiles come first; expand the evidence section for exclusive accounting, validation, propensity metrics, and chain cost assumptions. Search/category/chain/TVL/confidence/watchlist filters scope both the leaders chart and board. Header buttons sort rank, implied value, TVL, 7D change, age, and multiple. Top 10 bars use a linear zero-based scale; compact row bars use `log(1 + implied)`. Every value is also available as text. The single-series chart palette is validated for its dark surface.

Click a row or chart bar for rank/valuation sensitivity, propensity, structured cost table, factor calculations, farm steps, and facts. Close with × or Esc. Deep links support `#detail=gauntlet` and `#filter=Risk%20Curators`.

`vendor/makefun-board.ts` is unchanged. Its `buildDossier` does not validate `board.json`; it reads only dashboard source and screenshots. A compact, computed `dashboard/00-evidence.json` sorts first so the **65,536-byte dossier text cap** includes the actual evidence. Full row/audit data remain in root `board.json`/`data.js` rather than inflating the source dossier. Existing screenshot size/count caps remain enforced. No make.fun submission is performed by this program.

Validation on this snapshot: two complete runs produced byte-identical `board.json`, `data.js`, and `dossier.json`; reversing protocol/watchlist input order also preserved model results. Board SHA-256: `35bd17464656da510ab737f3c103a9acf63400340af23b8f8420ac862f7a685c`. Independently recomputed held-out and age-split predictions/metrics, all 220 cost identities, and interval ordering passed. Observed full-model runtime was **0.916 seconds**, including bootstrap; the **220 × 200 bootstrap alone took 0.162 seconds** on this machine (timing is observational and is not serialized into model output).

Three screenshots were recaptured with local Chromium headless at **1440×900**: board, detail with cost table, and filtered Risk Curators board. Evidence remains visible. Browser checks covered filtering, empty results, details, Esc, evidence expansion, and deep links, with **zero page errors and zero external HTTP requests**. Dossier source text is **60,384 bytes**, below the 65,536-byte cap, with **no truncation**; every screenshot is below 524,288 bytes.

## Data limits

Only the sealed snapshot and explicit model/cost assumptions are used. No external observations, invented historical data, launch dates, or promised rewards. TVL and market caps can change or overlap across protocols; total implied is a sum of row estimates. Token records may be incomplete. Farm actions involve contract, bridge, liquidity, liquidation, issuer, and market risks. No financial advice.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
