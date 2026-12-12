import { buildFarmPlan } from './farm.ts';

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

type Snapshot = {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
};

const SHRINKAGE_STRENGTH = 12;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const hasTokenRecord = (p: Protocol) => p.gecko_id !== null || p.symbol !== null;
const excluded = (p: Protocol) => ['CEX', 'Bridge', 'Canonical Bridge'].includes(p.category ?? '')
  || /\b(wrapped|staked|staking)\b/i.test(p.name);

function median(values: number[]) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function ageDays(date: string | null, asOf: string) {
  if (!date) return 365;
  return Math.max(0, Math.floor((Date.parse(asOf + 'T00:00:00Z') - Date.parse(date + 'T00:00:00Z')) / 86400000));
}

export function buildModel(snapshot: Snapshot) {
  const comps = snapshot.protocols
    .filter(p => hasTokenRecord(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd >= 5_000_000)
    .map(p => ({ ...p, multiple: clamp(p.mcap_usd! / p.tvl_usd, 0.02, 4) }));
  if (!comps.length) throw new Error('Calibration requires a positive-market-cap token comp with at least $5M TVL');
  const globalMedian = median(comps.map(c => c.multiple));
  const categoryComps = new Map<string, number[]>();
  for (const comp of comps) {
    const category = comp.category ?? 'Uncategorized';
    const values = categoryComps.get(category) ?? [];
    values.push(comp.multiple);
    categoryComps.set(category, values);
  }
  const calibrations = new Map([...categoryComps].map(([category, values]) => {
    const weight = values.length / (values.length + SHRINKAGE_STRENGTH);
    const categoryMedian = median(values);
    return [category, {
      n: values.length,
      median: categoryMedian,
      shrunk: weight * categoryMedian + (1 - weight) * globalMedian,
    }];
  }));

  const watchlist = new Set(snapshot.watchlist);
  const selected = new Map<string, Protocol>();
  for (const protocol of snapshot.protocols) {
    if (watchlist.has(protocol.slug)) selected.set(protocol.slug, protocol);
  }
  const missingWatchlist = [...watchlist].filter(slug => !selected.has(slug));
  if (missingWatchlist.length) throw new Error(`Watchlist protocols missing from snapshot: ${missingWatchlist.join(', ')}`);
  const candidates = snapshot.protocols.filter(p => !hasTokenRecord(p) && !excluded(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));
  for (const protocol of candidates) {
    if (selected.size >= 220) break;
    selected.set(protocol.slug, protocol);
  }
  if (selected.size !== 220) throw new Error(`Expected 220 selected rows, got ${selected.size}`);
  const boardTvl = [...selected.values()].reduce((total, p) => total + p.tvl_usd, 0);
  const rows = [...selected.values()].map(p => {
    const calibration = calibrations.get(p.category ?? 'Uncategorized')
      ?? { n: 0, median: globalMedian, shrunk: globalMedian };
    const multiple = clamp(calibration.shrunk, 0.03, 1.0);
    const age = ageDays(p.listed_at, snapshot.as_of);
    const growth = 1 + clamp(p.change_7d ?? 0, -50, 100) / 100 * 0.35;
    const maturity = 0.75 + 0.45 * Math.exp(-((age - 540) ** 2) / (2 * 620 ** 2));
    const breadth = 1 + Math.min(Math.max(0, p.chains.length - 1), 9) * 0.015;
    const implied = Math.max(1, Math.round(p.tvl_usd * multiple * growth * maturity * breadth));
    const confidence = watchlist.has(p.slug) && calibration.n >= 8 ? 'A' : calibration.n >= 4 ? 'B' : 'C';
    return {
      ...p,
      age_days: age,
      multiple_used: multiple,
      category_comp_count: calibration.n,
      category_median: calibration.median,
      category_shrunk_multiple: calibration.shrunk,
      growth_multiplier: growth,
      maturity_multiplier: maturity,
      breadth_multiplier: breadth,
      implied_value_usd: implied,
      confidence,
      low_value_usd: Math.round(implied * (confidence === 'C' ? 0.3 : 0.45)),
      high_value_usd: Math.round(implied * (confidence === 'C' ? 3 : 2.2)),
      watchlist: watchlist.has(p.slug),
      farm_steps: buildFarmPlan(p, age),
    };
  }).sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));

  const categoryRanks = new Map<string, number>();
  const rankedRows = rows.map((row, index) => {
    const category = row.category ?? 'Uncategorized';
    const categoryRank = (categoryRanks.get(category) ?? 0) + 1;
    categoryRanks.set(category, categoryRank);
    return { ...row, rank: index + 1, category_rank: categoryRank, board_tvl_share: row.tvl_usd / boardTvl };
  });
  const live = [...comps]
    .sort((a, b) => b.mcap_usd! - a.mcap_usd! || a.slug.localeCompare(b.slug))
    .slice(0, 24)
    .map(comp => ({ ...comp, actual_multiple: comp.mcap_usd! / comp.tvl_usd }));
  return {
    rows: rankedRows,
    live,
    stats: {
      protocols_scanned: snapshot.protocols.length,
      pre_token_count: snapshot.protocols.filter(p => !hasTokenRecord(p)).length,
      watchlist_count: snapshot.watchlist.length,
      board_rows: rows.length,
      total_implied_value_usd: rows.reduce((total, row) => total + row.implied_value_usd, 0),
      median_multiple: globalMedian,
      calibration_comp_count: comps.length,
      as_of: snapshot.as_of,
      source: snapshot.source,
    },
  };
}
