/* One sequential pass. No sampling, no file names or timestamps in the key. */
(() => {
  'use strict';

  const BLOCK = 8 * 1024 * 1024;
  const tag = (b, i, n = 4) => String.fromCharCode(...b.subarray(i, i + n));
  const sha = async bytes => new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');

  function checkpoint(signal) {
    if (signal?.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');
  }

  // Interrupt an outstanding disk read in browsers, including a slow network drive.
  function load(blob, signal) {
    if (!signal || typeof FileReader === 'undefined') return blob.arrayBuffer();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      const stop = () => reader.abort();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.onabort = () => reject(signal.reason ?? new DOMException('Cancelled', 'AbortError'));
      reader.onloadend = () => signal.removeEventListener('abort', stop);
      signal.addEventListener('abort', stop, { once: true });
      reader.readAsArrayBuffer(blob);
    });
  }

  // PNG chunks and ISO BMFF top-level boxes can straddle a read boundary.
  // Retain only a partial header. Skip unknown container types rather than
  // treating arbitrary trailer bytes or a legacy MOV atom as a corrupt file.
  const atoms = new Set('ftyp moov mdat free skip wide uuid meta moof mfra sidx styp pdin idat emsg prft'.split(' '));
  function container(size, png) {
    const header = new Uint8Array(16);
    const view = new DataView(header.buffer);
    let start = png ? 8 : 0, have = 0, need = 8, done = false;
    return (bytes, offset) => {
      const end = offset + bytes.length;
      while (!done && start + have < end) {
        const i = start + have - offset;
        const n = Math.min(need - have, bytes.length - i);
        header.set(bytes.subarray(i, i + n), have);
        have += n;
        if (have < need) break;
        const type = tag(header, 4);
        let length = view.getUint32(0);
        if (png) {
          if (start === 8 && (type !== 'IHDR' || length !== 13)) return 'BAD_HEADER';
          length += 12; // 4-byte size, type and CRC, plus payload
          done = type === 'IEND';
        } else {
          if (!atoms.has(type) || length === 0) {
            done = true;
            break;
          }
          if (length === 1) {
            if (need === 8) { need = 16; continue; }
            length = view.getUint32(8) * 0x100000000 + view.getUint32(12);
          }
          if (length < need) return 'BAD_HEADER';
        }
        if (length > size - start) return 'TRUNCATED';
        start += length;
        need = 8;
        have = 0;
      }
      if (end === size && !done && (png || need === 16)) return 'TRUNCATED';
      return null;
    };
  }

  // Conservative format hints only. Embedded previews can contain their own
  // end markers. A clean result is not a decoder or a playback guarantee.
  function inspector(size, ext) {
    const png = ext === 'png' || ext === 'apng';
    const iso = /^(heic|heif|avif|mov|mp4|m4v|3gp|3g2)$/.test(ext);
    const jpeg = /^(jpe?g|jpe|jfif)$/.test(ext);
    const boxes = png || iso ? container(size, png) : null;
    let previous = -1, seenEnd = false;
    return (b, offset) => {
      if (!offset) {
        if (size < 8 && (png || iso || jpeg || ext === 'gif' || ext === 'webp')) return 'TRUNCATED';
        if (png && tag(b, 0, 8) !== '\x89PNG\r\n\x1a\n') return 'BAD_HEADER';
        if (jpeg && (b[0] !== 255 || b[1] !== 216)) return 'BAD_HEADER';
        if (ext === 'gif' && !['GIF87a', 'GIF89a'].includes(tag(b, 0, 6))) return 'BAD_HEADER';
        if (ext === 'webp') {
          if (size < 12) return 'TRUNCATED';
          if (tag(b, 0) !== 'RIFF' || tag(b, 8) !== 'WEBP') return 'BAD_HEADER';
          if (new DataView(b.buffer).getUint32(4, true) + 8 > size) return 'TRUNCATED';
        }
      }
      if (boxes) return boxes(b, offset);
      if (jpeg && !seenEnd) {
        for (let i = b.indexOf(217); i !== -1; i = b.indexOf(217, i + 1)) {
          if ((i ? b[i - 1] : previous) === 255) { seenEnd = true; break; }
        }
        previous = b[b.length - 1];
      }
      if (ext === 'gif' && !seenEnd) seenEnd = b.includes(0x3b);
      if ((jpeg || ext === 'gif') && !seenEnd && offset + b.length === size) return 'TRUNCATED';
      return null;
    };
  }

  async function read(file, { signal, onBytes, ext = '' } = {}) {
    checkpoint(signal);
    const size = file.size;
    if (!Number.isSafeInteger(size) || size < 0) throw new RangeError('Invalid file size');
    if (!globalThis.crypto?.subtle) throw new Error('Web Crypto unavailable');
    const check = inspector(size, ext.toLowerCase());
    const chunks = size > BLOCK ? new Uint8Array(32 * Math.ceil(size / BLOCK)) : null;
    let warning = size ? null : 'EMPTY', hash;
    for (let offset = 0; offset < size; offset += BLOCK) {
      const end = Math.min(size, offset + BLOCK);
      const bytes = new Uint8Array(await load(file.slice(offset, end), signal));
      checkpoint(signal);
      if (bytes.length !== end - offset) throw new DOMException('Short read', 'NotReadableError');
      if (!warning) warning = check(bytes, offset);
      hash = await sha(bytes);
      checkpoint(signal);
      if (chunks) chunks.set(hash, 32 * (offset / BLOCK));
      onBytes?.(bytes.length);
      checkpoint(signal);
    }
    // Above 8 MiB: SHA-256 of ordered raw block digests, not the conventional
    // whole-file SHA-256. The distinct prefix is part of the comparison key.
    if (chunks || size === 0) hash = await sha(chunks || new Uint8Array(0));
    checkpoint(signal);
    return { key: (chunks ? 'sha256-chunks-8m:' : 'sha256:') + hex(hash), warning };
  }

  globalThis.FPFingerprint = Object.freeze({ read });
})();
