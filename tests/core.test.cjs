'use strict';

// Synthetic fixtures only. The handles expose enumeration and snapshots but
// deliberately provide no write, delete or permission-requesting operations.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/core.js');
require('../src/fingerprint.js');
require('../src/live.js');
require('../src/scan.js');

const { compare, csv, matched, unsettled } = globalThis.FPCore;
const { fromList, enumerate, separation, run } = globalThis.FPScan;
const rec = (path, key, props = {}) => ({ path, key, size: 32, ...props });
const getStatuses = rows => rows.map(r => r.status);
const noProgress = () => {};
const inventory = (entries = [], errors = []) => ({ entries, errors, skipped: 0 });
const file = (path, contents = 'image', lastModified = 1) => {
  const f = new File([contents], path.split('/').at(-1), { lastModified });
  Object.defineProperty(f, 'webkitRelativePath', { value: path });
  return f;
};
function handle(name, getFile) {
  return { kind: 'file', name, getFile };
}
function dir(name, children = [], failure) {
  return {
    kind: 'directory', name,
    async *values() {
      yield* children;
      if (failure) throw new DOMException('Synthetic I/O failure', failure);
    }
  };
}

test('every source entry is classified once, and extras remain separate', () => {
  const left = [
    rec('ok.png', 'ok'), rec('moved.jpeg', 'm'), rec('absent.png', 'missing'),
    rec('A/IMG.jpg', 'before'), rec('broken.gif', null, { error: 'gone' })
  ];
  const right = [rec('ok.png', 'ok'), rec('new/renamed.jpg', 'm'), rec('B/img.JPG', 'after')];
  const r = compare(left, right);
  assert.deepEqual(getStatuses(r.rows), ['exact', 'moved', 'missing', 'conflict', 'unknown']);
  assert.deepEqual(r.rows.map(x => x.file), left);
  assert.equal(r.rows[3].other, right[2]);
  assert.equal(r.matched, 2);
  assert.equal(r.attention, 3);
  assert.equal(r.sourceBlind, true);
  assert.deepEqual(getStatuses(r.extras), ['unverified']);
  assert.deepEqual(r.all.map(x => x.id), [0, 1, 2, 3, 4, 5]);
  assert.equal(Object.values(r.counts).reduce((a, n) => a + n, 0), r.all.length);
});

test('renamed matching content takes priority over an occupied original path', () => {
  const shadow = rec('old.mov', 'replaced');
  const found = rec('archive/renamed.mov', 'original');
  const r = compare([rec('old.mov', 'original')], [shadow, found]);
  const [row] = r.rows;
  assert.equal(row.status, 'moved');
  assert.equal(row.shadow, shadow);
  assert.equal(row.other, found);
  assert.deepEqual(row.targets, [found]);
  assert.equal(r.extras[0].file, shadow);
  assert.equal(r.counts.extra, 1);
});

test('content coverage and copy counts are independent, exact path beats first matching target', () => {
  const left = [rec('a.jpg', '1'), rec('b.jpg', '1'), rec('c.jpg', '2')];
  const right = [rec('new.jpg', '1'), rec('a.jpg', '1')];
  const r = compare(left, right);
  assert.deepEqual(getStatuses(r.rows), ['exact', 'moved', 'missing']);
  assert.equal(r.matched, 2);
  assert.equal(r.unique, 2);
  assert.equal(r.uniqueMatched, 1);
  assert.equal(r.rows[0].other, right[1]);
  assert.equal(r.rows[0].targets.length, 2);
  assert.equal(r.rows[1].peers.length, 2);
  assert.deepEqual(r.duplicates, [left.slice(0, 2)]);
  assert.equal(compare(left, right.slice(1)).matched, 2);
});

test('matching requires equal length and fingerprint, not just same path or normalized name', () => {
  const a = rec('A/café.jpg', 'A');
  const b = rec('B/cafe\u0301.JPG', 'B');
  const c = rec('A/café.jpg', 'A', { size: 64 });
  const r = compare([a], [b, c]);
  assert.equal(r.rows[0].status, 'conflict');
  assert.deepEqual(r.rows[0].conflicts, [b, c]);
  assert.equal(r.rows[0].other, c);
  assert.equal(r.uniqueMatched, 0);
});

test('an incomplete target never establishes absence, but retains known matches', () => {
  for (const [extra, flags] of [
    [[], { incompleteRight: true }],
    [[rec('denied.jpg', null, { error: 'permission' })], {}]
  ]) {
    const r = compare([rec('x.jpg', 'ok'), rec('y.jpg', 'absent')],
      [rec('x.jpg', 'ok'), ...extra], flags);
    assert.equal(r.blind, true);
    assert.deepEqual(getStatuses(r.rows), ['exact', 'unknown']);
    assert.equal(r.counts.missing, 0);
  }
  const partial = compare([], [rec('another.jpg', '3')], { incompleteLeft: true });
  assert.equal(partial.counts.extra, 0);
  assert.equal(partial.counts.unverified, 1);
});

test('empty or unreadable files cannot prove coverage even with equal fingerprints', () => {
  const empty = rec('zero.jpg', 'digest-of-empty', { size: 0, warning: 'EMPTY' });
  const unreadable = rec('closed.mov', 'old', { error: 'changed' });
  const r = compare([empty, unreadable], [{ ...empty }, { ...unreadable }]);
  assert.equal(r.matched, 0);
  assert.equal(r.unique, 0);
  assert.equal(r.counts.unknown, 2);
  assert.equal(r.counts.unverified, 2);
  assert.equal(r.rows[0].warn, 'EMPTY');
  assert.equal(r.attention, 2);
});

test('identical damaged files still require attention on either side', () => {
  for (const [a, b] of [['TRUNCATED', null], [null, 'BAD_HEADER']]) {
    const r = compare([rec('a.jpg', '1', { warning: a })], [rec('a.jpg', '1', { warning: b })]);
    assert.equal(matched(r.rows[0]), true);
    assert.ok(unsettled(r.rows[0]));
    assert.equal(r.rows[0].warn, a || b);
    assert.equal(r.attention, 1);
  }
});

test('Live Photo IDs link renamed components, report source and destination gaps separately', () => {
  const still = rec('2024/image.heic', 'A', { live: { id: 'pair1', kind: 'still' } });
  const motion = rec('2026/video.mp4', 'B', { live: { id: 'pair1', kind: 'motion' } });
  const orphan = rec('IMG_01.mov', 'C', { live: { id: 'pair2', kind: 'motion' } });
  const r = compare([still, motion, orphan], [rec('other/heic.heic', 'A'), { ...orphan }]);
  assert.deepEqual(r.issues.map(g => g.issue), ['backupGap', 'sourceGap']);
  assert.equal(r.rows[0].pair.confirmed, true);
  assert.equal(r.rows[0].pair, r.rows[1].pair);
  assert.equal(r.rows[2].pair.confirmed, true);
  const complete = compare([still, motion], [rec('moved.heic', 'A'), rec('clip.mp4', 'B')]);
  assert.equal(complete.groups.length, 1);
  assert.equal(complete.issues.length, 0);
  assert.match(csv(r.rows), /"metadata","backupGap"/);
});

test('same-stem suggestions are limited to an unambiguous same-directory still and MOV', () => {
  const still = rec('a/IMG_01.HEIC', '1'), mov = rec('a/img_01.mov', '2');
  const r = compare([still, mov], [still]);
  assert.equal(r.groups.length, 1);
  assert.equal(r.groups[0].confirmed, false);
  assert.equal(r.groups[0].issue, 'backupGap');
  assert.match(csv(r.rows), /"filename_hint"/);
  assert.equal(compare([still, { ...mov, path: 'b/img_01.mov' }], []).groups.length, 0);
  assert.equal(compare([still, mov, rec('a/IMG_01.jpg', '3')], []).groups.length, 0);
  assert.equal(compare([still, rec('a/IMG_01.mp4', '4')], []).groups.length, 0);
});

test('CSV handles BOM, CRLF, quoted names and formula-like prefixes on both sides', () => {
  const prefixes = ['=', '+', '-', '@', '\t', '\n', '\r', ' \t=', '\ufeff@', '　＝', '＋', '－', '＠'];
  for (const prefix of prefixes) {
    const src = prefix + 'SRC.jpg', dest = prefix + 'DEST.jpg';
    const r = compare([rec(src, 'a')], [rec(dest, 'a')]);
    const data = csv(r.all);
    assert.ok(data.startsWith('\uFEFF"status"'));
    assert.ok(data.endsWith('\r\n'));
    const escaped = [src, dest].map(name => '"\'' + name + '"').join(',');
    assert.ok(data.includes(escaped));
  }
  const quoted = csv(compare([rec('照片,"雪"\n2.png', 'b')], []).all);
  assert.ok(quoted.includes('"照片,""雪""\n2.png"'));
  assert.ok(csv(compare([], [rec('=extra.png', 'x')]).all).includes('"\'=extra.png"'));
});

test('relative list paths preserve nested folders and ignore sidecars or AppleDouble files', async () => {
  const left = fromList([file('旅行/z/IMG_01.JPG'), file('旅行/._a.HEIC'),
    file('旅行/meta.json'), file('旅行/A.dng'), file('旅行/v/M.mp4')]);
  assert.equal(left.name, '旅行');
  const r = await enumerate(left);
  assert.deepEqual(r.entries.map(x => x.path), ['A.dng', 'v/M.mp4', 'z/IMG_01.JPG']);
  assert.equal(r.skipped, 2);
  assert.deepEqual(r.errors, []);
});

test('directory permission failures propagate uncertainty, with accessible subtrees retained', async () => {
  const a = dir('source', [handle('ok.dng', async () => file('ok.dng'))]);
  const b = dir('dest', [dir('private', [], 'NotAllowedError'), dir('other', [
    handle('extra.dng', async () => file('extra.dng', 'more'))])]);
  const inventories = await Promise.all([a, b].map(h => enumerate({ handle: h })));
  assert.deepEqual(inventories[1].errors, [{ path: 'private/', error: 'permission' }]);
  const r = await run(inventories, null, noProgress);
  assert.equal(r.counts.unknown, 1);
  assert.equal(r.extras[0].file.path, 'other/extra.dng');
  assert.equal(r.blind, true);
});

test('file handles map read errors and recheck errors without stopping good files', async () => {
  const broken = {
    getFile() { throw new DOMException('No access', 'SecurityError'); }
  };
  let calls = 0;
  const gone = {
    async getFile() {
      if (++calls > 1) throw new DOMException('Deleted', 'NotFoundError');
      return file('gone.dng');
    }
  };
  const a = inventory([{ path: 'locked.dng', handle: broken }, { path: 'gone.dng', handle: gone },
    { path: 'ok.dng', file: file('ok.dng') }]);
  const b = inventory([{ path: 'ok.dng', file: file('ok.dng') }]);
  const r = await run([a, b], null, noProgress);
  assert.deepEqual(getStatuses(r.rows), ['unknown', 'unknown', 'exact']);
  assert.equal(r.rows[0].file.error, 'permission');
  assert.equal(r.rows[1].file.error, 'gone');
  assert.equal(r.stats.done, 4);
  assert.equal(r.stats.checked, 4);
});

test('a size or timestamp change on final handle check invalidates a previous match', async () => {
  for (const changed of [file('copy.dng', 'other', 2), file('copy.dng', 'larger', 1)]) {
    const snapshots = [file('copy.dng'), changed];
    const b = inventory([{ path: 'copy.dng', handle: handle('copy.dng', () => snapshots.shift()) }]);
    const a = inventory([{ path: 'src.dng', file: file('src.dng') }]);
    const r = await run([a, b], null, noProgress);
    assert.equal(r.matched, 0);
    assert.equal(r.rows[0].status, 'unknown');
    assert.equal(r.extras[0].file.error, 'changed');
    assert.equal(r.extras[0].file.key, null);
  }
});

test('folder identity and nesting are rejected in either direction, fallback is explicitly unchecked', async () => {
  const folder = path => ({ handle: {
    path,
    isSameEntry: async h => h.path === path,
    resolve: async h => h.path.startsWith(path + '/') ? h.path.slice(path.length + 1).split('/') : null
  } });
  const a = folder('photos'), b = folder('photos/child'), c = folder('photos2');
  assert.equal(await separation(a, a), 'overlap');
  assert.equal(await separation(a, b), 'overlap');
  assert.equal(await separation(b, a), 'overlap');
  assert.equal(await separation(a, c), 'separate');
  assert.equal(await separation(fromList([]), a), 'unchecked');
  assert.equal(await separation({ handle: {} }, a), 'unchecked');
});

test('folder enumeration and in-flight reads honor abort without reporting false omissions', async () => {
  const early = new AbortController();
  early.abort();
  await assert.rejects(enumerate(fromList([file('root/photo.dng')]), early.signal), { name: 'AbortError' });
  const midway = new AbortController();
  const root = dir('root');
  root.values = async function* () {
    yield handle('one.dng', () => file('one.dng'));
    midway.abort();
    yield handle('two.dng', () => file('two.dng'));
  };
  await assert.rejects(enumerate({ handle: root }, midway.signal), { name: 'AbortError' });
  const late = new AbortController();
  const h = handle('file.dng', async () => { late.abort(); return file('file.dng'); });
  await assert.rejects(run([inventory([{ path: h.name, handle: h }]), inventory()], late.signal, noProgress),
    { name: 'AbortError' });
});

test('synthetic migration runs end-to-end through both scans with correct progress totals', async () => {
  const a = [file('phone/a.dng', 'aa'), file('phone/b.dng', 'bb'), file('phone/c.dng', 'cc'),
    file('phone/d.dng', 'dd'), file('phone/e.jpg', ''), file('phone/f.jpg', 'not jpeg')];
  const b = [file('nas/a.dng', 'aa'), file('nas/old/other.dng', 'bb'), file('nas/c.dng', 'Cf'),
    file('nas/e.jpg', ''), file('nas/f.jpg', 'not jpeg')];
  const input = await Promise.all([a, b].map(files => enumerate(fromList(files))));
  const progress = [];
  const result = await run(input, null, snapshot => progress.push(snapshot));
  assert.deepEqual(getStatuses(result.rows), ['exact', 'moved', 'conflict', 'missing', 'unknown', 'exact']);
  assert.equal(result.rows[4].warn, 'EMPTY');
  assert.equal(result.rows[5].warn, 'BAD_HEADER');
  assert.equal(result.attention, 4);
  assert.deepEqual(progress.at(-1), result.stats);
  assert.equal(result.stats.done, a.length + b.length);
  assert.equal(result.stats.checked, result.stats.total);
  assert.equal(result.stats.bytes, [...a, ...b].reduce((sum, x) => sum + x.size, 0));
});
