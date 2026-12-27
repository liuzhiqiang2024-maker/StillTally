'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
require('../src/fingerprint.js');

const { read } = globalThis.FPFingerprint;
const BLOCK = 8 * 1024 * 1024;
const digest = b => createHash('sha256').update(b).digest();
const warning = async (ext, ...pieces) => (await read(new Blob(pieces), { ext })).warning;
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };

test('empty files get a warning and an unambiguous key', async () => {
  const empty = await read(new Blob(), { ext: 'jpeg' });
  assert.equal(empty.warning, 'EMPTY');
  assert.equal(empty.key, 'sha256:' + digest('').toString('hex'));
});

test('identical content has the same key under different extensions', async () => {
  const blob = new Blob(['actually a text document']);
  const a = await read(blob, { ext: 'jpg' });
  const b = await read(blob, { ext: 'txt' });
  assert.equal(a.key, b.key);
  assert.equal(a.warning, 'BAD_HEADER');
  assert.equal(b.warning, null);
  assert.equal(a.key, 'sha256:' + digest('actually a text document').toString('hex'));
});

test('full block boundary uses ordinary SHA-256', async () => {
  const b = Buffer.alloc(BLOCK, 0x41);
  const result = await read(new Blob([b]));
  assert.equal(result.key, 'sha256:' + digest(b).toString('hex'));
});

test('bounded slices cover the middle and tail and report byte deltas', async () => {
  const a = Buffer.alloc(BLOCK, 0x41), b = Buffer.alloc(BLOCK, 0x42), c = Buffer.from('hello');
  const input = new Blob([a, b, c]);
  const reads = [], progress = [];
  const blob = {
    size: input.size,
    slice(start, end) {
      reads.push([start, end]);
      return input.slice(start, end);
    }
  };
  const first = await read(blob, { onBytes: n => progress.push(n) });
  assert.deepEqual(reads, [[0, BLOCK], [BLOCK, 2 * BLOCK], [2 * BLOCK, input.size]]);
  assert.deepEqual(progress, [BLOCK, BLOCK, 5]);
  const expected = digest(Buffer.concat([a, b, c].map(digest))).toString('hex');
  assert.equal(first.key, 'sha256-chunks-8m:' + expected);
  b[BLOCK / 2] ^= 1;
  const changed = await read(new Blob([a, b, c]));
  assert.notEqual(changed.key, first.key);
});

test('short reads and I/O errors are not downgraded to warnings', async () => {
  await assert.rejects(read({ size: 11, slice: () => new Blob(['partial']) }), { name: 'NotReadableError' });
  await assert.rejects(read({ size: 1, slice: () => { throw new Error('drive disconnected'); } }), /drive disconnected/);
});

test('abort works before the first block and after a completed block', async () => {
  const controller = new AbortController();
  const { signal } = controller;
  let total = 0;
  const file = new Blob([Buffer.alloc(BLOCK + 3)]);
  await assert.rejects(read(file, { signal, onBytes(n) { total += n; controller.abort(); } }), { name: 'AbortError' });
  assert.equal(total, BLOCK);
  await assert.rejects(read(file, { signal }), { name: 'AbortError' });
});

test('JPEG EOI can straddle blocks or precede appended data', async () => {
  const jpeg = Buffer.alloc(BLOCK);
  jpeg[0] = 255; jpeg[1] = 216; jpeg[BLOCK - 1] = 255;
  assert.equal(await warning('jpg', jpeg), 'TRUNCATED');
  assert.equal(await warning('jpeg', jpeg, Buffer.from([217]), 'extra'), null);
});

test('PNG signature and structural end chunk are checked, CRCs are not', async () => {
  const sig = Buffer.from('89504e470d0a1a0a', 'hex');
  const parts = [sig, u32(13), 'IHDR', Buffer.alloc(17)];
  assert.equal(await warning('png', ...parts), 'TRUNCATED');
  assert.equal(await warning('png', ...parts, u32(0), 'IEND', u32(0)), null);
  assert.equal(await warning('png', ...parts, u32(100), 'IDAT', u32(0)), 'TRUNCATED');
});

test('GIF and RIFF container warnings remain conservative', async () => {
  assert.equal(await warning('gif', 'GIF89a', Buffer.alloc(7)), 'TRUNCATED');
  assert.equal(await warning('gif', 'GIF89a', Buffer.alloc(7), ';'), null);
  assert.equal(await warning('webp', 'RIFF', Buffer.from([100, 0, 0, 0]), 'WEBP'), 'TRUNCATED');
  assert.equal(await warning('webp', 'RIFF', Buffer.from([4, 0, 0, 0]), 'WEBP'), null);
});

test('ISO boxes: extended length, size zero, unknown and split headers', async () => {
  assert.equal(await warning('mp4', u32(24), 'ftyp'), 'TRUNCATED');
  assert.equal(await warning('mov', u32(0), 'mdat', 'payload'), null);
  assert.equal(await warning('heic', u32(1), 'meta', u32(0), u32(16)), null);
  assert.equal(await warning('heic', u32(1), 'meta', u32(1), u32(0)), 'TRUNCATED');
  assert.equal(await warning('mov', u32(3), 'mdat'), 'BAD_HEADER');
  assert.equal(await warning('mov', u32(128), 'abcd'), null);
  const head = [u32(BLOCK - 4), 'free', Buffer.alloc(BLOCK - 12)];
  assert.equal(await warning('mp4', ...head, u32(40), 'mdat', 'too short'), 'TRUNCATED');
  assert.equal(await warning('mp4', ...head, u32(1), 'mdat', u32(0), u32(16)), null);
});
