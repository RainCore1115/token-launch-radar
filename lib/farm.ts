export type FarmProtocol = { name: string; category: string | null; chains: string[]; tvl_usd: number };

const supportedTemplates: Record<string, string[]> = {
  Dexs: [
    'For funding, {routeCost}; verify the pair and withdrawal route before entry.',
    'Use a position within {tier} for a genuine swap or liquid-pair LP on {name}; check pool depth and fees first.',
    'Review swaps or the LP in {cadence}; rebalance a concentrated range only after price leaves your selected range. The transaction allowance is a budget, not an activity quota.',
    'Keep the core position within {tier}; scale only after confirming liquidity and withdrawal access, and do not manufacture volume.',
    '{budget}',
    'Withdraw if pool depth collapses, contract or admin controls change unexpectedly, or impermanent loss exceeds your limit; activity does not guarantee an airdrop.'
  ],
  Lending: [
    'For funding, {routeCost}; confirm the lending market and keep a separate repayment buffer.',
    'Supply a liquid asset to {name} with a {tier} core position; borrow only a small amount if the market supports it and keep health factor above 2.0.',
    'Check rates, utilization, and collateral conditions in {cadence}; repay rather than chase a temporarily higher rate.',
    '{budget}',
    'Test deposits and withdrawals with a small amount first, then scale only if liquidity and the exit path are adequate.',
    'Repay and exit if oracle, liquidity, or liquidation conditions worsen; protocol use does not promise rewards or a token distribution.'
  ],
  Derivatives: [
    'For funding, {routeCost}; verify margin, liquidation, and settlement rules before depositing.',
    'Use a {tier} maximum trading float on {name}; keep leverage low or zero and confirm the market is liquid enough to exit.',
    'Review trades in {cadence}; check funding, fees, and total exposure before each order and avoid artificial churn.',
    '{budget}',
    'Start with a small test trade and record execution and slippage; do not add size to recover losses.',
    'Stop and close positions if funding becomes abnormal, liquidity thins, or platform risk rises; no token distribution is assured.'
  ],
  Yield: [
    'For funding, {routeCost}; test a small transfer before moving the main allocation.',
    'If {name} has a transparent, liquid strategy, start with a {tier} deposit and verify assets, fees, and withdrawal terms before entry.',
    'Review yield and allocations in {cadence}; claim or compound only when the expected benefit exceeds transaction costs.',
    '{budget}',
    'Keep a written record of net yield and changes in strategy exposure; do not assume displayed rates will persist.',
    'Exit if withdrawals queue, strategy exposure changes materially, or net yield turns negative; points and rewards are not guaranteed.'
  ],
  'Yield Aggregator': [
    'For funding, {routeCost}; verify approvals, deposits, and the exit transaction.',
    'If {name} exposes an understandable vault, start with a {tier} deposit and compare its net yield and risks with underlying venues.',
    'Check allocations, fees, and withdrawal liquidity in {cadence}; avoid needless churn or stacked opaque leverage.',
    '{budget}',
    'Test the withdrawal path with a small amount and note any lock, queue, or redemption restrictions before scaling.',
    'Withdraw on material strategy or control changes, prolonged withdrawal delays, or loss beyond your limit; no airdrop is promised.'
  ],
  RWA: [
    'Check jurisdiction and eligibility for {name} before funding; {routeCost}.',
    'If eligible and the asset terms are clear, make a small allocation within a {tier} cap and retain subscription and redemption records.',
    'Review statements, issuer notices, allocation, and redemption terms within {cadence}.',
    '{budget}',
    'Check identity, lockups, fees, issuer, and redemption process directly before each new allocation; do not rely on assumed features.',
    'Use only documented redemption channels and exit if issuer, jurisdiction, custody, or redemption risk becomes unacceptable; no token outcome is guaranteed.'
  ],
  'Risk Curators': [
    'For funding, {routeCost}; first verify the vault and a small-deposit withdrawal path.',
    'If {name} offers a clearly documented curated vault, start with a {tier} position and inspect its underlying markets and curator limits.',
    'Review utilization, borrow concentration, collateral quality, and published curator changes in {cadence}.',
    '{budget}',
    'Add capital only after checking liquidity and limits; do not infer protections or incentives that are not documented.',
    'Withdraw if concentration rises, risk parameters change, or liquidity thins; incentives and airdrops are uncertain.'
  ],
  'Liquid Staking': [
    'For funding, {routeCost}; check supported assets and unstaking queues before entry.',
    'If {name} supports the intended asset, use a {tier} stake and hold its receipt token without unnecessary looping.',
    'Check exchange rate, validator concentration, and exit terms in {cadence}; claim only when net of fees.',
    '{budget}',
    'Confirm that the receipt token and redemption route are usable on your chosen network before adding funds.',
    'Exit if peg discount, validator/slashing exposure, or queue duration becomes unacceptable; no distribution is guaranteed.'
  ],
  CDP: [
    'For funding, {routeCost}; verify collateral and debt assets before a small test mint.',
    'If {name} supports the intended collateral, keep a {tier} position and maintain a conservative collateral ratio above 200%; mint only what you can repay.',
    'Check collateral value, oracle status, and liquidation price in {cadence}; top up early rather than near liquidation.',
    '{budget}',
    'Keep repayment assets available and verify the close-position path before opening the CDP.',
    'Repay and close if oracle, peg, or liquidation risk grows; participation does not ensure tokens.'
  ],
  'Basis Trading': [
    'For funding, {routeCost}; verify funding, borrow, and settlement costs first.',
    'If both legs are supported and liquid on {name}, open a small delta-managed basis position within a {tier} capital cap.',
    'Review the position in {cadence}; measure net carry after funding, borrow, and execution fees before rebalancing.',
    '{budget}',
    'Test each leg and its exit liquidity separately; avoid the trade if one leg cannot be closed reliably.',
    'Close if basis reverses, margin headroom shrinks, or liquidity degrades; no airdrop is certain.'
  ],
  'Onchain Capital Allocator': [
    'For funding, {routeCost}; inspect the underlying venues first.',
    'If {name} documents its allocation and exits, start with a diversified amount within a {tier} cap and record each exposure.',
    'Review allocations in {cadence}; adjust weights only for measurable risk, liquidity, or net-yield changes.',
    '{budget}',
    'Test the allocator withdrawal and inspect any underlying lockups before increasing the position.',
    'Exit if venues, allocator controls, or redemption access change materially; rewards are never guaranteed.'
  ],
  'Staking Pool': [
    'For funding, {routeCost}; verify the asset, lock duration, and unstake mechanics.',
    'If {name} supports the intended pool and its terms are clear, stake within a {tier} cap and avoid borrowing against it.',
    'Check pool status, validator health, and stated reward accrual in {cadence}; compound only when net-positive.',
    '{budget}',
    'Confirm whether withdrawals are immediate, queued, or locked and retain enough liquid funds for other obligations.',
    'Stop adding if validator health, pool liquidity, or lock rules deteriorate; no token outcome is promised.'
  ]
};

const categoryActions: Record<string, string> = {
  'Anchor BTC': 'Check the documented BTC anchor, custody model, and redemption route; if supported, make one small test deposit and record the backing evidence.',
  'CDP Manager': 'If a manager interface and its supported CDPs are documented, compare collateral ratios and test a small position; otherwise do not deposit.',
  'CeDeFi': 'Verify which operations are custodial versus on-chain; if the custody and withdrawal terms are acceptable, complete one small, documented transaction.',
  Chain: 'Use the chain only for a small test transfer and one ordinary on-chain action; verify the official network details and fee asset first.',
  'Collateral Markets': 'If a market for the selected collateral is live, inspect oracle, LTV, and liquidation parameters, then supply only a small amount.',
  'Cross Chain Bridge': 'If a bridge route is supported, transfer a small test amount, verify destination receipt, and record fees and finality before any larger transfer.',
  'Crypto Card Issuer': 'Check country, identity, card, and fee eligibility; if available, make one small ordinary purchase and reconcile its settlement.',
  'Decentralized BTC': 'If the BTC representation and redemption design are documented, test only a small amount and verify the conversion and exit path.',
  'Dual-Token Stablecoin': 'Read both token mechanisms and stress conditions; if mint and redemption are available, test a small amount and avoid relying on a stable peg.',
  Farm: 'If a farm and its reward assets are currently documented, make a small single-pool deposit and calculate net returns after emissions and fees.',
  'Governance Incentives': 'If governance participation is open, review proposals and cast one informed vote or delegate; record the transaction and avoid assuming vote rewards.',
  Indexes: 'If index composition and rebalancing rules are documented, buy a small diversified position and compare its holdings with the underlying assets.',
  Insurance: 'Read covered events, exclusions, claim terms, and capital backing; if coverage fits a real need, buy only a small, time-bounded policy.',
  'Interest Rate Derivatives': 'If a supported rate market is live, inspect settlement and liquidation mechanics and open only a small, low-risk test position.',
  'Leveraged Farming': 'Avoid leverage unless the complete liquidation and unwind path is clear; if verified, test only a small position with a pre-set loss cap.',
  'Liquid Restaking': 'If restaking and withdrawal mechanics are documented, test a small supported asset amount and account for both validator and protocol risks.',
  'Liquidity Manager': 'If manager controls and underlying pools are disclosed, make a small allocation and compare reported weights with on-chain positions.',
  'OTC Marketplace': 'Verify counterparty, settlement, escrow, and dispute terms; if credible, complete one small matched trade and retain the settlement record.',
  'Options Vault': 'If the vault publishes strategy, expiry, and loss mechanics, make a small deposit and inspect the next settlement before adding funds.',
  Payments: 'If payment rails are available in your region, complete one low-value real payment and reconcile fees, settlement, and recipient receipt.',
  'Prediction Market': 'If the market rules and resolution source are clear, place one small position with a defined maximum loss and avoid repeated speculative trades.',
  Privacy: 'Read the legal and technical limits; if the service is appropriate and available, test a small ordinary transaction without assuming anonymity guarantees.',
  Restaking: 'If supported assets, operator selection, slashing, and withdrawal terms are documented, test a small restake and track the exit queue.',
  'Restaked BTC': 'If the BTC restaking design and redemption path are documented, test only a small amount and separately assess bridge, custody, and slashing risks.',
  'Stablecoin Wrapper': 'Check reserve, issuer, redemption rights, and depeg exposure; if the wrapper is supported, test a small conversion both in and out.',
  'Uncollateralized Lending': 'Review borrower screening, default handling, and loss allocation; if terms are clear, lend only an amount you can afford to lose.'
};

// Budget assumptions only: no live prices, measured snapshot fees, or token timing.
export const FARM_COST_ASSUMPTIONS = {
  version: 1,
  label: 'Fixed planning assumptions; not measured snapshot costs or live fee quotes.',
  chain_selection: 'First supported chain in fixed preference order; unknown chains sort by code point. Not a measured cheapest route.',
  chain_preference: ['Base', 'Arbitrum', 'Solana', 'BNB Chain', 'Optimism', 'Polygon', 'Avalanche', 'Ethereum'],
  chain_types: {
    Base: 'evm_l2', Arbitrum: 'evm_l2', Optimism: 'evm_l2',
    Solana: 'solana', 'BNB Chain': 'other_l1', Polygon: 'other_l1',
    Avalanche: 'other_l1', Ethereum: 'ethereum_l1'
  },
  // Flat USD allowances per modeled transaction, including entry and exit.
  // Fees cover a generic protocol/service allowance, not notional-based quotes.
  chain_type_costs: {
    evm_l2: { gas_per_transaction_usd: 0.5, fees_per_transaction_usd: 1 },
    solana: { gas_per_transaction_usd: 0.1, fees_per_transaction_usd: 0.5 },
    other_l1: { gas_per_transaction_usd: 1, fees_per_transaction_usd: 1.5 },
    ethereum_l1: { gas_per_transaction_usd: 10, fees_per_transaction_usd: 3 },
    unknown: { gas_per_transaction_usd: 15, fees_per_transaction_usd: 5 }
  },
  unknown_chain_policy: 'Use the higher unknown allowance for unrecognized chains or no listed chain; verify support and actual fees before funding.',
  weeks: 10,
  horizon_label: 'Usage budgeting horizon only; not a token launch or reward timing prediction.',
  hourly_time_usd: 25,
  entry_exit_transactions: 4,
  default_activity: { sessions_per_week: 2, minutes_per_session: 15, transactions_per_week: 2 },
  category_activity: {
    Dexs: { sessions_per_week: 2, minutes_per_session: 15, transactions_per_week: 3 },
    Derivatives: { sessions_per_week: 3, minutes_per_session: 15, transactions_per_week: 3 },
    'Basis Trading': { sessions_per_week: 2, minutes_per_session: 20, transactions_per_week: 2 },
    'Liquid Staking': { sessions_per_week: 1, minutes_per_session: 15, transactions_per_week: 1 },
    'Staking Pool': { sessions_per_week: 1, minutes_per_session: 15, transactions_per_week: 1 }
  },
  capital_tiers: [
    { tvl_above_usd: 1_000_000_000, min_usd: 500, max_usd: 2_000 },
    { tvl_at_least_usd: 100_000_000, min_usd: 250, max_usd: 1_000 },
    { tvl_at_least_usd: 0, min_usd: 100, max_usd: 500 }
  ],
  capital_label: 'Modeled principal uses the lower bound of the TVL tier; principal is at risk, not a consumed cost.',
  total_cost_formula: 'estimated_gas_usd + estimated_fees_usd + time_cost_usd; capital is separate and is not added.',
  break_even_label: 'Gross reward needed to cover modeled costs, with no assumed yield or other offsets; bps is a share of model-implied value, not a predicted allocation.',
  exclusions: [
    'Principal losses, impermanent loss, liquidation, slashing, and depegs.',
    'Bridge/on-ramp costs, slippage, funding, borrowing interest, insurance premiums, taxes, and variable performance or redemption fees beyond the flat allowance.',
    'Capital opportunity cost and extra setup/research time outside the weekly time budget.',
    'No offset for yield, points, or any unconfirmed reward.'
  ]
} as const;

type ChainType = keyof typeof FARM_COST_ASSUMPTIONS.chain_type_costs;

function farmBudget(p: FarmProtocol) {
  const assumptions = FARM_COST_ASSUMPTIONS;
  const preference: readonly string[] = assumptions.chain_preference;
  const chain = [...p.chains].sort((a, b) => {
    const ai = preference.indexOf(a);
    const bi = preference.indexOf(b);
    return (ai < 0 ? preference.length : ai) - (bi < 0 ? preference.length : bi)
      || (a < b ? -1 : a > b ? 1 : 0);
  })[0] ?? null;
  const chainTypes: Readonly<Record<string, ChainType>> = assumptions.chain_types;
  const chainType = chain !== null && Object.hasOwn(chainTypes, chain) ? chainTypes[chain] : 'unknown';
  const activities: Readonly<Record<string, typeof assumptions.default_activity | typeof assumptions.category_activity[keyof typeof assumptions.category_activity]>> = assumptions.category_activity;
  const category = p.category ?? 'Uncategorized';
  const activity = Object.hasOwn(activities, category) ? activities[category] : assumptions.default_activity;
  const tier = p.tvl_usd > assumptions.capital_tiers[0].tvl_above_usd ? assumptions.capital_tiers[0]
    : p.tvl_usd >= assumptions.capital_tiers[1].tvl_at_least_usd ? assumptions.capital_tiers[1]
    : assumptions.capital_tiers[2];
  return { chain, chainType, activity, tier };
}

export function buildFarmCost(p: FarmProtocol, impliedValue: number) {
  const assumptions = FARM_COST_ASSUMPTIONS;
  const { chain, chainType, activity, tier } = farmBudget(p);
  const rates = assumptions.chain_type_costs[chainType];
  const transactions = assumptions.entry_exit_transactions + activity.transactions_per_week * assumptions.weeks;
  const cents = (usd: number) => Math.round(usd * 100) / 100;
  const estimatedGas = cents(transactions * rates.gas_per_transaction_usd);
  const estimatedFees = cents(transactions * rates.fees_per_transaction_usd);
  const minutesPerWeek = activity.sessions_per_week * activity.minutes_per_session;
  const timeCost = cents(minutesPerWeek * assumptions.weeks / 60 * assumptions.hourly_time_usd);
  const totalCost = cents(estimatedGas + estimatedFees + timeCost);
  return {
    assumptions_version: assumptions.version,
    estimate_label: assumptions.label,
    capital_usd: tier.min_usd,
    capital_range_usd: { min: tier.min_usd, max: tier.max_usd },
    capital_label: assumptions.capital_label,
    chain,
    chain_type: chainType,
    chain_selection_label: assumptions.chain_selection,
    uses_unknown_chain_fallback: chainType === 'unknown',
    estimated_transactions: transactions,
    estimated_gas_usd: estimatedGas,
    estimated_fees_usd: estimatedFees,
    sessions_per_week: activity.sessions_per_week,
    minutes_per_session: activity.minutes_per_session,
    minutes_per_week: minutesPerWeek,
    weeks: assumptions.weeks,
    horizon_label: assumptions.horizon_label,
    hourly_time_usd: assumptions.hourly_time_usd,
    time_cost_usd: timeCost,
    total_cost_usd: totalCost,
    total_cost_label: assumptions.total_cost_formula,
    break_even_reward_usd: totalCost,
    // Invalid/nonpositive implied values have no meaningful share denominator.
    break_even_bps: Number.isFinite(impliedValue) && impliedValue > 0
      ? totalCost / impliedValue * 10_000 : null,
    break_even_label: assumptions.break_even_label,
    exclusions: assumptions.exclusions
  };
}

export function buildFarmPlan(p: FarmProtocol, age: number): string[] {
  const cost = buildFarmCost(p, 0);
  const chain = cost.chain ?? 'an officially verified supported network (none listed in snapshot)';
  const dollars = (value: number) => `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const tier = `${dollars(cost.capital_range_usd.min)}–${dollars(cost.capital_range_usd.max)}`;
  const routeCost = `use ${chain} by fixed preference, not a measured cheapest route; allow ${dollars(cost.estimated_gas_usd)} gas and ${dollars(cost.estimated_fees_usd)} protocol/service fees over the whole horizon${cost.uses_unknown_chain_fallback ? ' using the conservative unknown-chain allowance' : ''}`;
  const cadence = `${cost.sessions_per_week} ${cost.minutes_per_session}-minute sessions weekly (${cost.minutes_per_week} minutes/week)`;
  const budget = `Use a ${cost.weeks}-week usage budgeting horizon, not a token timing prediction. Fixed assumptions, not measured snapshot costs: ${cost.estimated_transactions} transactions including entry/exit; gas ${dollars(cost.estimated_gas_usd)} + fees ${dollars(cost.estimated_fees_usd)} + time ${dollars(cost.time_cost_usd)} (${cost.minutes_per_week} minutes/week × ${cost.weeks} weeks at ${dollars(cost.hourly_time_usd)}/hour) = ${dollars(cost.total_cost_usd)} total cost and gross break-even reward. Modeled principal ${dollars(cost.capital_usd)} within ${tier} is separately at risk, not consumed or added to cost. Excludes principal losses, bridge/on-ramp costs, slippage, financing, taxes, variable fees beyond the allowance, capital opportunity cost, and extra setup/research time; no yield/reward offsets.`;
  const category = p.category ?? 'Uncategorized';
  const supported = supportedTemplates[category];
  const name = p.name;
  let steps: string[];

  if (supported) {
    const values: Record<string, string> = { routeCost, cadence, budget, name, tier };
    steps = supported.map(step => step.replace(/\{(routeCost|cadence|budget|name|tier)\}/g, (_, key: string) => values[key]));
  } else {
    const action = categoryActions[category] ?? `Check whether {name} has a documented, live {category} use case; if so, perform one small genuine action and verify its completion.`;
    steps = [
      `For funding, ${routeCost}; verify the network before entry.`,
      `Keep the core position within ${tier} for this TVL tier; start smaller if liquidity, custody, or withdrawal terms are unclear.`,
      action.replaceAll('{name}', name).replaceAll('{category}', category),
      `Return in ${cadence} to review actual usage, liquidity, costs, and protocol changes; avoid artificial volume or dust transactions.`,
      budget,
      `Test the exit route early; reduce or exit if contract, custody, liquidity, eligibility, or redemption risk rises, and do not assume rewards or airdrops.`
    ];
  }

  if (age > 900) steps.push('This protocol has been listed for over 900 days; do not assume an early-user advantage, and keep exposure limited to your risk budget.');
  else if (age >= 0 && age < 180) steps.push('This protocol has been listed for under 180 days; its history is short, so verify controls and liquidity carefully rather than assuming early activity receives extra weight.');
  return steps.slice(0, 7);
}
