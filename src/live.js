/* StillTally · Read an Apple Live Photo pair ID without decoding the media.
 * Files remain local. Missing IDs mean "unknown", never "not a Live Photo".
 * Pairing: https://developer.apple.com/documentation/avfoundation/avcapturephotosettings/livephotomoviemetadata
 * MakerNote fields: https://exiftool.org/TagNames/Apple.html
 * Container structure: ISO/IEC 14496-12, ISO/IEC 23008-12 and QuickTime File Format.
 */
(() => {
  'use strict';
  const LIMIT = 2 * 1024 * 1024;
  const empty = () => ({id: null, kind: null});
  const ascii = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (b, at, le = false) => view(b).getUint16(at, le);
  const u32 = (b, at, le = false) => view(b).getUint32(at, le);
  const tag = (b, at) => String.fromCharCode(...b.subarray(at, at + 4));
  function requireValid(test) {
    if (!test) throw new RangeError('Incomplete or unsupported media metadata');
  }
  function uuid(s) {
    const id = s.replace(/\0$/, '').toLowerCase();
    return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) &&
      id !== '00000000-0000-0000-0000-000000000000' ? id : null;
  }
  function integer(b, at, length) {
    requireValid(length <= 8 && at + length <= b.length);
    let n = 0;
    for (let i = 0; i < length; ++i) n = n * 256 + b[at + i];
    requireValid(Number.isSafeInteger(n));
    return n;
  }
  function byteOrder(b, at) {
    const flag = u16(b, at);
    requireValid(flag === 0x4949 || flag === 0x4d4d);
    return flag === 0x4949;
  }
  function field(b, at, le, key) {
    const count = u16(b, at, le);
    requireValid(at + 2 + count * 12 <= b.length);
    for (let i = 0, p = at + 2; i < count; ++i, p += 12) {
      if (u16(b, p, le) === key) {
        return {type: u16(b,p+2,le), count: u32(b,p+4,le), value: u32(b,p+8,le)};
      }
    }
    return null;
  }
  function tiffID(b) {
    const le = byteOrder(b, 0);
    requireValid(u16(b,2,le) === 42);
    const exif = field(b, u32(b,4,le), le, 0x8769);
    if (!exif || exif.type !== 4 || exif.count !== 1) return null;
    const note = field(b, exif.value, le, 0x927c);
    if (!note || note.type !== 7 || note.count < 16 || note.value + note.count > b.length) return null;
    const maker = b.subarray(note.value, note.value + note.count);
    if (ascii.decode(maker.subarray(0,10)) !== 'Apple iOS\0') return null;
    // Apple's private IFD uses its own endianness and offsets from the MakerNote start.
    const content = field(maker, 14, byteOrder(maker,12), 17);
    if (!content || content.type !== 2 || ![36,37].includes(content.count)) return null;
    const end = content.value + content.count;
    if (end > maker.length) return null;
    return uuid(ascii.decode(maker.subarray(content.value,end)));
  }
  function jpegID(b) {
    if (u16(b,0) !== 0xffd8) return null;
    for (let p = 2; p + 4 <= b.length;) {
      if (b[p++] !== 0xff) return null;
      while (b[p] === 0xff) ++p;
      const marker = b[p++];
      if (marker === 0xda || marker === 0xd9) break;
      const n = u16(b,p);
      if (n < 2 || p + n > b.length) break;
      if (marker === 0xe1 && n > 8 && tag(b,p+2) === 'Exif' && u16(b,p+6) === 0) {
        return tiffID(b.subarray(p+8,p+n));
      }
      p += n;
    }
    return null;
  }
  // Seek over media payloads. Limit both bytes read and the number of small reads.
  function reader(file) {
    let cache, base = 0, reads = 0, budget = LIMIT, boxes = 0;
    async function get(at, n) {
      requireValid(at >= 0 && n >= 0 && at + n <= file.size);
      if (cache && at >= base && at + n <= base + cache.length) {
        return cache.subarray(at - base, at - base + n);
      }
      const size = Math.min(file.size - at, Math.max(16384,n));
      requireValid(++reads <= 48 && (budget -= size) >= 0);
      cache = new Uint8Array(await file.slice(at,at+size).arrayBuffer());
      requireValid(cache.length === size);
      base = at;
      return cache.subarray(0,n);
    }
    async function* walk(start, end) {
      while (start + 8 <= end) {
        requireValid(++boxes <= 512);
        const b = await get(start, Math.min(16,end-start));
        const box = readBox(b,0,end-start);
        yield {type: box.type, body: start+box.body, end: start+box.end};
        start += box.end;
      }
    }
    return {get,walk};
  }
  function readBox(b,p,end) {
    const size = u32(b,p);
    const n = size === 0 ? end-p : size === 1 ? integer(b,p+8,8) : size;
    const header = size === 1 ? 16 : 8;
    requireValid(n >= header && n <= end-p);
    return {type:tag(b,p+4), body:p+header, end:p+n, index:u32(b,p+4)};
  }
  function* children(b, p = 0, end = b.length) {
    let count = 0;
    while (p + 8 <= end) {
      requireValid(++count <= 8192);
      const box = readBox(b,p,end);
      yield box;
      p = box.end;
    }
  }
  function exifEntries(list) {
    const ids = new Set();
    // iinf v0 has a 16-bit entry_count; later versions have a 32-bit count.
    for (const item of children(list, list[0] === 0 ? 6 : 8)) {
      if (item.type !== 'infe') continue;
      const entry = list.subarray(item.body,item.end);
      const width = entry[0] === 2 ? 2 : entry[0] === 3 ? 4 : 0;
      if (width && tag(entry,6+width) === 'Exif') ids.add(integer(entry,4,width));
    }
    return ids;
  }
  function exifRanges(b, ids, idat, fileSize) {
    const v = b[0], off = b[4] >> 4, length = b[4] & 15, base = b[5] >> 4;
    const index = v ? b[5] & 15 : 0;
    requireValid(v <= 2 && length > 0);
    let p = 6;
    function take(n) {
      const value = integer(b,p,n);
      p += n;
      return value;
    }
    const width = v < 2 ? 2 : 4, count = take(width);
    requireValid(count <= 8192);
    const ranges = [];
    for (let i = 0; i < count; ++i) {
      const itemID = take(width), method = v ? take(2) & 15 : 0;
      const reference = take(2), offset = take(base), parts = take(2);
      if (!ids.has(itemID)) {
        p += parts * (index+off+length);
        continue;
      }
      // Only local, contiguous items have an unambiguous location here.
      requireValid(parts === 1 && reference === 0 && (method === 0 || (method === 1 && idat)));
      take(index);
      const start = (method ? idat.body : 0) + offset + take(off), n = take(length);
      requireValid(n > 4 && start + n <= (method ? idat.end : fileSize));
      ranges.push({start,n});
    }
    requireValid(ranges.length === 1 && ids.size === 1);
    return ranges[0];
  }
  async function heifID(file) {
    const {get,walk} = reader(file);
    for await (const meta of walk(0,file.size)) {
      if (meta.type !== 'meta') continue;
      let ids, locations, idat;
      for await (const box of walk(meta.body+4,meta.end)) {
        if (box.type === 'iinf') {
          ids = exifEntries(await get(box.body,box.end-box.body));
        }
        if (box.type === 'iloc') locations = await get(box.body,box.end-box.body);
        if (box.type === 'idat') idat = box;
      }
      if (!ids?.size || !locations) return null;
      const {start,n} = exifRanges(locations,ids,idat,file.size);
      const exif = await get(start,n);
      // HEIF stores an offset measured from the end of the 4-byte offset itself.
      return tiffID(exif.subarray(4 + u32(exif,0)));
    }
    return null;
  }
  function qtPair(b) {
    // QuickTime omits the version and flags that ISO BMFF normally puts in meta.
    const start = u32(b,0) === 0 ? 4 : 0;
    let keys, list;
    for (const box of children(b,start)) {
      if (box.type === 'keys') keys = b.subarray(box.body,box.end);
      if (box.type === 'ilst') list = b.subarray(box.body,box.end);
    }
    if (!keys || !list) return null;
    const count = u32(keys,4);
    requireValid(count <= 4096);
    let keyIndex = 0, p = 8;
    for (let index = 1; index <= count; ++index) {
      const n = u32(keys,p);
      requireValid(n >= 8 && p+n <= keys.length);
      if (tag(keys,p+4) === 'mdta' && n <= 96 &&
          ascii.decode(keys.subarray(p+8,p+n)) === 'com.apple.quicktime.content.identifier') {
        requireValid(!keyIndex);
        keyIndex = index;
      }
      p += n;
    }
    if (!keyIndex) return null;
    let id = null;
    for (const item of children(list)) {
      if (item.index !== keyIndex) continue;
      for (const data of children(list,item.body,item.end)) {
        if (data.type !== 'data' || data.end-data.body < 8 || data.end-data.body > 96) continue;
        const format = u32(list,data.body);
        if (format !== 1 && format !== 2) continue;
        const decoder = format === 1 ? ascii : new TextDecoder('utf-16be',{fatal:true});
        const value = uuid(decoder.decode(list.subarray(data.body+8,data.end)));
        requireValid(value && (!id || value === id));
        id = value;
      }
    }
    return id;
  }
  async function movieID(file) {
    const {get,walk} = reader(file);
    async function scan(start,end,parent) {
      for await (const box of walk(start,end)) {
        if (box.type === 'meta' && box.end-box.body >= 8) {
          const id = qtPair(await get(box.body,box.end-box.body));
          if (id) return id;
        }
        if ((!parent && box.type === 'moov') || (parent === 'moov' && box.type === 'udta')) {
          const id = await scan(box.body,box.end,box.type);
          if (id) return id;
        }
      }
      return null;
    }
    return scan(0,file.size,'');
  }
  async function inspect(file,ext) {
    try {
      if (!Number.isSafeInteger(file.size) || file.size < 16) return empty();
      let id, kind = 'still';
      switch (ext.toLowerCase().replace(/^\./,'')) {
        case 'jpg': case 'jpeg':
          id = jpegID(new Uint8Array(await file.slice(0,131072).arrayBuffer()));
          break;
        case 'heic': case 'heif':
          id = await heifID(file);
          break;
        case 'mov': case 'mp4': case 'm4v':
          kind = 'motion';
          id = await movieID(file);
          break;
      }
      return id ? {id,kind} : empty();
    } catch {
      return empty();
    }
  }
  globalThis.FPLive = Object.freeze({inspect});
})();
