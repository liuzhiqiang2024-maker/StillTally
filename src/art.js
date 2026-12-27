/* Original illustrations and a tiny in-memory practice album. */
(() => {
  const paths = {
    shield:'M12 2 3.5 5.5V11q0 7 8.5 11 8.5-4 8.5-11V5.5L12 2Z M8.5 12l2.5 2.5 4.8-5.3',
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4.5 2.6q-1.5.9-1.5 2.4 M12 17h.01',
    globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2a17 17 0 0 0 0 20 17 17 0 0 0 0-20',
    folder:'M3 19V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v11H3ZM3 10h18',
    more:'m9 6 6 6-6 6',arrow:'M3 12h17m-6-6 6 6-6 6', back:'M21 12H4m6-6-6 6 6 6',
    cross:'M6 6l12 12M6 18 18 6', info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7v.5',
    export:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',copy:'M8 8h12v13H8z M4 16H3V3h12v1',
    ok:'M4 12l5 5 11-11', check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 6-6',
    video:'M3 5h12v14H3zM15 10l6-4v12l-6-4z', photo:'M3 3h18v18H3z M3 16l5-4 4 4 4-6 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
    again:'M20 10a8.4 8.4 0 1 0-1.2 7M20 4v6h-6',
    alert:'M12 3 2 20h20zM12 9v4m0 3v.5',
    switch:'M3 8h17l-5-5M21 16H4l5 5',play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',
    live:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
    disk:'M3 13l3-9h12l3 9v7H3zM3 13h18M7 16.5h.2m3 0h.2',
    lock:'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    minus:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M8 12h8',dots:'M5 12h.1M12 12h.1M19 12h.1'
  }
  const icon=(k,n=18)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
  const mark='<svg width="42" height="42" viewBox="0 0 44 44" aria-hidden="true"><rect x="1" y="1" width="42" height="42" rx="13" fill="#135649"/><rect x="10" y="10" width="24" height="24" rx="5" fill="#fcf8e9"/><circle cx="17" cy="17" r="3.2" fill="#efa442"/><path d="M10 29l7-7 5 5 9-12h4v20H10" fill="#7db39a"/><path d="m16 25 6 6L34 16" stroke="#135649" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  const frames='<svg class="art" viewBox="0 0 196 135" aria-hidden="true"><defs><linearGradient id="sunset" x2="0" y2="1"><stop stop-color="#f5ae71"/><stop offset="1" stop-color="#ffeaba"/></linearGradient><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#98c6cc"/><stop offset="1" stop-color="#f8eabd"/></linearGradient></defs><g transform="rotate(-12 87 65)"><rect x="29" y="20" width="110" height="87" rx="5" fill="white" stroke="#c7bca2"/><rect x="35" y="26" width="98" height="69" rx="2" fill="url(#sunset)"/><circle cx="57" cy="49" r="12" fill="#fff1c5"/><path d="M35 76 69 51l27 13 37-17v48H35" fill="#bd694c"/><path d="M35 73 68 85l65-21v31H35" fill="#693f35"/></g><g transform="rotate(8 115 76)"><rect x="59" y="25" width="111" height="91" rx="5" fill="#21382c" opacity=".12"/><rect x="58" y="22" width="111" height="91" rx="5" fill="white" stroke="#c8c8b9"/><rect x="64" y="28" width="99" height="72" rx="2" fill="url(#sea)"/><circle cx="135" cy="47" r="12" fill="#fff7d5"/><path d="m64 72 22-20 10 8 13-14 23 22 16-10 15 7v31H64" fill="#81a696"/><path d="m94 62 15-16 12 12-10-4-5 5-2-2" fill="#f5f2dc"/><path d="M64 66q19-6 45 12 13-9 54-10v32H64" fill="#3f7667"/><path d="M64 80h99v20H64" fill="#86bcb6"/><path d="M94 86h32m-20 5h23m-12 5h-13" stroke="#fff2d4" stroke-width="1.5" stroke-linecap="round"/><path d="M64 100V71q8 8 17 11l23 18M163 100H125l21-10 17-4" fill="#174f42"/></g></svg>'
  const drive='<svg class="art" viewBox="0 0 196 135" aria-hidden="true"><defs><linearGradient id="top" x2=".4" y2="1"><stop stop-color="#f5f7ee"/><stop offset="1" stop-color="#cbd9d4"/></linearGradient><linearGradient id="rim"><stop stop-color="#51716c"/><stop offset=".14" stop-color="#94aca2"/><stop offset=".82" stop-color="#92a9a0"/><stop offset="1" stop-color="#66877b"/></linearGradient></defs><ellipse cx="98" cy="106" rx="63" ry="9" fill="#11352c" opacity=".1"/><path d="M38 80 54 32q2-5 9-5h69q7 0 9 5l17 48v17q0 11-11 11H49q-11 0-11-11Z" fill="url(#rim)" stroke="#557167"/><path d="M38 78 54 31q2-6 10-6h68q7 0 10 7l16 46q1 7-9 7H47q-10 0-9-7Z" stroke="#91a69d" fill="url(#top)"/><path d="M44 81q51 2 106 0" stroke="#f8fcf7" fill="none" stroke-width="2"/><rect x="44" y="88" width="108" height="15" rx="5" fill="#203f38"/><path d="M53 95h25" stroke="#0b241f" stroke-width="4" stroke-linecap="round"/><circle cx="141" cy="95" r="2.5" fill="#b4ee9f"/><circle cx="132" cy="95" r="2.5" fill="#799284"/><path d="M86 48h25l2 14H84z" fill="#78988f"/><path d="M90 48v-4h7l3 4" fill="#78988f"/><path d="M88 51h20" stroke="#ecf3e8" stroke-width="1.5"/><circle cx="145" cy="38" r="17" fill="#17715c" stroke="#f7f9ef" stroke-width="3"/><path d="m138 38 5 5 9-10" fill="none" stroke="white" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>'

  // Each run generates real, deterministic PNGs locally, then uses the normal read pipeline.
  async function demo(zh) {
    const palette=[
      ['#c97e63','#fcd996','#985844','#523f40'],['#7cbed7','#f5deb6','#39786b','#20413f'],
      ['#a09dc5','#fbe5bd','#666893','#272e46'],['#f1a66c','#ffde99','#cd6a58','#774340']]
    const jobs=[]
    for (let i=0;i<12;i++) {
      const c=document.createElement('canvas');c.width=720;c.height=480
      const g=c.getContext('2d'),p=palette[i%4],grad=g.createLinearGradient(0,0,0,380)
      grad.addColorStop(0,p[0]);grad.addColorStop(1,p[1]);g.fillStyle=grad;g.fillRect(0,0,720,480)
      g.fillStyle='#fff3cc';g.beginPath();g.arc(160+(i*109)%400,105+i*7,55,0,Math.PI*2);g.fill()
      for(let j=0;j<2;j++){
        g.fillStyle=p[2+j];g.beginPath();g.moveTo(0,480)
        for(let x=0;x<=720;x+=12)g.lineTo(x,231+j*93+72*Math.sin(i+x/118+2*j)+9*Math.sin(x*.048+i)+6*Math.cos(x*.12+j))
        g.lineTo(720,480);g.fill()
      }
      g.fillStyle=p[1];g.fillRect(0,389,720,95)
      g.fillStyle=p[0]
      for(let j=0;j<18;j++)g.fillRect((i*13+j*313)%660,390+j*5,45+j*4,2)
      jobs.push(new Promise(r=>c.toBlob(r,'image/png')))
    }
    const pics=await Promise.all(jobs)
    if (pics.some(x=>!x)) throw Error('Sample generation failed')
    function item(index,path) {
      const f=new File([pics[index]],FPCore.base(path),{type:'image/png',lastModified:1718848800000+index*3600000})
      f.relative=path;return f
    }
    const paths=['Coast','Waves','Sunset','Hills','Forest','Valley','Sea','Peaks','River','Dawn']
    const left=paths.map((n,i)=>item(i,'Trip/'+n+'.png'))
    left.push(item(0,'Favorites/Coast.png'))
    const right=paths.slice(0,8).map((n,i)=>item(i,i>5?'Archive/Day-'+i+'.png':'Trip/'+n+'.png'))
    right.push(item(10,'Trip/River.png'),item(11,'Archive/Extra.png'))
    return [FPScan.fromList(left,zh?'旅行相册':'Travel photos'),FPScan.fromList(right,zh?'备份硬盘':'Backup drive')]
  }
  globalThis.FPArt={icon,mark,frames,drive,demo}
})()
