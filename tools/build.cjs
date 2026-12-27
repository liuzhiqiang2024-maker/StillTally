// Reproducible offline build. No package installation, network, or timestamp.
const fs=require('node:fs'), path=require('node:path')
const root=path.resolve(__dirname,'..')
const read=name=>fs.readFileSync(path.join(root,'src',name),'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').trimEnd()
const code=['core','fingerprint','live','scan','art','app'].map(k=>read(k+'.js')).join('\n;\n')
if(/<\/script/i.test(code))throw Error('Inline end tag in source')
const shell=read('page.html').replace('/* STYLES */',()=>read('style.css'))
const raw=read('page.html').replace('/* STYLES */','__CSS__')
const html=shell.replace('/* SCRIPTS */',()=>code.replace('/* SHELL */null',()=>JSON.stringify(raw).replaceAll('<','\\u003c')))+'\n'
const file=path.join(root,'index.html')
if(process.argv.includes('--check')){
 if(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n')!==html)throw Error('Run node tools/build.cjs and include index.html')
}else fs.writeFileSync(file,html)
console.log('StillTally · index.html · '+Buffer.byteLength(html)+' bytes')
