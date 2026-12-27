(() => {
'use strict'
const $=id=>document.getElementById(id)
const scriptText=document.currentScript.textContent
const staticShell=/* SHELL */null
const cssText=document.querySelector('style').textContent
let archived=false
const {icon,mark,frames,drive}=FPArt
const {base,kind,matched,unsettled}=FPCore
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const num=x=>x.toLocaleString('en-US')
const size=x=>{if(x==null)return '—';let i=0;while(x>=1024&&i<4){i++;x/=1024}return +x.toFixed(i?1:0)+' '+['B','KiB','MiB','GiB','TiB'][i]}
let zh=(navigator.language||'zh').toLowerCase().startsWith('zh')
const locale=new URLSearchParams(location.search).get('lang')
if(locale==='zh'||locale==='en')zh=locale==='zh'
const t=(cn,en)=>zh?cn:en
let sides=[null,null], result=null, sample=false, task=null, view='home',filter='attention',query='',page=0,alertText='',toastTimer,activeRow
const urls={list:new Set(),dialog:new Set()}
const batch=40
const folders=i=>i?t('备份文件夹','Backup folder'):t('原始文件夹','Original folder')
const lpath=p=>'<bdi dir="auto">'+esc(p)+'</bdi>'
const attr=(k,v='')=>' data-action="'+k+'" data-v="'+esc(v)+'"'
const btn=(name,k,v='',cls='',ic='',id='')=>'<button type="button" '+(id?'id="'+id+'" ':'')+'class="'+cls+'"'+attr(k,v)+'>'+(ic?icon(ic,17):'')+name+'</button>'
const statusLab=key=>({
 exact:t('原位一致','Same path'),moved:t('改名或移动','Renamed / moved'),
 conflict:t('同名不同内容','Name conflict'),missing:t('未找到原件','No match'),
 unknown:t('无法确认','Unverified'),extra:t('仅备份中有','Backup only'),
 unverified:t('备份待核实','Unverified backup')
})[key]
const errorLab=key=>({
 EMPTY:t('空文件','Empty file'),TRUNCATED:t('文件可能不完整','Possible truncation'),BAD_HEADER:t('格式或文件头异常','Unexpected file format'),
 permission:t('没有读取权限','Permission denied'),gone:t('文件已移走','File disappeared'),unreadable:t('无法读取','Read failed'),
 depth:t('目录层级太深','Too many folder levels'),changed:t('扫描期间有改动','Changed during scan')
})[key]||''
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').classList.add('on');toastTimer=setTimeout(()=>$('toast').classList.remove('on'),4300)}
function release(group){
 for(const u of urls[group]) URL.revokeObjectURL(u)
 urls[group].clear()
}
function close(){ $('panel').close();$('panel').replaceChildren();release('dialog') }
function modal(title,body,wide=false){
 close()
 const p=$('panel')
 p.className=wide?'wide':''
 p.innerHTML='<div class="modhead"><h2 id="panelTitle">'+esc(title)+'</h2><button class="icon" aria-label="'+t('关闭','Close')+'" data-action="close">'+icon('cross',21)+'</button></div><div class="inside">'+body+'</div>'
 p.showModal();p.scrollTop=0
}
function chrome(){
 document.title=t('原片核对 · StillTally','StillTally · Photo backup checker')
 document.documentElement.lang=zh?'zh-CN':'en'
 $('head').innerHTML='<div class="brand">'+mark+'<strong>StillTally</strong>'+(zh?'<span>原片核对</span>':'')+'</div><div class="actions"><span class="secure">'+icon('shield',16)+t('本机只读','Local & read-only')+'</span>'+btn(t('使用说明','How it works'),'help','','plain','help')+btn(t('EN','中文'),'lang','','lang','globe')+'</div>'
 $('foot').innerHTML='<span>StillTally <b>1.0.0</b></span><span>'+t('不上传 · 不修改 · 不删除','No uploads, edits or deletions')+'</span>'+btn(t('核对范围与限制','Scope & limitations'),'help','','plain')
 if(location.protocol==='https:' && !archived){
   const repo='https://github.com/liuzhiqiang2024-maker/StillTally'
   $('foot').innerHTML='<span>StillTally 1.0.0</span><a href="'+repo+'/releases/latest/download/StillTally.html" rel="noreferrer">'+t('下载离线版','Download offline')+'</a><a href="'+repo+'" rel="noreferrer" target="_blank">GitHub</a><a href="'+repo+'/issues/new/choose" rel="noreferrer" target="_blank">'+t('反馈问题','Feedback')+'</a>'+btn(t('核对范围','Scope'),'help','','plain')
 }
}
function help(){
 const paragraph=(a,b)=>'<h3>'+a+'</h3><p>'+b+'</p>'
 modal(t('怎样使用原片核对','Using StillTally'),
 paragraph(t('选两份独立的目录','Choose independent folders'),t('左边选要保住的原始文件夹，右边选已复制到硬盘或 NAS 的备份目录。不要选同一位置或互相包含的目录。请先把云端原件下载到本地，并在核对期间暂停同步与编辑。','Choose the originals on the left and a separate backup on the right. Do not compare a folder with itself or a nested copy. Download cloud originals first, and pause syncing and edits.'))+
 paragraph(t('你的文件始终在本地','Your files stay local'),t('系统只申请读取权限。个别浏览器可能把选择目录称为“上传”，这里不发送文件，也不连接服务器。报告中的文件名、路径与内容指纹属于个人信息，请谨慎分享。关闭页面即清除本次页面内的记录。','Only read access is requested. Some browsers call this “upload”. No files leave your device. Reports can include private paths and fingerprints. Closing the page discards the in-memory session.'))+
 paragraph(t('核对的是内容，不是文件名','Content comes first'),t('所有可读的支持文件都完整读取。8 MiB 以内使用 SHA-256，更大的文件按固定 8 MiB 分块，再对顺序排列的块摘要做 SHA-256。核对长度与指纹。转码、压缩、改动拍摄信息都可能导致内容不同。若原目录有多份相同文件，备份中一份就能匹配多份原件。','All supported, readable files are read in full. Up to 8 MiB we use SHA-256; larger files use SHA-256 of the ordered SHA-256 digests of fixed 8 MiB blocks. We match size and fingerprint. Transcoding, compression or changed metadata can alter a match. Multiple identical originals may match one backup file.'))+
 paragraph(t('实况照片','Live Photos'),t('尝试从 JPEG、HEIC 等照片与 MOV、MP4 视频中读取 Apple 配对标识。缺少标识时只提示同目录、同名的静态图和 MOV 组合。未识别不代表没有实况照片。','We look for Apple pairing IDs in JPEG/HEIC stills and MOV/MP4 clips. Same-folder, same-stem still/MOV files without IDs are hints only. Not every pair is detectable.'))+
 paragraph(t('不等于可以删除原件','A match is not permission to delete'),t('核对范围仅限浏览器列出的媒体文件。未扫描云端账户、压缩包内容、相册关系、编辑记录及附属 JSON / XMP。仅做部分格式的基础检查，不验证完整播放、介质独立性或备份可恢复性。请保留另一份独立副本，并抽样打开备份。','The result covers only media files exposed by your browser. Cloud accounts, ZIP contents, album structure, edits and JSON / XMP sidecars are out of scope. Basic checks on selected formats do not prove playability, drive independence or recoverability. Keep a separate copy and open a sample of your backups.'))+
 '<details><summary>'+t('支持的扩展名','Supported file extensions')+'</summary><p>'+[...FPCore.photos,...FPCore.videos].join(' · ')+'</p></details>')
}
function card(i) {
 const s=sides[i]
 return '<div class="drop '+(s?'chosen':'')+'" data-drop="'+i+'"><div class="cap"><span class="step">0'+(i+1)+'</span>'+folders(i)+(s?'<button class="icon" aria-label="'+t('移除选择','Clear selection')+'"'+attr('clear',i)+'>'+icon('cross')+'</button>':'')+'</div>'+
 (i?drive:frames)+'<h2>'+(s?lpath(s.name):i?t('副本存在哪里？','Where is the backup?'):t('要核对哪些原件？','Where are the originals?'))+'</h2><p>'+(s?t('文件夹已选中，开始后将扫描子目录','Folder ready, including subfolders'):i?t('移动硬盘、NAS 或另一份本地目录','Drive, NAS or a separate local copy'):t('电脑上的照片、视频或导出的相册','Photos, videos or exported albums'))+'</p>'+
 btn(s?t('重新选择','Change folder'):t('选择文件夹','Choose folder'),'pick',i,'select',s?'again':'folder')+'</div>'
}
function home() {
 release('list');view='home';result=null;sample=false
 const ready=sides.every(Boolean)
 const manual=ready && !sides.every(s=>s.handle)
 const warn=manual && sides[0].name===sides[1].name
 $('main').innerHTML='<div class="welcome"><div class="eyebrow"><span></span>'+t('照片与视频备份检查','PHOTO & VIDEO BACKUP CHECK')+'</div><h1>'+t('照片都备份好了吗？','Did every photo make it?')+'</h1><p>'+t('对照两个文件夹，找出遗漏和同名冲突。文件改了名字，也能认出。','Compare two folders to find missing photos and conflicts, even after renaming.')+'</p></div>'+
 '<div class="setup"><div class="pairgrid">'+card(0)+card(1)+'<button '+attr('swap')+' class="switch" aria-label="'+t('交换目录','Swap folders')+'" title="'+t('交换目录','Swap folders')+'">'+icon('switch',19)+'</button></div>'+
 (alertText?'<div role="alert" class="callout">'+icon('alert')+esc(alertText)+'</div>':'')+
 (manual?'<div class="notice">'+icon('info')+t('浏览器未提供完整路径。请确认两份目录相互独立，且没有包含关系。','The browser hid full paths. Choose separate, non-nested folders.')+'</div>':'')+
 (warn?'<label class="confirm"><input id="confirm" type="checkbox">'+t('两个文件夹同名，我确认其位置不同','These folders have the same name but different locations')+'</label>':'')+
 '<div class="launch"><span>'+icon('lock',16)+t('无需联网，原文件保持不变','Works offline. Originals stay untouched.')+'</span><button id="start" class="primary" data-action="start" '+(!ready||warn?'disabled':'')+'>'+t('开始核对','Compare folders')+icon('arrow',20)+'</button></div></div>'+
 '<div class="try">'+btn(t('试试示例相册','Try a sample album'),'demo','','plain link','play')+'<span>·</span><small>'+t('也可以把文件夹拖到对应区域','Or drop a folder into each panel')+'</small></div>'+
 (!window.crypto?.subtle?'<p class="callout">'+t('此浏览器无法计算内容指纹，请用近期桌面版 Edge 或 Chrome 打开离线文件。','Web Crypto unavailable. Open this file with a recent desktop Edge or Chrome.')+'</p>':'')
}
async function select(i){
 const fallback=()=>{$('input'+i).value='';$('input'+i).click()}
 if(!window.showDirectoryPicker){fallback();return}
 try{
   const handle=await window.showDirectoryPicker({mode:'read',id:'stilltally'+i})
   sides[i]={name:handle.name,handle};alertText='';home()
 }catch(e){
   if(e.name==='AbortError')return
   fallback()
 }
}
function cancel() {
 if(task){task.abort();task=null}
 if(sample)sides=[null,null]
 alertText=t('核对已停止，没有修改任何文件。','Stopped. Your files were not changed.');home()
}
function progress(){
 $('main').innerHTML='<div class="working"><div class="scanart">'+frames+drive+'</div><div class="progress" role="status"><h1 id="phase"></h1><p id="counter"></p><div class="track"><div id="bar"></div></div><span id="current"></span></div>'+btn(t('停止核对','Stop check'),'cancel','','','cross')+'<small>'+t('请保持页面打开，暂时不要移动文件。','Keep the page open and avoid moving files.')+'</small></div>'
}
function tick(s) {
 const recheck=s.stage==='check'
 $('phase').textContent=recheck?t('复查文件状态','Rechecking files'):t('正在核对内容','Comparing contents')
 $('counter').textContent=num(recheck?s.checked:s.done)+' / '+num(s.total)+t(' 个文件　·　已读 ',' files  ·  Read ')+size(s.bytes)
 $('bar').style.width=(recheck?97+3*s.checked/s.total:97*s.done/s.total)+'%'
 $('current').textContent=s.path
}
async function start(demo=false){
 if(task)return
 const op=new AbortController(),signal=op.signal
 task=op;sample=demo;view='working';alertText='';release('list')
 progress();$('phase').textContent=t('正在读取目录','Reading folders')
 const started=performance.now()
 try{
  if(demo) {const a=await FPArt.demo(zh);if(signal.aborted)return;sides=a}
  const relation=await FPScan.separation(...sides)
  if(signal.aborted)return
  if(relation==='overlap')throw Error('overlap')
  if(!demo&&relation==='unchecked'&&sides.every(s=>s.handle)&&!confirm(t('无法确认目录是否重叠。两边确实是独立的文件夹吗？','Cannot check for nested folders. Are these separate folders?'))) {cancel();return}
  const inventories=[]
  for(let i=0;i<2;i++){
    const info=await FPScan.enumerate(sides[i],signal,n=>{if(!signal.aborted)$('counter').textContent=folders(i)+' · '+num(n)})
    inventories.push(info)
    if(!info.entries.length && (i===0 || info.errors.length))throw Error(i?'emptyR':'emptyL')
  }
  const r=await FPScan.run(inventories,signal,s=>{if(!signal.aborted)tick(s)})
  if(signal.aborted)return
  result={...r,inventories,seconds:Math.max(.1,(performance.now()-started)/1000),relation,date:new Date().toISOString()}
  filter=r.attention?'attention':r.issues.length?'pairs':'all';query='';page=0
  task=null;view='results';results()
  window.scrollTo(0,0)
 }catch(e){
  if(signal.aborted)return
  task=null
  if(sample)sides=[null,null]
  alertText=({
    overlap:t('两边是同一文件夹或互相包含。请选择两份独立目录。','Choose separate folders, not the same folder or nested folders.'),
    emptyL:t('原始文件夹没有可访问的照片或视频。请检查权限，或先解压相册。','No accessible photos or videos in originals. Check permissions and extract archives first.'),
    emptyR:t('无法读取备份目录，请检查磁盘连接和权限。','Backup folder inaccessible. Check drive and permissions.'),
    crypto:t('无法使用浏览器内容指纹功能，请改用近期版 Edge 或 Chrome。','Web Crypto unavailable. Use a recent Edge or Chrome.')
  })[e.message]||t('核对未完成。请确认磁盘在线、文件已下载，并重新选择两个文件夹。','Check incomplete. Confirm drives are connected, download originals and select both folders again.')
  home()
 }
}

function badge(r){
 const cls=matched(r)?'good':r.reverse?'muted':r.status==='missing'?'red':'amber'
 return '<span class="badge '+cls+'">'+icon(matched(r)?'check':r.reverse?'disk':r.status==='missing'?'minus':'alert',14)+statusLab(r.status)+'</span>'
}
function summaryText() {
 const {counts:c,matched:n,rows,unique,uniqueMatched,extras,issues,blind,sourceBlind}=result
 return (sample?t('示例 · ','Sample · '):'')+'StillTally 1.0.0\n'+
 t('已找到相同内容 ','Matched ')+n+' / '+rows.length+' · '+t('按不同内容计 ','Unique ')+uniqueMatched+' / '+unique+'\n'+
 [t('改名或移动 ','Moved ')+c.moved,t('未找到 ','Missing ')+c.missing,t('同名冲突 ','Name conflicts ')+c.conflict,t('无法确认 ','Unverified ')+c.unknown,t('备份侧另列 ','Other backup files ')+extras.length,t('待核实组合 ','Pair alerts ')+issues.length].join(' · ')+'\n'+
 (blind||sourceBlind?t('部分位置未能读取。','Some entries could not be read. '):'')+t('仅核对浏览器列出的媒体内容，不代表可删除原件。','Browser-visible media only. Do not delete originals based on this check.')
}
function results(){
 const r=result,c=r.counts,n=r.rows.length
 const countPill=(key,lab,value,color)=>'<button class="meter '+color+'"'+attr('filter',key)+'><span>'+lab+icon('more',15)+'</span><strong>'+num(value)+'</strong></button>'
 const trouble=r.blind||r.sourceBlind
 const shadow=r.rows.filter(x=>x.shadow).length
 const status=trouble?t('部分文件无法核实','Some items could not be checked'):
    r.attention?t(num(r.attention)+' 个原文件需要确认',num(r.attention)+' original'+(r.attention!==1?'s':'')+' to review'):
    r.issues.length?t('有照片组合待确认','Photo pairs to check'):t('所有原件均找到相同内容','All originals have a match')
 const details=t('原始目录','Originals')+' <b>'+lpath(sides[0].name)+'</b> <em>'+num(n)+'</em>'+icon('arrow',17)+t('备份目录','Backup')+' <b>'+lpath(sides[1].name)+'</b> <em>'+num(r.inventories[1].entries.length)+'</em>'
 const warnings=(trouble?'<button class="callout" data-action="scope">'+icon('alert')+t('有目录或文件未能读取，未匹配项可能不完整。查看详情','Some paths could not be read. Unmatched results may be incomplete. Details')+icon('more')+'</button>':'')+
 (r.relation==='unchecked'&&!sample?'<div class="notice">'+icon('info',15)+t('浏览器仅提供了所选文件列表，请确认两份目录相互独立。','File list only. Confirm the folders are independent.')+'</div>':'')
 const notices=[
  [r.duplicates.length,'dupes',t('组原件内容重复','duplicate groups')],
  [shadow,'shadow',t('个原路径另有文件','occupied original paths')],
  [r.issues.length,'pairs',t('组照片配对待确认','pairs to review')],
  [r.all.filter(x=>x.warn).length,'warnings',t('项格式提醒','format warnings')]
 ].filter(a=>a[0]).map(([n,key,label])=>btn(num(n)+' '+label+' '+icon('more',13),'filter',key,'mini')).join('')
 const frac=((r.matched/n)*100)
 const metric='<div class="overview"><div class="coverage"><div class="score"><span>'+t('找到相同内容','Matching originals')+'</span><b>'+num(r.matched)+' <small>/ '+num(n)+'</small></b></div><div class="scale"><i style="width:'+frac+'%"></i></div><p>'+t('按不同内容计，已找到 ','Unique contents found  ')+num(r.uniqueMatched)+' / '+num(r.unique)+'</p></div><div class="metrics">'+
 countPill('missing',t('未找到','Missing'),c.missing,'red')+countPill('conflict',t('同名冲突','Conflicts'),c.conflict,'amber')+countPill('unknown',t('无法确认','Unverified'),c.unknown,'muted')+countPill('moved',t('改名或移动','Moved'),c.moved,'good')+'</div></div>'
 const again=!archived&&(sample||sides.every(s=>s.handle))?btn(t('再次核对','Recheck'),'start','','white','again'):''
 const snapshot=archived?'':btn(t('保存结果页','Save report'),'snapshot','','white','disk')
 $('main').innerHTML='<section id="results"><div class="topline">'+btn(t('重新选择','New check'),'reset','','plain','back')+'<div class="actions">'+again+btn(t('复制摘要','Copy summary'),'summary','','white','copy')+snapshot+btn(t('导出全部 CSV','Export CSV'),'csv','all','primary','export','exportAll')+'</div></div>'+
 (archived?'<div class="notice">'+icon('disk')+t('已保存的核对记录 · 不含原图或视频','Saved check · no media embedded')+'　'+new Date(r.date).toLocaleString(zh?'zh-CN':'en')+'</div>':'')+
 '<div class="headline"><h1>'+status+'</h1>'+(sample?'<span class="demo">'+t('示例相册','Sample data')+'</span>':'')+'</div><div class="sources">'+details+btn(t('核对范围','Scope'),'scope','','plain','info')+'</div>'+
 metric+warnings+(notices?'<div class="notices">'+notices+'</div>':'')+
 '<div class="listing"><div class="tools"><div id="tabs"></div><label class="search">'+icon('search',17)+'<input id="query" type="search" placeholder="'+t('搜索文件名或路径','Name or path')+'" aria-label="'+t('搜索','Search')+'" value="'+esc(query)+'"></label></div><div id="sub"></div><div id="rows"></div><div id="pager"></div></div>'+
 '<div class="notice">'+icon('shield',16)+t('匹配仅表示找到相同内容，不代表备份可恢复。请保留原件，并抽样打开备份。','Matching contents do not prove recoverability. Keep originals and open a sample of backups.')+'</div></section>'
 updateList()
}
function filterSet(){
 const r=result
 return {
   attention:[t('待确认','Review'),r.rows.filter(unsettled)],
   all:[t('全部原件','All originals'),r.rows],
   found:[t('已匹配','Matched'),r.rows.filter(matched)],
   extra:[t('备份侧另列','Other backups'),r.extras],
   pairs:[t('照片配对','Pairs'),r.rows.filter(x=>x.pair)],
   dupes:[t('原件重复','Duplicates'),r.rows.filter(x=>x.peers.length>1)],
   shadow:[t('原路径被占用','Occupied paths'),r.rows.filter(x=>x.shadow)],
   warnings:[t('格式提醒','Warnings'),r.all.filter(x=>x.warn)],
   ...Object.fromEntries(['unknown','moved','missing','conflict'].map(k=>[k,[statusLab(k),r.rows.filter(x=>x.status===k)]]))
 }
}
function filtered(){
 const sets=result.sets ||= filterSet()
 const [name,list]=sets[filter]
 const q=query.trim().normalize('NFC').toLowerCase()
 return [name,!q?list:list.filter(r=>[r.file.path,r.other?.path].some(s=>s?.normalize('NFC').toLowerCase().includes(q)))]
}
function thumb(f){
 if(!f)return ''
 return '<span class="thumb '+kind(f.path)+'">'+icon(kind(f.path),19)+'</span>'
}
async function preview(container,x,large=false) {
 if(archived||!container||!x||x.error||x.warning||!x.size)return
 const isVid=kind(x.path)==='video'
 if(isVid?!large:!/\.(png|jpe?g|webp|avif|gif|heic|heif|bmp|jfif)$/i.test(x.path))return
 if(!isVid&&x.size>(large?50:16)*1024*1024)return
 try{
   const file=x.file||await x.handle.getFile()
   if(!container.isConnected||file.lastModified!==x.modified||file.size!==x.size)return
   const media=document.createElement(isVid?'video':'img')
   if(isVid){media.controls=true;media.preload='metadata';media.playsInline=true}
   else {media.alt='';media.loading='lazy';media.decoding='async'}
   const u=URL.createObjectURL(file)
   urls[large?'dialog':'list'].add(u)
   media.addEventListener('error',()=>media.remove(),{once:true})
   media.src=u;container.append(media)
 }catch {}
}
function updateList(){
 release('list')
 const [name,list]=filtered(),sets=result.sets
 const tabs=['attention','all','found','extra','pairs']
 if(!tabs.includes(filter))tabs.push(filter)
 $('tabs').innerHTML=tabs.map(k=>btn(sets[k][0]+' <span>'+num(sets[k][1].length)+'</span>','filter',k,k===filter?'selected':'')).join('')
 const hint=({
   pairs:t('按 Apple 标识检查实况照片。同名推测需人工确认。','Apple IDs identify pairs. Filename hints need review.'),
   extra:t('在已读原件中未匹配的备份文件。包含同名冲突的另一方，请勿据此删除。','Unmatched backup files include the other side of name conflicts. Do not delete them.'),
   dupes:t('多条原件记录可以指向同一份备份。请在详情中核对副本数量。','Multiple originals may share a single backup. Check copy counts in details.'),
   shadow:t('在别处找到相同内容，但原路径上还有另一个文件。','A match exists elsewhere, with another file in the original location.'),
   warnings:t('只做基础格式检查，不能代替逐个打开文件。','Basic checks only. Open the files to confirm.')
 })[filter]
 $('sub').innerHTML=(hint?'<p>'+hint+'</p>':'')
 const pages=Math.max(1,Math.ceil(list.length/batch))
 page=Math.min(page,pages-1)
 const items=list.slice(page*batch,(page+1)*batch)
 $('rows').innerHTML=items.length?'<div class="grid labels"><span>'+t('文件与路径','File & path')+'</span><span>'+t('核对结果','Status')+'</span><span>'+t('备份情况','Backup details')+'</span><span>'+t('大小','Size')+'</span><span></span></div>'+items.map(rowHTML).join(''):
 '<div class="nothing">'+icon('check',24)+esc(query?t('没有搜到对应文件','No search results'):t('此分类没有记录','No files in this category'))+'</div>'
 $('pager').innerHTML='<span>'+esc(name)+' · '+num(list.length)+t(' 项',' files')+'</span>'+(pages>1?'<div class="actions">'+(page?btn('‹','prev','','white'):'')+'<span>'+(page+1)+' / '+pages+'</span>'+(page+1<pages?btn('›','next','','white'):'')+'</div>':'')+(list.length?btn(t('导出当前筛选','Export selection'),'csv','filter','plain','export'):'')
 for(const x of items)preview($('f'+x.id)?.querySelector('.thumb'),x.file)
}
function rowHTML(r){
 const x=r.file, name=base(x.path), dir=x.path.slice(0,-name.length)||'/'
 const note=r.warn?errorLab(r.warn):r.pair?.issue?t('配对待确认','Check pair'):r.shadow?t('原路径有其他内容','Original path occupied'):r.peers.length>1?t('原件有副本','Duplicates'):null
 const info=r.status==='missing'?t('备份中没有相同内容','No matching contents'):
   r.status==='unknown'?errorLab(x.error)||t('请检查未读文件','Check unread files'):
   r.reverse?errorLab(x.error)||t('未匹配到原件','No original matched'):
   r.status==='conflict'?t('备份中有同名文件','Same name in backup'):
   r.status==='exact'?t('相对路径与内容一致','Same path and content'):r.other?.path
 return '<button type="button" id="f'+r.id+'" class="grid record" data-file="'+r.id+'"'+attr('file',r.id)+'><span class="filename">'+thumb(x)+'<span><strong>'+lpath(name)+'</strong><small>'+lpath(dir)+'</small></span></span><span class="resulttag">'+badge(r)+(note?'<small>'+esc(note)+'</small>':'')+'</span><span class="dest">'+lpath(info)+(r.status==='conflict'?'<small>'+size(r.other?.size)+'</small>':'')+'</span><span class="bytes">'+size(x.size)+'</span>'+icon('more',16)+'</button>'
}

function fileTile(file,i) {
 const role=i?folders(1):folders(0)
 return '<section class="tile"><h3>'+role+'</h3>'+(file?
   (archived?'':'<div class="large" id="large'+i+'">'+icon(kind(file.path),34)+'<small>'+t('无内置预览','Preview unavailable')+'</small></div>')+'<b class="path">'+lpath(file.path)+'</b><p>'+size(file.size)+' · '+(file.modified?new Date(file.modified).toLocaleString(zh?'zh-CN':'en'):'—')+'</p>'+
   (file.warning||file.error?'<p class="caution">'+errorLab(file.error||file.warning)+'</p>':'')+btn(t('复制相对路径','Copy relative path'),'path',i,'plain','copy'):
   '<div class="large empty">'+icon('search',26)+'<small>'+t('无对应文件','No corresponding file')+'</small></div>')+'</section>'
}
function paths(title,files) {
 if(!files.length)return ''
 return '<details><summary>'+title+' · '+num(files.length)+'</summary>'+files.slice(0,100).map(f=>'<p class="path">'+lpath(f.path)+' <small>'+size(f.size)+'</small></p>').join('')+(files.length>100?'<p>'+t('仅显示前 100 项。','Showing the first 100 paths.')+'</p>':'')+'</details>'
}
function detail(i){
 const r=result.all[i]
 const a=r.reverse?null:r.file,b=r.reverse?r.file:r.other
 const notes={
   exact:t('相对路径、字节数和内容指纹相同。','Same relative path, byte count and fingerprint.'),
   moved:t('备份里找到了内容相同的文件，文件名或位置已改变。','The same contents were found under a different path or name.'),
   conflict:t('找到同名文件，内容不同。请分别打开两份文件，补拷前换个名字，避免覆盖。','Same filename, different contents. Check both files and use a new name if you copy again.'),
   missing:t('未在已读备份中找到相同内容。转码或修改元数据也可能造成差异。请用原件确认，必要时重新复制。','No equivalent found among readable backups. Transcoding or metadata changes can cause differences. Review the original before copying again.'),
   unknown:t('可用证据不足。请检查访问权限、同步状态、空文件或读取失败的目录后重新核对。','Insufficient evidence. Check permissions, sync status, empty files and unreadable folders, then check again.'),
   extra:t('备份中的这份内容没有匹配到原文件。它可能是其他版本或唯一副本，请保留。','This content was not found among originals. It might be a different version or your only copy. Keep it.'),
   unverified:t('没有足够信息判断它是否只存在于备份中。','Not enough information to decide if this is present only in the backup.')
 }
 let more=''
 if(r.warn)more+='<div class="callout">'+icon('alert')+t('文件格式需要复查。即使两边相同，也可能都无法打开。','Check the format. Even identical files may both be unreadable.')+'</div>'
 if(r.shadow)more+='<div class="callout">'+icon('alert')+'<span>'+t('注意，备份盘上的原路径另有文件，请不要覆盖。','The original path contains another file. Do not overwrite it.')+'<b class="path">'+lpath(r.shadow.path)+' · '+size(r.shadow.size)+'</b></span></div>'
 if(r.pair){
   const p=r.pair
   more+='<div class="pairinfo">'+icon('live')+'<div><b>'+(p.confirmed?t('Apple 配对标识','Apple pairing ID'):t('仅同名推测，未确认实况','Filename hint, not a confirmed Live Photo'))+'</b><p>'+
   (p.issue==='sourceGap'?t('原始目录里只识别到一部分，另一部分可能未导出或标识不可读。','Only one component was identified among originals. Its counterpart or ID may be missing.'):p.issue?t('备份中有一部分未匹配或需要复查。','One component is missing or needs review.'):t('两个部分均找到相同内容。','Both components have a content match.'))+'</p>'+
   p.rows.slice(0,25).map(x=>'<div class="path">'+lpath(x.file.path)+' · '+statusLab(x.status)+'</div>').join('')+'</div></div>'
 }
 if(r.peers.length>1)more+='<p>'+t('相同内容的原件有 ','Identical originals: ')+num(r.peers.length)+t(' 份，备份里找到 ',' · matching backup files: ')+num(r.targets.length)+t(' 份。','.')+'</p>'
 if(r.conflicts.length>1)more+=paths(t('同名候选','Same-name candidates'),r.conflicts)
 if(r.targets.length>1)more+=paths(t('全部匹配路径','All matching backup paths'),r.targets)
 if(r.peers.length>1)more+=paths(t('相同内容的原件','Identical source files'),r.peers)
 const evidence='<details><summary>'+t('字节数与核对指纹','Byte counts & fingerprints')+'</summary>'+[a,b].map((f,j)=>f?'<p>'+folders(j)+' · '+(f.size??'—')+' B</p><code>'+esc(f.key||'—')+'</code>':'').join('')+
 '<p>'+t('sha256-chunks-8m 是按 8 MiB 分块后的组合摘要，与常规整文件 SHA-256 不同。','sha256-chunks-8m denotes a digest of ordered 8 MiB block hashes, not a conventional whole-file hash.')+'</p></details>'
 activeRow=[a,b]
 modal(base(r.file.path),'<div class="explain">'+badge(r)+'<span>'+notes[r.status]+'</span></div><div class="tiles">'+fileTile(a,0)+fileTile(b,1)+'</div>'+more+evidence,true)
 preview($('large0'),a,true);preview($('large1'),b,true)
}
function scope(){
 const r=result
 const info=r.inventories.map((v,i)=>{
  const errors=v.errors.concat(v.entries.filter(x=>x.error))
  return '<h3>'+folders(i)+' · '+lpath(sides[i].name)+'</h3><p>'+num(v.entries.length)+t(' 个媒体文件 · 跳过 ',' media · skipped ')+num(v.skipped)+t(' 个其他文件 · 未能读取 ',' other files · unreadable ')+num(errors.length)+'</p>'+
     errors.slice(0,100).map(e=>'<p class="path">'+lpath(e.path)+' · '+errorLab(e.error)+'</p>').join('')+
     (errors.length>100?'<p>'+t('仅展示前 100 项','First 100 shown')+'</p>':'')
 }).join('')
 modal(t('本次核对范围','Check scope'),info+
 '<h3>'+t('内容读取','Content scan')+'</h3><p>'+size(r.stats.bytes)+' · '+r.seconds.toFixed(1)+' s · '+num(r.duplicates.length)+t(' 组原件重复',' duplicate groups')+'</p><p>'+t('仅核对实际列出的媒体。未包含压缩包内文件、编辑记录、附属 JSON / XMP 或云端未下载的媒体。','Only listed media were checked. ZIP contents, edits, sidecars and unavailable cloud items are outside the scope.')+'</p>'+
 '<p>'+t('实况配对标识组数 ','Apple ID groups ')+num(r.groups.filter(g=>g.confirmed).length)+t(' · 仅同名推测 ',' · filename hints ')+num(r.groups.filter(g=>!g.confirmed).length)+'</p>'+
 btn(t('查看使用说明','Read guide'),'help','','plain link','help'))
}
function save(blob,ext) {
 const u=URL.createObjectURL(blob)
 const a=document.createElement('a')
 a.href=u;a.download='StillTally-'+(sample?'sample-':'')+new Date().toISOString().slice(0,10)+ext
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)
 toast(t('清单包含私人路径，请妥善保管。','The report includes private paths. Keep it private.'))
}
function snapshot() {
 const {inventories,seconds,date,relation,stats}=result
 const minimal=inventories.map(({errors,skipped,entries})=>({errors,skipped,entries:
    entries.map(({path,key,size,modified,warning,error,live})=>({path,key,size,modified,warning,error,live}))}))
 const data=JSON.stringify({zh,sample,names:sides.map(s=>s.name),inventories:minimal,seconds,date,relation,stats}).replaceAll('<','\\u003c')
 const shell=staticShell.replace('__CSS__',()=>cssText)
   .replace('/* SCRIPTS */',()=>scriptText)
   .replace('type="application/json">null',()=> 'type="application/json">'+data)
 save(new Blob([shell],{type:'text/html;charset=utf-8'}),'.html')
}
function restore(data) {
 archived=true;zh=data.zh;sample=data.sample
 sides=data.names.map(name=>({name}))
 const a=data.inventories
 const r=FPCore.compare(a[0].entries,a[1].entries,{incompleteLeft:a[0].errors.length,incompleteRight:a[1].errors.length})
 result={...r,...data};view='results'
 filter=r.attention?'attention':r.issues.length?'pairs':'all'
 chrome();results()
}
async function copy(s,b) {
 try{await navigator.clipboard.writeText(s)}
 catch{
   const field=document.createElement('textarea');field.value=s;field.readOnly=true
   ;($('panel').open?$('panel'):document.body).append(field);field.select()
   const ok=document.execCommand('copy');field.remove()
   if(!ok){prompt(t('请手动复制','Copy manually'),s);return}
 }
 const original=b.innerHTML;b.textContent=t('已复制','Copied')
 setTimeout(()=>b.innerHTML=original,1400)
}
function reset(){
 close();sides=[null,null];result=null;activeRow=null;task=null;alertText='';archived=false
 for(let i=0;i<2;i++)$('input'+i).value=''
 home();window.scrollTo(0,0)
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]')
 if(!b||b.disabled)return
 const {action:k,v}=b.dataset
 try{
   if(k==='close')close()
   if(k==='help')help()
   if(k==='lang'){
     zh=!zh;chrome()
     if(view==='results')results()
     if(view==='home'){alertText='';home()}
     if(view==='working')progress()
   }
   if(k==='pick')await select(+v)
   if(k==='clear'){sides[+v]=null;alertText='';$('input'+v).value='';home()}
   if(k==='swap'){sides.reverse();alertText='';home()}
   if(k==='start')await start(sample)
   if(k==='demo')await start(true)
   if(k==='cancel')cancel()
   if(k==='reset')reset()
   if(k==='scope')scope()
   if(k==='filter'){filter=v;page=0;query='';$('query').value='';updateList()}
   if(k==='file')detail(+v)
   if(k==='csv')save(new Blob([v==='all'?FPCore.csv(result.all,result.inventories):FPCore.csv(filtered()[1])],{type:'text/csv;charset=utf-8'}),'.csv')
   if(k==='snapshot')snapshot()
   if(k==='summary')await copy(summaryText(),b)
   if(k==='path')await copy(activeRow[+v].path,b)
   if(k==='prev'||k==='next'){page+=k==='prev'?-1:1;updateList();$('tabs').scrollIntoView({block:'start'})}
 }catch{toast(t('操作未完成，请重试或改用桌面版 Edge / Chrome。','Action failed. Retry or use desktop Edge or Chrome.'))}
})
$('panel').addEventListener('cancel',e=>{e.preventDefault();close()})
$('panel').addEventListener('click',e=>{
 if(e.target!==$('panel'))return
 const p=e.target.getBoundingClientRect()
 if(e.clientX<p.left||e.clientX>p.right||e.clientY<p.top||e.clientY>p.bottom)close()
})
document.addEventListener('input',e=>{
 if(e.target.id==='query'){query=e.target.value;page=0;updateList()}
 if(e.target.id==='confirm')$('start').disabled=!e.target.checked
})
for(let i=0;i<2;i++)$('input'+i).addEventListener('change',e=>{
 if(view!=='home')return
 if(!e.target.files.length){sides[i]=null;alertText=t('没有读取到文件，请重选。','No files received. Try another folder.')}
 else{sides[i]=FPScan.fromList(e.target.files);alertText=''}
 home()
})
document.addEventListener('dragover',e=>{
 e.preventDefault()
 const d=e.target.closest('[data-drop]')
 if(d)d.classList.add('drag')
})
document.addEventListener('dragleave',e=>{
 const d=e.target.closest('[data-drop]')
 if(d&&!d.contains(e.relatedTarget))d.classList.remove('drag')
})
document.addEventListener('drop',async e=>{
 e.preventDefault()
 const d=e.target.closest('[data-drop]')
 if(!d||view!=='home')return
 d.classList.remove('drag')
 try{
   const data=e.dataTransfer
   if(data.items.length!==1)throw Error()
   const h=await data.items[0].getAsFileSystemHandle()
   if(h?.kind!=='directory')throw Error()
   if(view==='home'){sides[+d.dataset.drop]={name:h.name,handle:h};alertText='';home()}
 }catch{toast(t('请拖入单个文件夹，或点击“选择文件夹”。','Drop one folder or click Choose folder.'))}
})
const data=JSON.parse($('snapshot').textContent)
if(data)restore(data)
else {chrome();home();if(location.hash==='#demo')start(true)}
})()
