import type { Protocol } from './model.ts';

const FEATURES = ['log10_tvl', 'age_days', 'chain_count', 'change_7d', 'change_7d_missing'] as const;
const FOLDS = 5;
const LEARNING_RATE = 0.1;
const ITERATIONS = 2000;
const L2 = 0.01;
const LOG_LOSS_EPSILON = 1e-15;
const DAY_MS = 86_400_000;

type Row = { slug: string; x: number[]; y: number; fold: number };
type Fit = { means: number[]; stds: number[]; coefficients: number[]; intercept: number };
export type OddsMetrics = {
  count: number;
  positives: number;
  negatives: number;
  base_rate: number | null;
  auc: number | null;
  brier: number | null;
  log_loss: number | null;
};

export type OddsEvidence = {
  as_of: string;
  interpretation: string;
  target: string;
  score_source: string;
  features: readonly string[];
  preprocessing: {
    log10_tvl: string;
    age_days: string;
    change_7d: string;
    standardization: string;
  };
  training: {
    method: string;
    learning_rate: number;
    iterations: number;
    l2: number;
    objective: string;
    initialization: string;
    fold_assignment: string;
    auc: string;
    log_loss_epsilon: number;
  };
  oof: OddsMetrics;
  in_sample: OddsMetrics;
  folds: {
    fold: number;
    train: { count: number; positives: number; negatives: number; base_rate: number | null };
    test: OddsMetrics;
    model: Fit;
  }[];
  full_model: Fit;
};

/** Unsigned 32-bit FNV-1a over UTF-8 bytes, followed by modulo five. */
export function slugFold(slug: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(slug)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash % FOLDS;
}

function sigmoid(value: number): number {
  if (value >= 0) return 1 / (1 + Math.exp(-value));
  const exp = Math.exp(value);
  return exp / (1 + exp);
}

function timestamp(date: string): number {
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00Z` : date);
}

function fit(rows: Row[]): Fit {
  const width = FEATURES.length;
  const means = Array<number>(width).fill(0);
  const stds = Array<number>(width).fill(0);
  // Welford's population variance; these rows are exclusively the training partition.
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < width; j++) {
      const delta = rows[i].x[j] - means[j];
      means[j] += delta / (i + 1);
      stds[j] += delta * (rows[i].x[j] - means[j]);
    }
  }
  for (let j = 0; j < width; j++) {
    stds[j] = Math.sqrt(Math.max(0, stds[j] / (rows.length || 1))) || 1;
  }
  const coefficients = Array<number>(width).fill(0);
  let intercept = 0;
  if (!rows.length) return { means, stds, coefficients, intercept };

  const matrix = new Float64Array(rows.length * width);
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < width; j++) {
      matrix[i * width + j] = (rows[i].x[j] - means[j]) / stds[j];
    }
  }
  const gradient = new Float64Array(width);
  for (let iteration = 0; iteration < ITERATIONS; iteration++) {
    gradient.fill(0);
    let interceptGradient = 0;
    for (let i = 0; i < rows.length; i++) {
      const offset = i * width;
      let logit = intercept;
      for (let j = 0; j < width; j++) logit += coefficients[j] * matrix[offset + j];
      const error = sigmoid(logit) - rows[i].y;
      interceptGradient += error;
      for (let j = 0; j < width; j++) gradient[j] += error * matrix[offset + j];
    }
    // Mean cross entropy + L2/2 * squared coefficient norm; intercept is unpenalized.
    intercept -= LEARNING_RATE * interceptGradient / rows.length;
    for (let j = 0; j < width; j++) {
      coefficients[j] -= LEARNING_RATE * (gradient[j] / rows.length + L2 * coefficients[j]);
    }
  }
  return { means, stds, coefficients, intercept };
}

function predict(row: Row, model: Fit): number {
  let logit = model.intercept;
  for (let j = 0; j < FEATURES.length; j++) {
    logit += model.coefficients[j] * (row.x[j] - model.means[j]) / model.stds[j];
  }
  return sigmoid(logit);
}

function counts(rows: Row[]) {
  const positives = rows.reduce((sum, row) => sum + row.y, 0);
  return {
    count: rows.length,
    positives,
    negatives: rows.length - positives,
    base_rate: rows.length ? positives / rows.length : null,
  };
}

function metrics(rows: Row[], probabilities: number[]): OddsMetrics {
  const summary = counts(rows);
  if (!rows.length) return { ...summary, auc: null, brier: null, log_loss: null };
  let brier = 0;
  let logLoss = 0;
  for (let i = 0; i < rows.length; i++) {
    const probability = probabilities[i];
    brier += (probability - rows[i].y) ** 2;
    const clipped = Math.max(LOG_LOSS_EPSILON, Math.min(1 - LOG_LOSS_EPSILON, probability));
    logLoss -= rows[i].y ? Math.log(clipped) : Math.log1p(-clipped);
  }
  // Pairwise concordance via tied-score groups: each tie contributes half a win.
  const order = probabilities.map((probability, i) => ({ probability, y: rows[i].y }))
    .sort((a, b) => a.probability - b.probability);
  let negativesBelow = 0;
  let wins = 0;
  for (let start = 0; start < order.length;) {
    let end = start;
    let positives = 0;
    let negatives = 0;
    while (end < order.length && order[end].probability === order[start].probability) {
      if (order[end].y) positives++;
      else negatives++;
      end++;
    }
    wins += positives * (negativesBelow + negatives / 2);
    negativesBelow += negatives;
    start = end;
  }
  return {
    ...summary,
    auc: summary.positives && summary.negatives ? wins / (summary.positives * summary.negatives) : null,
    brier: brier / rows.length,
    log_loss: logLoss / rows.length,
  };
}

/**
 * Fit snapshot token-recorded propensity, NOT future token issuance probability.
 * Scores are probabilities in [0, 1] from the full-data fit; oof metrics use only
 * held-out predictions. Empty inputs yield empty scores and null metrics;
 * an empty training fold uses a neutral 0.5 score. Single-class AUC is null.
 */
export function buildOdds(protocols: Protocol[], asOf: string): {
  scores: Map<string, number>;
  evidence: OddsEvidence;
} {
  const asOfMs = timestamp(asOf);
  if (!Number.isFinite(asOfMs)) throw new Error(`Invalid odds asOf date: ${asOf}`);
  const seen = new Set<string>();
  const rows: Row[] = protocols.map(protocol => {
    if (seen.has(protocol.slug)) throw new Error(`Duplicate odds protocol slug: ${protocol.slug}`);
    seen.add(protocol.slug);
    if (!Number.isFinite(protocol.tvl_usd)) throw new Error(`Non-finite TVL for ${protocol.slug}`);
    const listedMs = protocol.listed_at ? timestamp(protocol.listed_at) : NaN;
    const age = Number.isFinite(listedMs) ? Math.max(0, Math.floor((asOfMs - listedMs) / DAY_MS)) : 365;
    const missingChange = protocol.change_7d == null || !Number.isFinite(protocol.change_7d);
    return {
      slug: protocol.slug,
      x: [
        Math.log10(Math.max(1, protocol.tvl_usd)),
        age,
        protocol.chains.length,
        missingChange ? 0 : protocol.change_7d!,
        missingChange ? 1 : 0,
      ],
      y: protocol.gecko_id != null || protocol.symbol != null ? 1 : 0,
      fold: slugFold(protocol.slug),
    };
  }).sort((a, b) => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);

  const heldOutProbabilities = new Map<string, number>();
  const folds: OddsEvidence['folds'] = [];
  for (let fold = 0; fold < FOLDS; fold++) {
    const train = rows.filter(row => row.fold !== fold);
    const test = rows.filter(row => row.fold === fold);
    const model = fit(train);
    const probabilities = test.map(row => predict(row, model));
    test.forEach((row, i) => heldOutProbabilities.set(row.slug, probabilities[i]));
    folds.push({ fold, train: counts(train), test: metrics(test, probabilities), model });
  }
  const fullModel = fit(rows);
  const probabilities = rows.map(row => predict(row, fullModel));
  return {
    scores: new Map(rows.map((row, i) => [row.slug, probabilities[i]])),
    evidence: {
      as_of: asOf,
      interpretation: 'Diagnostic snapshot token-recorded propensity; never token issuance probability or a forecast of a future launch.',
      target: '1 iff gecko_id != null OR symbol != null in this snapshot; null and undefined are absent. Empty strings are recorded identifiers.',
      score_source: 'Full-data refit probabilities in [0, 1], keyed by slug. OOF metrics pool each row\'s held-out prediction, not an average of fold metrics.',
      features: [...FEATURES],
      preprocessing: {
        log10_tvl: 'log10(max(1, tvl_usd)); non-finite TVL is rejected.',
        age_days: 'max(0, floor((as_of - listed_at) / 86400000)), using UTC for date-only values; missing or invalid listed_at uses 365.',
        change_7d: 'Unclipped snapshot units; null, undefined or non-finite values use 0 and set the missing indicator to 1.',
        standardization: 'Training-only population mean/std for every feature, including the indicator; zero std uses 1. Full refit uses all rows. Arrays follow features order.',
      },
      training: {
        method: 'Deterministic full-batch gradient descent; five training-fold fits plus one full-data refit; no tuning on held-out rows.',
        learning_rate: LEARNING_RATE,
        iterations: ITERATIONS,
        l2: L2,
        objective: 'mean(binary cross entropy) + (l2 / 2) * sum(coefficients^2); unpenalized intercept; stable sigmoid.',
        initialization: 'All coefficients and intercept start at zero; rows sorted by slug using code-unit order. Empty training partitions retain zero weights (score 0.5).',
        fold_assignment: 'Unsigned FNV-1a 32-bit over UTF-8 slug bytes modulo 5; offset 2166136261, prime 16777619; no stratification.',
        auc: 'Pooled rank concordance with half credit for exact prediction ties; null when either class is absent. Empty partitions have null metrics/base rate.',
        log_loss_epsilon: LOG_LOSS_EPSILON,
      },
      oof: metrics(rows, rows.map(row => heldOutProbabilities.get(row.slug)!)),
      in_sample: metrics(rows, probabilities),
      folds,
      full_model: fullModel,
    },
  };
}
