/* StillTally | A content match is a presence check, not proof of independent copies. */
(() => {
  'use strict'
  const photos = new Set('jpg jpeg jpe jfif png apng gif bmp tif tiff heic heif avif webp jxl dng cr2 cr3 nef nrw arw raf rw2 orf pef srw raw crw rwl 3fr fff iiq x3f mos dcr kdc mrw erf srf sr2'.split(' '))
  const videos = new Set('mov mp4 m4v avi webm mkv 3gp 3g2 mts m2ts ts mpg mpeg mod wmv flv vob mxf insv m2t m4p'.split(' '))
  const ext = p => (p.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase()
  const isMedia = p => photos.has(ext(p)) || videos.has(ext(p))
  const kind = p => videos.has(ext(p)) ? 'video' : 'photo'
  const base = p => p.slice(p.lastIndexOf('/') + 1)
  const norm = p => p.normalize('NFC').toLowerCase()
  const index = (array, key) => {
    const m = new Map()
    for (const x of array) {
      const k = key(x)
      if (!k) continue
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(x)
    }
    return m
  }
  const valid = x => x.key && !x.error && x.size > 0 && x.key + '/' + x.size
  const matched = r => r.status === 'exact' || r.status === 'moved'
  const unsettled = r => !matched(r) || r.warn
  const keyName = x => norm(base(x.path))
  const stillExt = new Set(['jpeg','jpg','heic','heif'])
  const motionExt = new Set(['mov','mp4','m4v'])

  // A filename is never sufficient evidence of a Live Photo. A stem-only
  // suggestion requires a still AND a movie in the same source directory.
  function pair(rows) {
    const groups = []
    const ids = index(rows, r => r.file.live?.id)
    const byStem = index(rows, r => {
      const e = ext(r.file.path)
      return !r.file.live?.id && (stillExt.has(e) || e === 'mov') &&
        norm(r.file.path.slice(0, -e.length))
    })
    function consider(entries, confirmed) {
      const a = entries.filter(r => confirmed ? r.file.live.kind === 'still' : stillExt.has(ext(r.file.path)))
      const b = entries.filter(r => confirmed ? r.file.live.kind === 'motion' : motionExt.has(ext(r.file.path)))
      if (!confirmed && (a.length !== 1 || b.length !== 1)) return
      const issue = !a.length || !b.length ? 'sourceGap' :
        !a.some(r => !unsettled(r)) || !b.some(r => !unsettled(r)) ? 'backupGap' : null
      const group = {confirmed, issue, rows: entries}
      groups.push(group)
      for (const row of entries) row.pair = group
    }
    for (const entries of ids.values()) consider(entries, true)
    for (const entries of byStem.values()) consider(entries, false)
    return groups
  }

  function compare(left, right, opts = {}) {
    const originals = index(left,valid)
    const copies = index(right,valid)
    const names = index(right,keyName)
    const paths = new Map(right.map(x => [x.path,x]))
    const blind = !!opts.incompleteRight || right.some(x => x.error)
    const sourceBlind = !!opts.incompleteLeft || left.some(x => x.error)
    const rows = left.map(file => {
      const key = valid(file)
      const targets = copies.get(key) || []
      const samePath = paths.get(file.path)
      const same = key && samePath && valid(samePath) === key
      const conflicts = targets.length ? [] : (names.get(keyName(file)) || [])
      const other = targets.length ? (same ? samePath : targets[0]) :
        samePath || conflicts.find(x=>valid(x)) || conflicts[0] || null
      const status = !key ? 'unknown' : same ? 'exact' : targets.length ? 'moved' :
        conflicts.some(x => valid(x)) ? 'conflict' : blind || conflicts.length ? 'unknown' : 'missing'
      return {status, file, other, targets, conflicts, peers: originals.get(key)||[],
        shadow: !same && targets.length && samePath ? samePath : null,
        warn: file.warning || other?.warning || null}
    })
    const extras = []
    for (const file of right) {
      if (originals.has(valid(file))) continue
      extras.push({file, status: !valid(file) || sourceBlind ? 'unverified' : 'extra', other: null,
        targets: [], peers: [], conflicts: [], warn: file.warning || null, reverse: true})
    }
    const groups = pair(rows)
    const counts = {exact:0, moved:0, missing:0, conflict:0, unknown:0, extra:0, unverified:0}
    const all = rows.concat(extras)
    all.forEach((row,i) => { row.id = i; counts[row.status]++ })
    const duplicates = [...originals.values()].filter(g => g.length > 1)
    return {rows, extras, all, groups, counts, duplicates,
      attention: rows.filter(unsettled).length,
      matched: counts.exact + counts.moved,
      unique: originals.size, uniqueMatched: [...originals.keys()].filter(k=>copies.has(k)).length,
      issues: groups.filter(g=>g.issue), blind, sourceBlind}
  }

  function cell(v) {
    let s = String(v ?? '')
    // Excel can interpret names starting with these characters as formulas.
    if (/^[\s\u0000-\u001f\ufeff]*[=+@\-＝＋－＠]/u.test(s) || /^[\t\n\r]/.test(s)) s = "'" + s
    return '"' + s.replaceAll('"','""') + '"'
  }
  function csv(rows,inventory) {
    const data = [['status','source','backup','bytes_source','bytes_backup','matches','source_copies',
      'file_check','source_fingerprint','backup_fingerprint','original_path_also_occupied','pair_evidence','pair_check','read_error']]
    const recorded=new Set()
    for (const r of rows) {
      const a = r.reverse ? null : r.file
      const b = r.reverse ? r.file : r.other
      if (matched(r)) recorded.add(b)
      data.push([r.status,a?.path,b?.path,a?.size,b?.size,r.targets.length,r.peers.length,r.warn,a?.key,b?.key,
        r.shadow?.path, r.pair ? (r.pair.confirmed ? 'metadata' : 'filename_hint') : '',
        r.pair?.issue, a?.error || b?.error])
    }
    if (inventory) {
      const targetSet=new Set(rows.filter(r=>r.reverse).map(r=>r.file))
      for (const f of inventory[1].entries) {
        if (!recorded.has(f) && !targetSet.has(f)) data.push(['additional_copy','',f.path,'',f.size,'','',f.warning,'',f.key,'','','',f.error])
      }
      inventory.forEach((x,i)=>x.errors.forEach(f=>data.push(['unreadable_folder',i?'':f.path,i?f.path:'','','','','','','','','','','',f.error])))
    }
    return '\uFEFF' + data.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'
  }
  globalThis.FPCore = {compare,csv,matched,unsettled,ext,base,kind,isMedia,photos,videos}
})()
