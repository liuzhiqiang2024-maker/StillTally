/* All access is from user-selected handles or File objects. Never request write access. */
(() => {
  'use strict'
  const {base,isMedia,ext} = FPCore
  const checkpoint = s => { if (s?.aborted) throw new DOMException('Cancelled','AbortError') }
  const pause = () => new Promise(r => setTimeout(r,0))
  const failure = e => e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'permission' :
    e?.name === 'NotFoundError' ? 'gone' : 'unreadable'

  function fromList(files, name) {
    const list = Array.from(files)
    return {name:name || (list[0]?.webkitRelativePath || '').split('/')[0], list}
  }

  async function enumerate(dir,signal,tick = () => {}) {
    const entries=[], errors=[]
    let skipped=0, count=0
    function add(path,handle,file) {
      count++
      if (!isMedia(path) || base(path).startsWith('._')) { skipped++; return }
      entries.push({path,handle,file,size:file?.size,modified:file?.lastModified})
    }
    if (dir.handle) {
      const todo=[{h:dir.handle,prefix:'',depth:0}]
      while (todo.length) {
        const {h,prefix,depth}=todo.pop()
        checkpoint(signal)
        if (depth>100) { errors.push({path:prefix,error:'depth'}); continue }
        try {
          for await (const child of h.values()) {
            checkpoint(signal)
            const path=prefix+child.name
            if (child.kind==='directory') todo.push({h:child,prefix:path+'/',depth:depth+1})
            else if (child.kind==='file') add(path,child,null)
            else errors.push({path,error:'unreadable'})
            if (!(count%250)) tick(count)
          }
        } catch (e) {
          checkpoint(signal)
          errors.push({path:prefix||'/',error:failure(e)})
        }
      }
    } else {
      for (const f of dir.list) {
        checkpoint(signal)
        const path=f.relative || f.webkitRelativePath || f.name
        add(f.relative || path.slice(path.indexOf('/')+1),null,f)
        if (!(count%1500)) {tick(count); await pause()}
      }
    }
    checkpoint(signal)
    entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)
    return {entries,errors,skipped}
  }

  async function separation(a,b) {
    if (!a.handle || !b.handle) return 'unchecked'
    try {
      if (await a.handle.isSameEntry(b.handle)) return 'overlap'
      const paths=await Promise.all([a.handle.resolve(b.handle),b.handle.resolve(a.handle)])
      return paths.some(p=>p!==null) ? 'overlap' : 'separate'
    } catch { return 'unchecked' }
  }

  async function run(inventories,signal,tick) {
    if (!globalThis.crypto?.subtle) throw Error('crypto')
    const files=inventories.flatMap(x=>x.entries)
    const stats={total:files.length,done:0,bytes:0,path:'',stage:'read',checked:0}
    let next=0, last=0
    function report(x,force=false) {
      if (force || performance.now()-last>85) {
        last=performance.now()
        stats.path=x?.path || ''
        tick({...stats})
      }
    }
    async function worker() {
      while (next<files.length) {
        checkpoint(signal)
        const x=files[next++]
        x.key=null;x.error=null;x.warning=null;x.live=null
        const e=ext(x.path)
        report(x)
        try {
          const f=x.handle ? await x.handle.getFile() : x.file
          x.size=f.size
          x.modified=f.lastModified
          const fp=await FPFingerprint.read(f,{ext:e,signal,onBytes:n=>{stats.bytes+=n;report(x)}})
          checkpoint(signal)
          if (/^(jpe?g|heic|heif|mov|mp4|m4v)$/.test(e)) {
            try { x.live=await FPLive.inspect(f,e) } catch { x.live=null }
          }
          x.key=fp.key
          x.warning=fp.warning
        } catch (err) {
          checkpoint(signal)
          x.key=null
          x.error=failure(err)
        }
        stats.done++
        if (!(stats.done%150)) await pause()
      }
    }
    await Promise.all([worker(),worker()])
    checkpoint(signal)
    stats.stage='check'
    // A read file might be changed while the other side is still being scanned.
    // File inputs provide snapshots, whereas handles permit a fresh metadata check.
    next=0
    async function recheck(){
      while(next<files.length) {
        checkpoint(signal)
        const x=files[next++]
        if (x.handle && x.key) {
          try {
            const f=await x.handle.getFile()
            if (x.size!==f.size || x.modified!==f.lastModified) {
              x.error='changed';x.key=null;x.live=null
            }
          } catch(e) { x.error=failure(e);x.key=null;x.live=null }
        }
        stats.checked++
        report(x)
        if (!(stats.checked%1000)) await pause()
      }
    }
    await Promise.all([recheck(),recheck()])
    checkpoint(signal)
    report(null,true)
    const result=FPCore.compare(inventories[0].entries,inventories[1].entries,{
      incompleteLeft:inventories[0].errors.length, incompleteRight:inventories[1].errors.length
    })
    return {...result,stats}
  }
  globalThis.FPScan={fromList,enumerate,separation,run}
})()
