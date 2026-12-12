export type FarmProtocol = { name: string; category: string | null; chains: string[]; tvl_usd: number };

const supportedTemplates: Record<string, string[]> = {
  Dexs: [
    'Route through {chain}, preferring the cheapest supported network; reserve $40–$90 for gas and verify the pair and withdrawal route before funding.',
    'Use a position within {tier} for a genuine swap or liquid-pair LP on {name}; check pool depth and fees first.',
    'Make 2–3 deliberate swaps or one LP review weekly; rebalance a concentrated range only after price leaves the range you selected.',
    'Keep the core position at {tier} for this TVL tier; scale only after confirming liquidity and withdrawal access, and do not manufacture volume.',
    'Run the plan for 8–12 weeks, with two 15-minute sessions weekly; budget $80–$260 in transaction costs, separate from capital at risk.',
    'Withdraw if pool depth collapses, contract or admin controls change unexpectedly, or impermanent loss exceeds your limit; activity does not guarantee an airdrop.'
  ],
  Lending: [
    'Use the cheapest supported {chain} route and reserve $35–$80 for gas; confirm the lending market and keep a separate repayment buffer.',
    'Supply a liquid asset to {name} with a {tier} core position; borrow only a small amount if the market supports it and keep health factor above 2.0.',
    'Check rates, utilization, and collateral conditions in two 15-minute sessions weekly; repay rather than chase a temporarily higher rate.',
    'Maintain the position for 8–12 weeks; budget $70–$240 in transaction costs, excluding the supplied capital and any debt exposure.',
    'Test deposits and withdrawals with a small amount first, then scale only if liquidity and the exit path are adequate.',
    'Repay and exit if oracle, liquidity, or liquidation conditions worsen; protocol use does not promise rewards or a token distribution.'
  ],
  Derivatives: [
    'Fund the cheapest supported {chain} route and reserve $40–$100 for gas; verify margin, liquidation, and settlement rules before depositing.',
    'Use a {tier} maximum trading float on {name}; keep leverage low or zero and confirm the market is liquid enough to exit.',
    'Trade only in 2–3 weekly sessions of 15 minutes; review funding, fees, and total exposure before each order and avoid artificial churn.',
    'Continue for 8–10 weeks and budget $100–$350 in fees, separate from the trading float, which can be lost.',
    'Start with a small test trade and record execution and slippage; do not add size to recover losses.',
    'Stop and close positions if funding becomes abnormal, liquidity thins, or platform risk rises; no token distribution is assured.'
  ],
  Yield: [
    'Use the lowest-cost supported {chain} route and reserve $30–$80 for gas; test a small transfer before moving the main allocation.',
    'If {name} has a transparent, liquid strategy, start with a {tier} deposit and verify assets, fees, and withdrawal terms before entry.',
    'Review yield and allocations twice weekly for 15 minutes; claim or compound only when the expected benefit exceeds transaction costs.',
    'Run the position for 8–12 weeks and budget $60–$220 in transaction costs, separate from the deposit at risk.',
    'Keep a written record of net yield and changes in strategy exposure; do not assume displayed rates will persist.',
    'Exit if withdrawals queue, strategy exposure changes materially, or net yield turns negative; points and rewards are not guaranteed.'
  ],
  'Yield Aggregator': [
    'Use the cheapest supported {chain} route and reserve $40–$90 for approvals, deposits, and an exit transaction.',
    'If {name} exposes an understandable vault, start with a {tier} deposit and compare its net yield and risks with underlying venues.',
    'Make two 15-minute weekly checks of allocations, fees, and withdrawal liquidity; avoid needless churn or stacked opaque leverage.',
    'Stay for 8–12 weeks and estimate $80–$250 in costs, separate from vault capital at risk.',
    'Test the withdrawal path with a small amount and note any lock, queue, or redemption restrictions before scaling.',
    'Withdraw on material strategy or control changes, prolonged withdrawal delays, or loss beyond your limit; no airdrop is promised.'
  ],
  RWA: [
    'Check jurisdiction and eligibility for {name} before funding; use the cheapest supported {chain} route and reserve $50–$150 for setup and stated costs.',
    'If eligible and the asset terms are clear, make a small allocation within a {tier} cap and retain subscription and redemption records.',
    'Review statements and issuer notices in two 15-minute sessions weekly; assess allocation and redemption terms once each month.',
    'Plan for 8–12 weeks and estimate $100–$400 in onboarding and transaction costs, separate from capital at risk.',
    'Check identity, lockups, fees, issuer, and redemption process directly before each new allocation; do not rely on assumed features.',
    'Use only documented redemption channels and exit if issuer, jurisdiction, custody, or redemption risk becomes unacceptable; no token outcome is guaranteed.'
  ],
  'Risk Curators': [
    'Use the cheapest supported {chain} route and reserve $35–$90 for gas; first verify the vault and a small-deposit withdrawal path.',
    'If {name} offers a clearly documented curated vault, start with a {tier} position and inspect its underlying markets and curator limits.',
    'Review utilization, borrow concentration, collateral quality, and published curator changes twice weekly for 15 minutes.',
    'Commit 8–12 weeks and budget $70–$240 in fees, separate from deposited capital at risk.',
    'Add capital only after checking liquidity and limits; do not infer protections or incentives that are not documented.',
    'Withdraw if concentration rises, risk parameters change, or liquidity thins; incentives and airdrops are uncertain.'
  ],
  'Liquid Staking': [
    'Use the cheapest supported {chain} route and keep $30–$80 for gas; check supported assets and unstaking queues before funding.',
    'If {name} supports the intended asset, use a {tier} stake and hold its receipt token without unnecessary looping.',
    'Check exchange rate, validator concentration, and exit terms once weekly in a 15-minute session; claim only when net of fees.',
    'Maintain the position for 8–12 weeks and estimate $60–$200 in costs, separate from the stake at risk.',
    'Confirm that the receipt token and redemption route are usable on your chosen network before adding funds.',
    'Exit if peg discount, validator/slashing exposure, or queue duration becomes unacceptable; no distribution is guaranteed.'
  ],
  CDP: [
    'Use the cheapest supported {chain} route and reserve $40–$100 for gas; verify collateral and debt assets before a small test mint.',
    'If {name} supports the intended collateral, keep a {tier} position and maintain a conservative collateral ratio above 200%; mint only what you can repay.',
    'Check collateral value, oracle status, and liquidation price twice weekly in 15-minute sessions; top up early rather than near liquidation.',
    'Run for 8–12 weeks and budget $80–$260 in fees, separate from collateral and debt exposure.',
    'Keep repayment assets available and verify the close-position path before opening the CDP.',
    'Repay and close if oracle, peg, or liquidation risk grows; participation does not ensure tokens.'
  ],
  'Basis Trading': [
    'Use the cheapest supported {chain} route; reserve $50–$100 for gas and verify funding, borrow, and settlement costs first.',
    'If both legs are supported and liquid on {name}, open a small delta-managed basis position within a {tier} capital cap.',
    'Review the position in two 20-minute sessions weekly; measure net carry after funding, borrow, and execution fees before rebalancing.',
    'Continue for 8–10 weeks and allow $100–$350 in fees, separate from capital that remains exposed to loss.',
    'Test each leg and its exit liquidity separately; avoid the trade if one leg cannot be closed reliably.',
    'Close if basis reverses, margin headroom shrinks, or liquidity degrades; no airdrop is certain.'
  ],
  'Onchain Capital Allocator': [
    'Use the cheapest supported {chain} route and reserve $40–$90 for approvals and one withdrawal; inspect the underlying venues first.',
    'If {name} documents its allocation and exits, start with a diversified amount within a {tier} cap and record each exposure.',
    'Review allocations twice weekly for 15 minutes; adjust weights only for measurable risk, liquidity, or net-yield changes.',
    'Stay for 8–12 weeks and budget $80–$260 in costs, separate from deposited capital at risk.',
    'Test the allocator withdrawal and inspect any underlying lockups before increasing the position.',
    'Exit if venues, allocator controls, or redemption access change materially; rewards are never guaranteed.'
  ],
  'Staking Pool': [
    'Use the cheapest supported {chain} route and keep $30–$80 for gas; verify the asset, lock duration, and unstake mechanics.',
    'If {name} supports the intended pool and its terms are clear, stake within a {tier} cap and avoid borrowing against it.',
    'Check pool status, validator health, and stated reward accrual once weekly in a 15-minute session; compound only when net-positive.',
    'Plan for 8–12 weeks and estimate $60–$200 in costs, separate from the stake at risk.',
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

const chainPreference = ['Base', 'Arbitrum', 'Solana', 'BNB Chain', 'Optimism', 'Polygon', 'Avalanche', 'Ethereum'];

export function buildFarmPlan(p: FarmProtocol, age: number): string[] {
  const chain = [...p.chains].sort((a, b) => {
    const ai = chainPreference.indexOf(a);
    const bi = chainPreference.indexOf(b);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.localeCompare(b);
  })[0] ?? 'the supported network';
  const tier = p.tvl_usd > 1_000_000_000 ? '$500–$2,000' : p.tvl_usd >= 100_000_000 ? '$250–$1,000' : '$100–$500';
  const category = p.category ?? 'Uncategorized';
  const supported = supportedTemplates[category];
  const name = p.name;
  let steps: string[];

  if (supported) {
    steps = supported.map(step => step.replaceAll('{chain}', chain).replaceAll('{name}', name).replaceAll('{tier}', tier));
  } else {
    const action = categoryActions[category] ?? `Check whether {name} has a documented, live {category} use case; if so, perform one small genuine action and verify its completion.`;
    steps = [
      `Use the cheapest supported ${chain} route and reserve $35–$90 for setup, approvals, and one exit transaction; verify the network before funding.`,
      `Keep the core position within ${tier} for this TVL tier; start smaller if liquidity, custody, or withdrawal terms are unclear.`,
      action.replaceAll('{name}', name).replaceAll('{category}', category),
      `Return in two 15-minute sessions weekly to review actual usage, liquidity, costs, and protocol changes; avoid artificial volume or dust transactions.`,
      `Run this plan for 8–12 weeks and budget $70–$250 in transaction or stated service costs, separate from the position capital at risk.`,
      `Test the exit route early; reduce or exit if contract, custody, liquidity, eligibility, or redemption risk rises, and do not assume rewards or airdrops.`
    ];
  }

  if (age > 900) steps.push('This protocol has been listed for over 900 days; do not assume an early-user advantage, and keep exposure limited to your risk budget.');
  else if (age >= 0 && age < 180) steps.push('This protocol has been listed for under 180 days; its history is short, so verify controls and liquidity carefully rather than assuming early activity receives extra weight.');
  return steps.slice(0, 7);
}
