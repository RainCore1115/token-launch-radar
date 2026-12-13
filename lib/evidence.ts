import type { Protocol } from './model.ts';
import { slugFold } from './odds.ts';
export { slugFold } from './odds.ts';

export const compareSlug = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const hasTokenRecord = (p: Protocol) => p.gecko_id != null || p.symbol != null;
export const categoryOf = (p: Protocol) => p.category ?? 'Uncategorized';
export const exclusionReason = (p: Protocol) => ['CEX', 'Bridge', 'Canonical Bridge'].includes(categoryOf(p))
  ? categoryOf(p) : /\b(wrapped|staked|staking)\b/i.test(p.name) ? 'wrapped-staked name' : null;
export const isComp = (p: Protocol) => hasTokenRecord(p) && p.mcap_usd != null && p.mcap_usd > 0 && p.tvl_usd >= 5_000_000;
export function quantile(values: number[], q: number) {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b), index = (v.length - 1) * q, lo = Math.floor(index);
  return v[lo] + (v[Math.ceil(index)] - v[lo]) * (index - lo);
}
export const median = (v: number[]) => quantile(v, 0.5)!;
export function ageDays(date: string | null, asOf: string) {
  const age = date ? Math.floor((Date.parse(asOf + 'T00:00:00Z') - Date.parse(date + 'T00:00:00Z')) / 86400000) : NaN;
  return Number.isFinite(age) ? Math.max(0, age) : 365;
}
export const FOLD_METHOD = 'UTF-8 slug bytes → FNV-1a 32-bit unsigned (offset 2166136261, prime 16777619) → hash % 5';
export function calibrate(comps: Protocol[]) {
  if (!comps.length) throw new Error('Calibration requires training comps');
  const globalMedian = median(comps.map(c => clamp(c.mcap_usd! / c.tvl_usd, 0.02, 4)));
  const groups = new Map<string, number[]>();
  for (const c of comps) {
    const cat = categoryOf(c), values = groups.get(cat) ?? [];
    values.push(clamp(c.mcap_usd! / c.tvl_usd, 0.02, 4)); groups.set(cat, values);
  }
  const categories = new Map([...groups].map(([cat, values]) => {
    const n = values.length, med = median(values), weight = n / (n + 12);
    return [cat, { n, median: med, shrunk: weight * med + (1 - weight) * globalMedian }];
  }));
  return {
    globalMedian,
    get: (cat: string) => categories.get(cat) ?? { n: 0, median: globalMedian, shrunk: globalMedian },
    multiple: (cat: string) => clamp(categories.get(cat)?.shrunk ?? globalMedian, 0.03, 1),
  };
}
export function accountProtocols(protocols: Protocol[], selected: Set<string>, watchlist: Set<string>) {
  const assignments = protocols.map(p => {
    let bucket: string, reason: string;
    if (selected.has(p.slug)) { bucket = 'board_candidate'; reason = watchlist.has(p.slug) ? 'watchlist override' : 'selected by TVL'; }
    else if (exclusionReason(p)) { bucket = 'excluded_category'; reason = exclusionReason(p)!; }
    else if (isComp(p)) { bucket = 'live_token_comp'; reason = 'positive mcap and TVL >= $5M'; }
    else if (hasTokenRecord(p)) {
      bucket = 'has_token_not_comp';
      const badMcap = p.mcap_usd == null || p.mcap_usd <= 0;
      reason = badMcap && p.tvl_usd < 5e6 ? 'missing/nonpositive mcap AND TVL < $5M'
        : badMcap ? 'missing/nonpositive mcap' : 'TVL < $5M';
    } else { bucket = 'pre_token_not_selected'; reason = 'outside TVL selection'; }
    return { slug: p.slug, bucket, reason, watchlist: watchlist.has(p.slug) };
  });
  const counts = Object.fromEntries(['board_candidate', 'live_token_comp', 'has_token_not_comp', 'excluded_category', 'pre_token_not_selected'].map(b => [b, assignments.filter(a => a.bucket === b).length]));
  const reasonKeys = new Set([
    ...assignments.map(a => a.bucket + '|' + a.reason),
    'has_token_not_comp|missing/nonpositive mcap',
    'has_token_not_comp|TVL < $5M',
    'has_token_not_comp|missing/nonpositive mcap AND TVL < $5M',
  ]);
  const breakdown = [...reasonKeys].sort().map(key => {
    const [bucket, reason] = key.split('|');
    return { bucket, reason, count: assignments.filter(a => a.bucket === bucket && a.reason === reason).length };
  });
  if (new Set(assignments.map(a => a.slug)).size !== protocols.length) throw new Error('Protocol slugs must be unique');
  return { total: protocols.length, accounted: Object.values(counts).reduce((a, b) => a + b, 0), counts, breakdown, assignments,
    priority: 'board (watchlist override, then eligible pre-token TVL) > excluded category/name > live-token comp > token not comp > pre-token not selected',
    exclusion_rule: 'category CEX/Bridge/Canonical Bridge, then whole-word wrapped|staked|staking in name; not every Liquid Staking category is excluded',
    watchlist_overlap: assignments.filter(a => a.watchlist).map(a => ({ slug: a.slug, bucket: a.bucket })) };
}
function valuationMetrics(pairs: { predicted_usd: number; actual_usd: number }[]) {
  return { n: pairs.length,
    median_abs_log10_error: quantile(pairs.map(p => Math.abs(Math.log10(p.predicted_usd / p.actual_usd))), 0.5),
    median_ape: quantile(pairs.map(p => Math.abs(p.predicted_usd / p.actual_usd - 1)), 0.5),
    band_coverage: pairs.length ? pairs.filter(p => p.actual_usd >= p.predicted_usd * 0.45 && p.actual_usd <= p.predicted_usd * 2.2).length / pairs.length : null };
}
export function validateValuation(comps: Protocol[]) {
  const predict = (train: Protocol[], test: Protocol[]) => {
    const c = calibrate(train);
    return test.map(p => ({ slug: p.slug, fold: slugFold(p.slug), actual_usd: p.mcap_usd!, predicted_usd: p.tvl_usd * c.multiple(categoryOf(p)) }));
  };
  const folds = Array.from({ length: 5 }, (_, fold) => {
    const train = comps.filter(c => slugFold(c.slug) !== fold), test = comps.filter(c => slugFold(c.slug) === fold);
    const predictions = predict(train, test);
    return { fold, train_n: train.length, ...valuationMetrics(predictions), predictions };
  });
  const dated = comps.filter(c => c.listed_at && Number.isFinite(Date.parse(c.listed_at + 'T00:00:00Z')));
  const cutoff = median(dated.map(c => Date.parse(c.listed_at! + 'T00:00:00Z')));
  const old = dated.filter(c => Date.parse(c.listed_at! + 'T00:00:00Z') <= cutoff), recent = dated.filter(c => Date.parse(c.listed_at! + 'T00:00:00Z') > cutoff);
  const agePredictions = predict(old, recent);
  return { kind: 'Single-snapshot CV; age split is pseudo walk-forward, not historical walk-forward', fold_method: FOLD_METHOD,
    prediction: 'TVL × training-only calibrated multiple; no growth/maturity/breadth, to isolate multiple calibration',
    band: [0.45, 2.2], cv: { ...valuationMetrics(folds.flatMap(f => f.predictions)), folds },
    age_split: { cutoff_listed_at: new Date(cutoff).toISOString(), train_n: old.length, missing_dates_excluded: comps.length - dated.length,
      ...valuationMetrics(agePredictions), predictions: agePredictions } };
}
function mulberry32(seed: number) {
  return () => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function bootstrapRanks(comps: Protocol[], rows: { slug: string; category: string | null; tvl_usd: number; non_multiple_factor: number }[]) {
  const seed = 20261114, B = 200, rng = mulberry32(seed), strata = new Map<string, Protocol[]>();
  for (const p of [...comps].sort((a, b) => compareSlug(a.slug, b.slug))) {
    const cat = categoryOf(p), items = strata.get(cat) ?? []; items.push(p); strata.set(cat, items);
  }
  const groups = [...strata].sort(([a], [b]) => compareSlug(a, b));
  const ranks = rows.map(() => [] as number[]), values = rows.map(() => [] as number[]);
  for (let b = 0; b < B; b++) {
    const sample = groups.flatMap(([, group]) => Array.from({ length: group.length }, () => group[Math.floor(rng() * group.length)]));
    const c = calibrate(sample);
    const draws = rows.map((r, i) => ({ i, value: Math.max(1, Math.round(r.non_multiple_factor * c.multiple(categoryOf(r)))) }));
    draws.sort((a, b) => b.value - a.value || rows[b.i].tvl_usd - rows[a.i].tvl_usd || compareSlug(rows[a.i].slug, rows[b.i].slug));
    draws.forEach((d, rank) => { ranks[d.i].push(rank + 1); values[d.i].push(d.value); });
  }
  return { evidence: { B, seed, prng: 'mulberry32', stratification: 'category; preserve each category sample count; slug/category code-unit order',
      quantiles: 'linear interpolation at (N−1)q', scope: 'Calibration-sampling sensitivity only; fixed snapshot, candidates and non-multiple factors. Not full confidence intervals.' },
    intervals: new Map(rows.map((r, i) => [r.slug, { rank_p10: quantile(ranks[i], .1), rank_p50: quantile(ranks[i], .5), rank_p90: quantile(ranks[i], .9),
      implied_p10_usd: quantile(values[i], .1), implied_p90_usd: quantile(values[i], .9) }])) };
}
