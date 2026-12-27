'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
require('../src/core.js')
const file=(path,key)=>({path,key,size:75})
test('export includes redundant target copies and inaccessible folders',()=>{
  const left=[file('one.jpg','a')]
  const right=[file('one.jpg','a'),file('another.jpg','a'),file('more.jpg','b')]
  const r=FPCore.compare(left,right)
  const s=FPCore.csv(r.all,[{errors:[]},{entries:right,errors:[{path:'private/',error:'permission'}]}])
  assert.match(s,/"additional_copy","","another.jpg"/)
  assert.match(s,/"unreadable_folder","","private\/"/)
  assert.equal(s.split('\r\n').filter(Boolean).length,5)
})
test('fair counts with many files, duplicate paths in different albums and fewer actual copies',()=>{
  const left=Array.from({length:20000},(_,i)=>file('camera/'+i+'/pic.jpg',String(i>>1)))
  const right=left.filter((_,i)=>!(i%2))
  const r=FPCore.compare(left,right)
  assert.equal(r.matched,20000)
  assert.equal(r.uniqueMatched,10000)
  assert.equal(r.duplicates.length,10000)
  assert.equal(r.counts.exact,10000)
  assert.equal(r.counts.moved,10000)
})
