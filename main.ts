// TOKEN LAUNCH RADAR — entrypoint.
// Reads the sealed snapshot, prices every tokenless protocol against
// its priced neighbours, writes /output/board.json, copies dashboard/
// and screenshots/, writes the dashboard data beside the page as
// data.js, and seals the dossier with the kit's buildDossier.
// Paths resolve from MAKEFUN_BOT_DIR / MAKEFUN_INPUT_DIR /
// MAKEFUN_OUTPUT_DIR so the program runs from any working directory
// (the grader runs it with cwd /).
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { buildBoard, type Snapshot } from './lib/model.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.MAKEFUN_BOT_DIR
  ? resolve(process.env.MAKEFUN_BOT_DIR)
  : here;
const inputDir = process.env.MAKEFUN_INPUT_DIR
  ? resolve(process.env.MAKEFUN_INPUT_DIR)
  : '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : '/output';

const snapshot = JSON.parse(
  readFileSync(join(inputDir, 'snapshot.json'), 'utf8')) as Snapshot;
const { rows, globalMultiple, categories } = buildBoard(snapshot);

mkdirSync(outDir, { recursive: true });
for (const part of ['dashboard', 'screenshots']) {
  const dest = join(outDir, part);
  rmSync(dest, { recursive: true, force: true });
  cpSync(join(repoRoot, part), dest, { recursive: true });
}

writeFileSync(join(outDir, 'board.json'), JSON.stringify({
  title: 'Token Launch Radar — implied value if the token issued today',
  as_of: snapshot.as_of,
  source: snapshot.source,
  method: 'Category mcap/TVL median of priced neighbours, shrunk to the ' +
    'global median by comp count, adjusted for momentum, chain breadth, ' +
    'listing age and size. A protocol records no token in the snapshot; ' +
    'that is not proof it has none.',
  global_multiple: globalMultiple,
  rows,
}, null, 1));

const data = {
  as_of: snapshot.as_of,
  floor_usd: snapshot.floor_usd,
  protocol_count: snapshot.protocols.length,
  watchlist_count: snapshot.watchlist.length,
  global_multiple: globalMultiple,
  categories,
  rows,
};
writeFileSync(join(outDir, 'data.js'),
  `window.RADAR_DATA = ${JSON.stringify(data)};\n`);

const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(
  `token-launch-radar: ${rows.length} rows, top ${rows[0].name} ` +
  `$${rows[0].implied_value_usd.toLocaleString('en-US')}, ` +
  `dossier ${dossier.length} bytes`);
