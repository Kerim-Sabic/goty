// Unit checks for tools/mobile-export.mjs. No export runs here; set
// MOBILE_EXPORT_DIR to a finished export folder to scan it as well.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT, compareExports, editedSince, localMarkers, moveMaps, parseArgs, payload, projectRelative, scanDir } from '../tools/mobile-export.mjs';

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mobile-export-test-'));
const put = (base, rel, data) => {
  const f = path.join(base, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, data);
};
const js = (p) => `_expo/static/js/${p}`;

test('options default to both platforms, two workers and folders beside the output', () => {
  const o = parseArgs(['--out', '.cache/x']);
  assert.deepEqual(o.platforms, ['android', 'ios']);
  assert.equal(o.workers, 2);
  assert.equal(o.maps, '.cache/x-maps');
  assert.equal(o.tmp, '.cache/x-tmp');
  assert.throws(() => parseArgs([]), /--out/);
  assert.throws(() => parseArgs(['--out', 'x', '--workers', '4']), /workers/);
  assert.throws(() => parseArgs(['--out', 'x', '--platform', 'web']), /unsupported/);
  assert.throws(() => parseArgs(['--out']), /needs a value/);
  assert.throws(() => parseArgs(['--out', 'x', '--platform', ',']), /distinct/);
  assert.throws(() => parseArgs(['--out', 'x', '--platform', 'ios,ios']), /distinct/);
});

test('maps, logs and temporary inputs cannot be put inside a distributable', () => {
  for (const flag of ['--maps', '--report', '--tmp', '--compare']) {
    for (const dest of ['.cache/out', '.cache/out/child', '.cache']) {
      assert.throws(() => parseArgs(['--out', '.cache/out', flag, dest]), /separate/);
    }
  }
  assert.throws(() => parseArgs(['--scan', '.cache/build', '--out', '.cache/b']), /cannot export/);
  assert.throws(() => parseArgs(['--out', '.cache/build', '--report', '../file']), /inside/);
});

test('paths stay relative and inside the project', () => {
  assert.equal(projectRelative('.cache/a'), path.join('.cache', 'a'));
  assert.throws(() => projectRelative('..'), /inside/);
  assert.throws(() => projectRelative(os.homedir()), /inside/);
  assert.throws(() => projectRelative(ROOT), /inside/);
});

test('scanner finds local markers in Latin-1 and UTF-16 bytes and passes clean output', () => {
  const d = scratch();
  try {
    const markers = localMarkers({ root: 'D:\\work\\game', home: 'C:\\Users\\sample', user: 'sample' });
    put(d, js('android/a.hbc'), Buffer.concat([Buffer.from([0xc6, 0x1f]), Buffer.from('C:\\Users\\sample\\AppData\\Local\\Temp\\expo-bundler-0.1-2\\index.js', 'latin1')]));
    put(d, js('ios/a.hbc'), Buffer.from('d:/work/game/src/x.ts', 'utf16le'));
    put(d, 'metadata.json', '{"version":0}');
    put(d, 'odd.bin', Buffer.concat([Buffer.from([9]), Buffer.from('D:\\Work\\GAME\\a.ts', 'utf16le')]));
    put(d, 'escaped.json', JSON.stringify({ path: 'D:\\WORK\\GAME\\a.ts' }));
    const kinds = (f) => scanDir(d, markers).filter((h) => h.file === f).map((h) => h.kind).sort();
    assert.deepEqual(kinds(js('android/a.hbc')), ['expo temp folder', 'home path', 'profile temp', 'user folder']);
    assert.deepEqual(kinds(js('ios/a.hbc')), ['project path']);
    assert.deepEqual(kinds('metadata.json'), []);
    assert.deepEqual(kinds('odd.bin'), ['project path']);
    assert.deepEqual(kinds('escaped.json'), ['project path']);
    assert.ok(scanDir(d, markers).every((h) => !JSON.stringify(h).includes('sample')), 'hits name the kind, not the value');
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('maps leave the distributable folder and the comparison names changed modules', () => {
  const d = scratch();
  try {
    const map = (content) => JSON.stringify({ version: 3, sources: ['/src/a.ts', '/src/b.ts'], sourcesContent: content, mappings: 'AAAA' });
    put(d, `a/${js('android/index-1.hbc')}`, 'same');
    put(d, `a/${js('android/index-1.hbc.map')}`, map(['a', 'b']));
    put(d, `b/${js('android/index-2.hbc')}`, 'other');
    put(d, `b/${js('android/index-2.hbc.map')}`, map(['a', 'B']));
    const moved = moveMaps(path.join(d, 'a'), path.join(d, 'a-maps'));
    assert.deepEqual(moved, [js('android/index-1.hbc.map')]);
    assert.ok(!fs.existsSync(path.join(d, 'a', js('android/index-1.hbc.map'))));
    const r = compareExports(path.join(d, 'a'), [path.join(d, 'a-maps')], path.join(d, 'b'), [path.join(d, 'b')], ['android', 'ios']);
    assert.equal(r.android.sameBytes, false);
    assert.equal(r.android.sameName, false);
    assert.deepEqual(r.android.changedModules, ['/src/b.ts']);
    assert.equal(r.android.lineEndingOnlyModules, 0);
    assert.equal(r.android.sameModuleOrder, true);
    assert.equal(r.ios.missing, 'this export');
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('line-ending-only differences are counted apart from real changes', () => {
  const d = scratch();
  try {
    const map = (c) => JSON.stringify({ sources: ['/a.ts'], sourcesContent: [c], mappings: '' });
    put(d, `a/${js('ios/index-1.hbc')}`, 'x');
    put(d, `a/${js('ios/index-1.hbc.map')}`, map('a\nb\n'));
    put(d, `b/${js('ios/index-1.hbc')}`, 'x');
    put(d, `b/${js('ios/index-1.hbc.map')}`, map('a\r\nb\r\n'));
    const r = compareExports(path.join(d, 'a'), [path.join(d, 'a')], path.join(d, 'b'), [path.join(d, 'b')], ['ios']);
    assert.equal(r.ios.sameBytes, true);
    assert.deepEqual(r.ios.changedModules, []);
    assert.equal(r.ios.lineEndingOnlyModules, 1);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('payload fingerprints cover changes to an asset, its name and metadata, excluding the private map', () => {
  const d = scratch();
  try {
    put(d, 'assets/a', 'x');
    put(d, 'metadata.json', '{}');
    const first = payload(d);
    assert.equal(first.assets.files, 1);
    assert.equal(first.all.files, 2);
    put(d, js('android/a.hbc.map'), 'source');
    assert.deepEqual(payload(d), first);
    put(d, 'metadata.json', '[]');
    assert.notDeepEqual(payload(d).all, first.all);
    assert.deepEqual(payload(d).assets, first.assets);
    put(d, 'assets/a', 'y');
    const next = payload(d);
    assert.notDeepEqual(next.assets, first.assets);
    fs.renameSync(path.join(d, 'assets/a'), path.join(d, 'assets/b'));
    assert.notDeepEqual(payload(d).assets, next.assets);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('a project source edited while bundling must be identified', () => {
  const d = scratch();
  try {
    put(d, 'src/ui.ts', 'a');
    put(d, 'node_modules/lib/ui.ts', 'a');
    put(d, 'code.map', JSON.stringify({ sources: ['/src/ui.ts', '/node_modules/lib/ui.ts', '/../src/ui.ts'] }));
    const file = path.join(d, 'code.map');
    const mtime = fs.statSync(path.join(d, 'src/ui.ts')).mtimeMs;
    assert.deepEqual(editedSince(file, mtime - 1, d), ['/src/ui.ts']);
    assert.deepEqual(editedSince(file, mtime + 1, d), []);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test('a finished export, when given, names no local path', { skip: !process.env.MOBILE_EXPORT_DIR }, () => {
  assert.deepEqual(scanDir(path.resolve(ROOT, process.env.MOBILE_EXPORT_DIR)), []);
});
