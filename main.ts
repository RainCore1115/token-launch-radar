import { readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { buildModel } from './lib/model.ts';

const root = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
let input = '/input/snapshot.json', out = process.env.MAKEFUN_OUTPUT_DIR || '/output';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--input') input = args[++i] ?? input;
  else if (args[i] === '--output') out = args[++i] ?? out;
  else throw new Error(`Unknown argument ${args[i]}`);
}
input = resolve(input);
if (statSync(input).isDirectory()) input = join(input, 'snapshot.json');
out = resolve(out);
const snap = JSON.parse(readFileSync(input, 'utf8'));
const model = buildModel(snap);
mkdirSync(out, { recursive: true });
const data = { ...model, as_of: snap.as_of, source: snap.source, floor_usd: snap.floor_usd };
writeFileSync(join(out, 'board.json'), JSON.stringify(data, null, 2) + '\n');
writeFileSync(join(out, 'data.js'), `window.RADAR=${JSON.stringify(data)};\n`);
cpSync(join(root, 'dashboard'), join(out, 'dashboard'), { recursive: true });
// Dossier walks dashboard/ only. Put concise computed evidence first in path order,
// keeping all full row data and audit predictions outside its 65,536-byte source cap.
const { accounted, valuation, ...rest } = model.evidence;
const { folds, ...cv } = valuation.cv;
const { predictions, ...ageSplit } = valuation.age_split;
writeFileSync(join(out, 'dashboard', '00-evidence.json'), JSON.stringify({
  as_of: snap.as_of, source: snap.source,
  accounted: { total: accounted.total, accounted: accounted.accounted, counts: accounted.counts,
    breakdown: accounted.breakdown, priority: accounted.priority, exclusion_rule: accounted.exclusion_rule },
  valuation: { kind: valuation.kind, fold_method: valuation.fold_method, prediction: valuation.prediction,
    band: valuation.band, cv: { ...cv, folds: folds.map(({ predictions, ...metrics }) => metrics) }, age_split: ageSplit },
  ...rest,
  top3: model.rows.slice(0, 3).map(r => ({ slug: r.slug, rank: r.rank, implied_value_usd: r.implied_value_usd,
    bootstrap: r.bootstrap, token_recorded_propensity: r.token_recorded_propensity, farm_cost: r.farm_cost }))
}, null, 2) + '\n');
const shots = join(root, 'screenshots');
if (existsSync(shots)) {
  const names = readdirSync(shots).filter(n => statSync(join(shots, n)).isFile());
  if (names.length > 0 && names.length < 3) throw new Error(`screenshots/ has ${names.length}; provide 3 or leave empty`);
  cpSync(shots, join(out, 'screenshots'), { recursive: true });
}
const sd = join(out, 'screenshots');
if (!existsSync(sd) || readdirSync(sd).filter(n => statSync(join(sd, n)).isFile()).length === 0) {
  console.warn('WARNING: skipping dossier until real screenshots exist.');
} else {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
    text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 }
  }));
}
