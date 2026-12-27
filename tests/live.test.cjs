'use strict';
// Media structures here are synthetic; no personal photos or capture metadata.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/live.js');
const {inspect} = globalThis.FPLive;

const ID = 'BAF1158D-8CDF-4AD9-A79E-23E86055E829';
const ALT = '0A516211-3F55-4F91-A6F2-CCDC402C9D63';
const none = {id:null,kind:null};
const still = {id:ID.toLowerCase(),kind:'still'};
const motion = {id:ID.toLowerCase(),kind:'motion'};
const b = (...parts) => Buffer.concat(parts.map(p => Buffer.from(p)));
const int = (n,width=4,le=false) => {
  const a = Buffer.alloc(width);
  a[le ? 'writeUIntLE' : 'writeUIntBE'](n,0,width);
  return a;
};
const box = (type,...parts) => {
  const payload = b(...parts);
  return b(int(8+payload.length),type,payload);
};
function tiff(id = ID, little = false, noteLittle = false) {
  function dir(little, key, type, count, offset) {
    const x = (n,w=2) => int(n,w,little);
    return b(x(1),x(key),x(type),x(count,4),x(offset,4),x(0,4));
  }
  const maker = b('Apple iOS\0\0\x01',noteLittle ? 'II' : 'MM',
                  dir(noteLittle,17,2,id.length+1,32),id,'\0');
  return b(little ? 'II' : 'MM',int(42,2,little),int(8,4,little),
           dir(little,0x8769,4,1,26),dir(little,0x927c,7,maker.length,44),maker);
}
function jpeg(data) {
  const exif = b('Exif\0\0',data);
  return b([255,216,255,224,0,5],'abc',[255,225],int(exif.length+2,2),exif,[255,217]);
}
function heif({inline=false, offset=6, v=0}={}) {
  const exif = b(int(offset),offset === 6 ? 'Exif\0\0' : '',tiff());
  const ftyp = box('ftyp','heic',int(0),'mif1');
  const ver = v===2 ? 3 : 2;
  const w = v===2 ? 4 : 2;
  const iinf = box('iinf',int(0),int(1,2),box('infe',[ver,0,0,0],int(10,w),int(0,2),'Exif','\0'));
  const meta = loc => {
    const iloc = box('iloc',[v,0,0,0,0x44,0],int(1,w),int(10,w),
                     v ? int(inline?1:0,2) : '',int(0,2),int(1,2),int(loc),int(exif.length));
    return box('meta',int(0),iinf,iloc,inline ? box('idat',exif) : '');
  };
  if (inline) return b(ftyp,meta(0));
  return b(ftyp,meta(ftyp.length+meta(0).length+8),box('mdat',exif));
}
function mov({full=false,wrong=false,udta=false,wide=false,conflict=false}={}) {
  const pair = 'com.apple.quicktime.content.identifier';
  const keys = box('keys',int(0),int(2),box('mdta','com.apple.quicktime.make'),box('mdta',pair));
  const data = id => box('data',int(wide ? 2 : 1),int(0),
                         wide ? Buffer.from(id,'utf16le').swap16() : id);
  const list = box('ilst',box(int(1),data(ALT)),
                   box(int(wrong?3:2),data(ID),conflict?data(ALT):''));
  const meta = box('meta',full ? int(0) : '',box('hdlr',int(0),int(0),'mdta'),keys,list);
  return box('moov',box('mvhd',int(0)),udta ? box('udta',meta) : meta);
}
test('JPEG reads only the Apple MakerNote UUID and respects both byte orders', async () => {
  for (const little of [true,false]) {
    for (const inner of [true,false]) {
      assert.deepEqual(await inspect(new Blob([jpeg(tiff(ID,little,inner))]),'.JPG'),still);
    }
  }
});
test('HEIF locates the Exif item in mdat or idat, including extended item IDs', async () => {
  for (const props of [{}, {inline:true,v:1}, {v:2,offset:0}]) {
    assert.deepEqual(await inspect(new Blob([heif(props)]),'heic'),still);
  }
});
test('QuickTime keys index selects the right value and supports both meta headers',async () => {
  for (const props of [{}, {full:true}, {full:true,udta:true,wide:true}]) {
    assert.deepEqual(await inspect(new Blob([mov(props)]),'mov'),motion);
  }
});
test('seeks over a virtual 6 GiB movie without buffering its media data',async () => {
  const gap = 6*2**30;
  const head = b(int(1),'mdat',int(1),int(2**31));
  const tail = mov();
  let bytes = 0;
  const file = {size:gap+tail.length,slice(start,end) {
    bytes += end-start;
    const out = Buffer.alloc(end-start);
    if (start===0) head.copy(out);
    if (start===gap) tail.copy(out);
    return new Blob([out]);
  }};
  assert.deepEqual(await inspect(file,'mov'),motion);
  assert(bytes<18000);
});
test('unrelated metadata, ambiguous IDs and invalid strings are never inferred',async () => {
  for (const [ext,file] of [
    ['mov',mov({wrong:true})], ['mp4',mov({conflict:true})],
    ['mov',box('mdat','com.apple.quicktime.content.identifier',ID)],
    ['jpg',jpeg(tiff('x'.repeat(36)))], ['heif',box('mdat',tiff())],
    ['png',jpeg(tiff())], ['jpg',b([255,216,255,218,0,2],jpeg(tiff()))]
  ]) assert.deepEqual(await inspect(new Blob([file]),ext),none);
});
test('invalid lengths, zero-sized boxes, partial headers and read failures stay local',async () => {
  for (const [ext,file] of [['jpg',jpeg(tiff())],['mov',mov()],['heic',heif()]]) {
    for (let i=0; i<file.length-2; i+=7) {
      assert.deepEqual(await inspect(new Blob([file.subarray(0,i)]),ext),none);
    }
    assert.deepEqual(await inspect(new Blob([Buffer.alloc(80)]),ext),none);
    assert.deepEqual(await inspect({size:1024,slice(){throw new Error('read denied');}},ext),none);
    assert.deepEqual(await inspect(new Blob([int(1),'moov',Buffer.alloc(40,255)]),ext),none);
  }
});
