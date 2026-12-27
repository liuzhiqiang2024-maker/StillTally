// Optional maintainer task. Records the generated album in a fresh, offline browser.
// Run with Playwright and sharp 0.35+ installed. No user paths are provided to the app.
'use strict'
const {chromium}=require('playwright')
const sharp=require('sharp')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
async function record(){
  const width=1080,height=790,frames=[],delay=[]
  const browser=await chromium.launch({headless:true,executablePath:process.env.STILLTALLY_BROWSER||undefined,
    args:['--disable-sync','--disable-background-networking','--disable-extensions']})
  try{
    const page=await browser.newPage({viewport:{width,height},locale:'en-US',offline:true,reducedMotion:'reduce'})
    page.setDefaultTimeout(20000)
    await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?lang=en')
    const frame=async (duration,focus)=>{
      if(focus)await page.locator(focus).first().evaluate(el=>{
        el.style.boxShadow='0 0 0 3px #e99334, 0 0 0 7px #fbb04944'
        el.style.position='relative'
        el.style.zIndex='1'
      })
      await page.waitForTimeout(150)
      const raw=await sharp(await page.screenshot({animations:'disabled'})).removeAlpha().raw().toBuffer()
      assert.equal(raw.length,width*height*3)
      frames.push(raw);delay.push(duration)
      if(focus)await page.locator(focus).first().evaluate(el=>el.removeAttribute('style'))
    }
    await frame(1450)
    await frame(830,'[data-action=demo]')
    await page.click('[data-action=demo]')
    await page.waitForSelector('#results .demo')
    await page.waitForFunction(()=>document.querySelectorAll('.record img').length===2 && [...document.querySelectorAll('.record img')].every(i=>i.naturalWidth))
    await frame(2100)
    await frame(900,'.record:has(.badge.amber)')
    await page.click('.record:has(.badge.amber)')
    await page.waitForFunction(()=>[...document.querySelectorAll('dialog img')].filter(i=>i.naturalWidth).length===2)
    await frame(3300)
    await page.keyboard.press('Escape')
    await frame(1050,'[data-v=moved]')
    await page.click('[data-v=moved]')
    await page.waitForTimeout(300)
    await frame(2200)
    await page.click('[data-v=attention]')
    await frame(1450,'#exportAll')
    const out=path.resolve(__dirname,'../docs/demo.gif')
    await sharp(Buffer.concat(frames),{raw:{width,height:height*frames.length,channels:3,pageHeight:height}})
      .gif({delay,loop:0,colours:128,dither:0,effort:6}).toFile(out)
    const meta=await sharp(out,{animated:true}).metadata()
    assert.equal(meta.pages,frames.length)
    assert.equal(meta.pageHeight,height)
    console.log('Sample GIF verified:',meta.pages,'frames,',delay.reduce((a,b)=>a+b,0),'ms')
  }finally{await browser.close()}
}
record().catch(e=>{console.error(e);process.exitCode=1})
