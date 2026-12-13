import { buildFarmPlan, buildFarmCost, FARM_COST_ASSUMPTIONS } from './farm.ts';
import { buildOdds } from './odds.ts';
import { compareSlug, clamp, hasTokenRecord, exclusionReason, isComp, categoryOf, ageDays,
  calibrate, accountProtocols, validateValuation, bootstrapRanks } from './evidence.ts';

export type Protocol = {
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
};
type Snapshot = { as_of: string; source: string; floor_usd: number; protocols: Protocol[]; watchlist: string[] };

export function buildModel(snapshot: Snapshot) {
  const protocols = [...snapshot.protocols].sort((a, b) => compareSlug(a.slug, b.slug));
  const watchlist = new Set(snapshot.watchlist), selected = new Map<string, Protocol>();
  for (const p of protocols) if (watchlist.has(p.slug)) selected.set(p.slug, p);
  const missingWatchlist = [...watchlist].filter(slug => !selected.has(slug));
  if (missingWatchlist.length) throw new Error(`Watchlist protocols missing from snapshot: ${missingWatchlist.join(', ')}`);
  const candidates = protocols.filter(p => !hasTokenRecord(p) && !exclusionReason(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || compareSlug(a.slug, b.slug));
  for (const p of candidates) { if (selected.size >= 220) break; selected.set(p.slug, p); }
  if (selected.size !== 220) throw new Error(`Expected 220 selected rows, got ${selected.size}`);
  const accounted = accountProtocols(protocols, new Set(selected.keys()), watchlist);
  // The mutually exclusive live_token_comp bucket is exactly the training universe.
  const comps = protocols.filter(p => !selected.has(p.slug) && !exclusionReason(p) && isComp(p));
  const calibration = calibrate(comps), odds = buildOdds(protocols, snapshot.as_of);
  const boardTvl = [...selected.values()].reduce((total, p) => total + p.tvl_usd, 0);
  const rows = [...selected.values()].map(p => {
    const c = calibration.get(categoryOf(p)), multiple = calibration.multiple(categoryOf(p));
    const age = ageDays(p.listed_at, snapshot.as_of);
    const growth = 1 + clamp(p.change_7d ?? 0, -50, 100) / 100 * 0.35;
    const maturity = 0.75 + 0.45 * Math.exp(-((age - 540) ** 2) / (2 * 620 ** 2));
    const breadth = 1 + Math.min(Math.max(0, p.chains.length - 1), 9) * 0.015;
    const factor = p.tvl_usd * growth * maturity * breadth;
    const implied = Math.max(1, Math.round(factor * multiple));
    const confidence = watchlist.has(p.slug) && c.n >= 8 ? 'A' : c.n >= 4 ? 'B' : 'C';
    return { ...p, age_days: age, multiple_used: multiple, category_comp_count: c.n,
      category_median: c.median, category_shrunk_multiple: c.shrunk,
      growth_multiplier: growth, maturity_multiplier: maturity, breadth_multiplier: breadth,
      non_multiple_factor: factor, implied_value_usd: implied, confidence,
      low_value_usd: Math.round(implied * (confidence === 'C' ? 0.3 : 0.45)),
      high_value_usd: Math.round(implied * (confidence === 'C' ? 3 : 2.2)),
      watchlist: watchlist.has(p.slug), token_recorded_propensity: odds.scores.get(p.slug)!,
      farm_cost: buildFarmCost(p, implied), farm_steps: buildFarmPlan(p, age) };
  }).sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || compareSlug(a.slug, b.slug));
  const bootstrap = bootstrapRanks(comps, rows), categoryRanks = new Map<string, number>();
  const rankedRows = rows.map((row, i) => {
    const category = categoryOf(row), rank = (categoryRanks.get(category) ?? 0) + 1;
    categoryRanks.set(category, rank);
    return { ...row, rank: i + 1, category_rank: rank, board_tvl_share: row.tvl_usd / boardTvl,
      bootstrap: bootstrap.intervals.get(row.slug)! };
  });
  const live = [...comps].sort((a, b) => b.mcap_usd! - a.mcap_usd! || compareSlug(a.slug, b.slug)).slice(0, 24)
    .map(c => ({ ...c, multiple: clamp(c.mcap_usd! / c.tvl_usd, 0.02, 4), actual_multiple: c.mcap_usd! / c.tvl_usd }));
  return { rows: rankedRows, live,
    evidence: { accounted, valuation: validateValuation(comps), odds: odds.evidence,
      farm_assumptions: FARM_COST_ASSUMPTIONS, bootstrap: bootstrap.evidence },
    stats: { protocols_scanned: protocols.length, pre_token_count: protocols.filter(p => !hasTokenRecord(p)).length,
      watchlist_count: watchlist.size, board_rows: rows.length,
      total_implied_value_usd: rows.reduce((t, r) => t + r.implied_value_usd, 0),
      median_multiple: calibration.globalMedian, calibration_comp_count: comps.length,
      as_of: snapshot.as_of, source: snapshot.source } };
}
