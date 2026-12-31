#!/usr/bin/env node
// Reproducible local Hermes export for Android and iOS with the stock Expo CLI.
//
//   node tools/mobile-export.mjs --out .cache/mobile-export/out
//   node tools/mobile-export.mjs --out <dir> --compare <earlier export with maps>
//   node tools/mobile-export.mjs --scan <dir>            (scan only, no export)
//
// Why: without source maps, hermesc stores the absolute name of the temporary
// input file (os.tmpdir()/expo-bundler-<random>-<time>/index.js) in the debug
// information of each .hbc. That puts the profile path in the executable and
// changes its hash on every export. With `--source-maps external`, the debug
// locations go to the map instead. This helper keeps that map outside the
// distributable folder, points TEMP/TMP/TMPDIR at a project-relative folder for
// the CLI process only, and rejects an export that still names a local path.
// Nothing in node_modules, the app source or the bytecode is changed.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PLATFORMS = ['android', 'ios'];

export function parseArgs(argv) {
  const o = { platforms: [...PLATFORMS], workers: 2, out: null, maps: null, tmp: null, compare: null, scan: null, report: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--out') o.out = next();
    else if (a === '--maps') o.maps = next();
    else if (a === '--tmp') o.tmp = next();
    else if (a === '--compare') o.compare = next();
    else if (a === '--scan') o.scan = next();
    else if (a === '--report') o.report = next();
    else if (a === '--workers') o.workers = Number(next());
    else if (a === '--platform') o.platforms = next().split(',').map((s) => s.trim()).filter(Boolean);
    else throw new Error(`unknown option ${a}`);
  }
  if (!o.scan && !o.out) throw new Error('--out is required');
  if (o.scan && (o.out || o.maps || o.tmp || o.compare)) throw new Error('--scan cannot export or compare');
  if (!o.platforms.length || new Set(o.platforms).size !== o.platforms.length) throw new Error('choose distinct platforms');
  if (!Number.isInteger(o.workers) || o.workers < 1 || o.workers > 2) throw new Error('--workers must be 1 or 2');
  for (const p of o.platforms) if (!PLATFORMS.includes(p)) throw new Error(`unsupported platform ${p}`);
  if (o.out) {
    o.maps ??= `${o.out}-maps`;
    o.tmp ??= `${o.out}-tmp`;
  }
  // Maps must stay private. Expo can clear the output folder on startup.
  const dirs = [o.out, o.maps, o.tmp, o.report, o.compare, o.scan].filter(Boolean).map((p) => path.resolve(ROOT, p));
  for (const [i, d] of dirs.entries()) for (const other of dirs.slice(i + 1)) {
    const overlap = (a, b) => {
      const suffix = path.relative(a, b);
      return suffix !== '..' && !suffix.startsWith('..' + path.sep) && !path.isAbsolute(suffix);
    };
    if (overlap(d, other) || overlap(other, d)) throw new Error('choose separate paths for output, private files and comparison');
  }
  for (const d of [o.out, o.maps, o.tmp, o.report].filter(Boolean)) projectRelative(d);
  return o;
}

// Inside the project, as a relative path, so nothing absolute reaches a tool.
export function projectRelative(p, root = ROOT) {
  const rel = path.relative(root, path.resolve(root, p));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('paths must point inside the project folder');
  let parent = root;
  for (const part of rel.split(path.sep)) {
    parent = path.join(parent, part);
    if (fs.existsSync(parent) && fs.lstatSync(parent).isSymbolicLink()) throw new Error('avoid symlinks in write paths');
  }
  return rel;
}

// Markers that identify this machine. Values never leave the function; the
// result names only the marker kind.
export function localMarkers({ root = ROOT, home = os.homedir(), user = os.userInfo().username } = {}) {
  const m = [];
  const add = (kind, s) => {
    if (!s || s.length < 4) return;
    const windows = s.replaceAll('/', '\\');
    for (const v of new Set([s, s.replaceAll('\\', '/'), windows, windows.replaceAll('\\', '\\\\')])) m.push({ kind, value: v });
  };
  add('project path', root);
  add('home path', home);
  add('temp path', os.tmpdir());
  m.push({ kind: 'expo temp folder', value: 'expo-bundler-' });
  m.push({ kind: 'profile temp', value: 'AppData\\Local\\Temp' });
  m.push({ kind: 'profile temp', value: 'AppData/Local/Temp' });
  if (user && user.length >= 4) {
    m.push({ kind: 'user folder', value: `Users\\${user}` });
    m.push({ kind: 'user folder', value: `Users/${user}` });
    m.push({ kind: 'user folder', value: `/home/${user}` });
  }
  return m;
}

export function walk(dir) {
  const out = [];
  const go = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) go(f);
      else if (e.isFile()) out.push(f);
    }
  };
  go(dir);
  return out;
}

const rel = (base, f) => path.relative(base, f).split(path.sep).join('/');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

// Search bytes as Latin-1 and UTF-16LE, case-insensitively for paths.
export function scanDir(dir, markers = localMarkers()) {
  const hits = [];
  const needles = markers.map((m) => ({ ...m, lo: m.value.toLowerCase() }));
  for (const f of walk(dir)) {
    const buf = fs.readFileSync(f);
    const latin = buf.toString('latin1').toLowerCase();
    const utf8 = needles.some((n) => /[^\x00-\x7f]/.test(n.lo)) ? buf.toString('utf8').toLowerCase() : '';
    const wide = buf.toString('utf16le').toLowerCase();
    const odd = buf.toString('utf16le', 1).toLowerCase();
    for (const n of needles) {
      if (latin.includes(n.lo) || utf8.includes(n.lo) || wide.includes(n.lo) || odd.includes(n.lo)) hits.push({ file: rel(dir, f), kind: n.kind });
    }
  }
  const seen = new Set();
  return hits.filter((h) => !seen.has(h.file + h.kind) && seen.add(h.file + h.kind));
}

export function moveMaps(out, maps) {
  const moved = [];
  for (const f of walk(out)) {
    if (!f.endsWith('.map')) continue;
    const dest = path.join(maps, path.relative(out, f));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (fs.existsSync(dest)) throw new Error('private map already exists');
    fs.renameSync(f, dest);
    moved.push(rel(out, f));
  }
  return moved;
}

export function manifest(dir) {
  return walk(dir).map((f) => {
    const buf = fs.readFileSync(f);
    return { file: rel(dir, f), bytes: buf.length, sha256: sha(buf) };
  });
}

// Hash all relative file names, sizes and file digests in stable order.
// Private source maps are deliberately absent from this comparison.
export function payload(dir) {
  const rows = manifest(dir).filter((f) => !f.file.endsWith('.map')).sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : 0);
  const digest = (entries) => ({ files: entries.length, bytes: entries.reduce((sum, e) => sum + e.bytes, 0), sha256: sha(JSON.stringify(entries)) });
  return { all: digest(rows), assets: digest(rows.filter((e) => e.file.startsWith('assets/'))) };
}

// The .hbc for one platform in an export folder (maps may sit beside it).
export function bundleFor(dir, platform) {
  const d = path.join(dir, '_expo', 'static', 'js', platform);
  if (!fs.existsSync(d)) return null;
  const hbc = fs.readdirSync(d).filter((n) => n.endsWith('.hbc'));
  if (hbc.length !== 1) throw new Error(`${platform}: expected one .hbc, found ${hbc.length}`);
  return path.join(d, hbc[0]);
}

export function findMap(hbcPath, mapsDirs) {
  const name = path.basename(hbcPath) + '.map';
  const platform = path.basename(path.dirname(hbcPath));
  for (const d of mapsDirs) {
    const f = path.join(d, '_expo', 'static', 'js', platform, name);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

// Source digest: module paths as the map names them (project-relative) and
// the hash of each module's content as given to the bundler.
export function sourceDigest(mapFile) {
  const m = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  const sources = m.sources ?? [];
  const content = m.sourcesContent ?? [];
  const files = new Map();
  const lf = new Map();
  sources.forEach((s, i) => {
    files.set(s, content[i] == null ? null : sha(content[i]));
    lf.set(s, content[i] == null ? null : sha(content[i].replace(/\r\n/g, '\n')));
  });
  return { count: sources.length, files, lf, mappings: sha(m.mappings ?? '') };
}

export function compareSources(a, b) {
  const changed = [];
  const lineEndings = [];
  const onlyA = [];
  const onlyB = [];
  for (const [s, h] of a.files) {
    if (!b.files.has(s)) onlyA.push(s);
    else if (b.files.get(s) !== h) (a.lf.get(s) === b.lf.get(s) ? lineEndings : changed).push(s);
  }
  for (const s of b.files.keys()) if (!a.files.has(s)) onlyB.push(s);
  return { changed, lineEndings, onlyA, onlyB, sameOrder: [...a.files.keys()].join('\n') === [...b.files.keys()].join('\n'), sameMappings: a.mappings === b.mappings };
}

// Public module names only: drop anything that looks like a local path.
const safeName = (s) => (/^[a-z]:|^\/(users|home)\//i.test(s) ? '<local path>' : s);

// Project files the map names whose mtime is after the export began: the
// bundle may hold an older copy than the map's sourcesContent.
export function editedSince(mapFile, since, root = ROOT) {
  const m = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  return (m.sources ?? []).filter((s) => {
    if (!s.startsWith('/') || s.includes('node_modules') || s.split(/[\\/]/).includes('..')) return false;
    const f = path.join(root, s.slice(1));
    return fs.existsSync(f) && fs.statSync(f).mtimeMs >= since;
  });
}

export function compareExports(dirA, mapsA, dirB, mapsB, platforms = PLATFORMS) {
  const result = {};
  for (const p of platforms) {
    const ha = bundleFor(dirA, p);
    const hb = bundleFor(dirB, p);
    if (!ha || !hb) {
      result[p] = { missing: !ha ? 'this export' : 'comparison export' };
      continue;
    }
    const r = { sameBytes: sha(fs.readFileSync(ha)) === sha(fs.readFileSync(hb)), sameName: path.basename(ha) === path.basename(hb) };
    const ma = findMap(ha, mapsA);
    const mb = findMap(hb, mapsB);
    if (ma && mb) {
      const c = compareSources(sourceDigest(ma), sourceDigest(mb));
      r.modules = sourceDigest(ma).count;
      r.changedModules = c.changed.map(safeName);
      r.lineEndingOnlyModules = c.lineEndings.length;
      r.onlyHere = c.onlyA.map(safeName);
      r.onlyThere = c.onlyB.map(safeName);
      r.sameModuleOrder = c.sameOrder;
      r.sameMappings = c.sameMappings;
    } else r.maps = 'not available on both sides';
    result[p] = r;
  }
  return result;
}

function runExport(o) {
  const outRel = projectRelative(o.out);
  const tmpRel = projectRelative(o.tmp);
  projectRelative(o.maps);
  for (const d of [outRel, o.maps]) {
    const abs = path.resolve(ROOT, d);
    if (fs.existsSync(abs) && fs.readdirSync(abs).length) throw new Error(`${d} already has files; choose an empty folder`);
  }
  fs.mkdirSync(path.resolve(ROOT, tmpRel), { recursive: true });
  const cli = path.join('node_modules', 'expo', 'bin', 'cli');
  const args = [cli, 'export', ...o.platforms.flatMap((p) => ['--platform', p]), '--source-maps', 'external', '--max-workers', String(o.workers), '--output-dir', outRel];
  // Process-local temp only; the user's environment and machine are unchanged.
  // The default public/ is exclusively a web shell. Native exports list
  // their files in metadata.json and have no use for the browser renderer.
  const webRoot = fs.mkdtempSync(path.resolve(ROOT, tmpRel, 'empty-public-'));
  const env = { ...process.env, TEMP: tmpRel, TMP: tmpRel, TMPDIR: tmpRel,
    EXPO_PUBLIC_FOLDER: projectRelative(webRoot), EXPO_NO_TELEMETRY: '1',
    EXPO_NO_DOTENV: '1', EXPO_OFFLINE: '1', CI: '1' };
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, env, stdio: ['ignore', 'inherit', 'inherit'] });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`expo export exited with ${code}`))));
  });
}

export async function main(argv = process.argv.slice(2)) {
  const o = parseArgs(argv);
  const report = {};
  if (o.report && fs.existsSync(path.resolve(ROOT, o.report))) throw new Error('choose a new report file');
  if (o.scan) {
    report.scan = scanDir(path.resolve(ROOT, o.scan));
  } else {
    const t0 = Date.now();
    await runExport(o);
    report.seconds = Math.round((Date.now() - t0) / 1000);
    const out = path.resolve(ROOT, o.out);
    const maps = path.resolve(ROOT, o.maps);
    report.mapsMoved = moveMaps(out, maps).length;
    for (const p of o.platforms) {
      const hbc = bundleFor(out, p);
      if (!hbc || !findMap(hbc, [maps])) throw new Error(p + ': expected Hermes bytecode and its private map');
    }
    report.payload = payload(out);
    if (report.payload.all.files !== report.payload.assets.files + o.platforms.length + 1 ||
        !fs.existsSync(path.join(out, 'metadata.json'))) {
      throw new Error('unexpected files in native export, check web assets and source maps');
    }
    const tmp = path.resolve(ROOT, o.tmp);
    report.tempLeftovers = fs.existsSync(tmp) ? fs.readdirSync(tmp).filter((n) => n.startsWith('expo-bundler-')).length : 0;
    report.files = manifest(out).filter((f) => /\.(hbc|json)$/.test(f.file));
    report.scan = scanDir(out);
    report.editedDuringRun = [...new Set(walk(maps).filter((f) => f.endsWith('.map')).flatMap((f) => editedSince(f, t0)).map(safeName))];
    if (o.compare) {
      const cmp = path.resolve(ROOT, o.compare);
      const previous = payload(cmp);
      report.sameAssets = previous.assets.sha256 === report.payload.assets.sha256;
      report.samePayload = previous.all.sha256 === report.payload.all.sha256;
      report.compare = compareExports(out, [maps], cmp, [`${cmp}-maps`, cmp].filter((d) => fs.existsSync(d)), o.platforms);
    }
  }
  const text = JSON.stringify(report, null, 2);
  if (o.report) fs.writeFileSync(path.resolve(ROOT, projectRelative(o.report)), text + '\n', { flag: 'wx' });
  console.log(text);
  if (report.editedDuringRun?.length) {
    console.error('source changed during export, repeat from a stable checkout');
    process.exitCode = 1;
  }
  if (report.scan.length) {
    console.error(`local path markers found in ${report.scan.length} place(s)`);
    process.exitCode = 1;
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
