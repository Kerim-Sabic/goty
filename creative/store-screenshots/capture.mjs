// Store campaign captures from the running guest web build (loopback only).
// Every PNG is a direct Chromium capture of real play: a fresh save walks the
// opening (Pip, grove, fridge, chest) and the live deep links open Siege
// practice, Nobody, Touchdown and Lockpick. Nothing is seeded into storage.
// Usage: node creative/store-screenshots/capture.mjs [port=8724] [tall|compact|all] [en|bs|hr|sr|all]
import assert from 'node:assert/strict'
import {mkdir, writeFile, stat, readFile, readdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {inspect} from '../../tools/store-scenes.mjs'
import {translate} from '../../src/words.ts'
import {nobody, nobodyPanel, nobodyResult} from '../../packages/game-core/nobody.ts'
import {lockpick, lockpickLetters} from '../../packages/game-core/lockpick.ts'

// CAPTURE_OUT lets a trial run write elsewhere; the campaign folder is written once, never overwritten.
const out=process.env.CAPTURE_OUT?resolve(process.env.CAPTURE_OUT)+'/':fileURLToPath(new URL('../../.cache/quality/claude/campaign01/',import.meta.url))
const start='2026-12-31T12:00:00Z'
export const devices={tall:{width:440,height:956,dpr:3},compact:{width:360,height:640,dpr:3}}
const languages={en:'en-US',bs:'bs-BA',hr:'hr-HR',sr:'sr-RS'}
export const scenes=['01-bloom','02-fridge','03-siege','04-arena','05-globe','06-treasure','07-pip','08-lock']

export function allowed(request,origin){
  const u=new URL(request.url())
  if(u.protocol==='data:'||u.protocol==='blob:')return true
  return u.protocol==='http:'&&u.origin===origin&&request.method()==='GET'&&!u.pathname.startsWith('/_play')&&!u.username&&!u.password
}
const letters=s=>[...s.normalize('NFC')].filter(c=>/\p{L}/u.test(c))
export function cyrillicShare(text){
  const l=letters(text)
  return l.length?l.filter(c=>/\p{Script=Cyrillic}/u.test(c)).length/l.length:0
}

export const firstGuess={en:'petal',bs:'breza',hr:'trava',sr:'бреза'}

export async function verifiedSet(root,name,lang,english){
  const dir=resolve(root,name,lang)
  const entries=await readdir(dir).catch(e=>{if(e.code!=='ENOENT')throw e;return []})
  if(!entries.length)return
  const redo='Preserved '+name+'/'+lang+'. Use a fresh CAPTURE_OUT for a new take.'
  assert(entries.includes('manifest.json'),redo)
  const row=JSON.parse(await readFile(resolve(dir,'manifest.json'),'utf8'))
  assert(row.name===name&&row.lang===lang&&row.guess===firstGuess[lang],redo)
  assert.deepEqual(Object.keys(row.files).sort(),scenes,redo)
  for(const scene of scenes){
    const f=row.files[scene]
    assert.equal(f.file,[name,lang,scene+'.png'].join('/'),redo)
    const image=await readFile(resolve(dir,scene+'.png'))
    assert.deepEqual(inspect(image,devices[name]),{pixels:f.pixels,bytes:f.bytes,sha256:f.sha256},redo)
    assert(f.text.trim()&&f.expect.every(t=>f.text.includes(t)),redo)
    if(lang==='sr')assert(cyrillicShare(f.text)>=.6,redo)
    if(lang!=='en'&&english?.[scene])assert.notEqual(f.text,english[scene].text,redo)
  }
  return row
}

async function run(browser,origin,name,lang,english){
  const profile=devices[name],{width,height,dpr}=profile
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,isMobile:true,hasTouch:true,
    locale:languages[lang],timezoneId:'UTC',serviceWorkers:'block',reducedMotion:'no-preference'})
  const errors=[],blocked=[],files={}
  try{
    await context.route('**/*',route=>{
      if(allowed(route.request(),origin))return route.continue()
      blocked.push(route.request().method()+' '+new URL(route.request().url()).pathname)
      return route.abort()
    })
    await context.routeWebSocket('**/*',socket=>socket.close())
    const page=await context.newPage()
    page.setDefaultTimeout(20000)
    page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
    await page.clock.install({time:new Date(start)})
    const id=t=>page.getByTestId(t)
    const tap=t=>id(t).first().tap()
    const open=async query=>page.goto(origin+'/'+query,{waitUntil:'domcontentloaded'})
    const dir=resolve(out,name,lang)
    await mkdir(dir,{recursive:true})
    // The guest build has no server here, so a dismissable connection notice appears. It is a real state, but not the subject.
    async function quiet(){
      const n=id('network-notice')
      if(await n.count()&&await n.first().isVisible())await n.first().tap().catch(()=>{})
    }
    async function shot(scene,anchors,expect,settle=700){
      await quiet()
      await page.waitForTimeout(settle)
      for(const key of anchors){
        const node=typeof key==='string'?id(key).first():key
        await node.waitFor()
        const r=await node.boundingBox()
        assert(r&&r.width>0&&r.height>0&&r.x>=-1&&r.y>=-1&&r.x+r.width<=width+1&&r.y+r.height<=height+1,
          `${name}/${lang}/${scene} anchor outside viewport ${JSON.stringify(r)}`)
      }
      await quiet()
      await id('network-notice').first().waitFor({state:'hidden',timeout:2500})
      const view=await page.evaluate(async()=>{
        await document.fonts.ready
        const images=[...document.images]
        await Promise.all(images.map(i=>i.decode().catch(()=>{})))
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
        return {overflow:document.documentElement.scrollWidth>innerWidth,broken:images.filter(i=>i.complete&&i.naturalWidth===0&&i.src).length,
          images:images.length,text:document.body.innerText}
      })
      assert(!view.overflow,scene+' horizontal overflow')
      assert.equal(view.broken,0,scene+' broken images')
      const text=view.text.replace(/\s+/g,' ').trim()
      for(const s of expect)assert(text.includes(s),`${name}/${lang}/${scene} missing “${s}”`)
      if(lang==='sr')assert(cyrillicShare(text)>=.6,`${scene} Serbian text is mostly not Cyrillic (${cyrillicShare(text).toFixed(2)})`)
      if(lang!=='en'&&english?.[scene])assert.notEqual(text,english[scene].text,scene+' identical to English')
      const png=await page.screenshot({type:'png',scale:'device'})
      const file=resolve(dir,scene+'.png')
      await writeFile(file,png,{flag:'wx'})
      files[scene]={file:[name,lang,scene+'.png'].join('/'),...inspect(png,profile),text,cyrillic:+cyrillicShare(text).toFixed(3),expect}
      console.log(name,lang,scene,png.length)
    }
    const t=s=>translate(lang,s)

    // Fresh save: Pip, set larger by six real steps, before locking.
    await open('?locale='+lang)
    await id('drop').waitFor()
    for(let i=0;i<6;i++)await tap('size-plus')
    await page.waitForTimeout(600)
    await shot('07-pip',['drop','guess','size-plus'],[t('Size up Pip'),t('Lock size')])
    // Lock: the grove is captured and blooms on the map with the score.
    await tap('drop')
    await id('map').waitFor()
    await shot('01-bloom',['grove-bloom','attack','tab-Map'],[t('Grove captured'),t('Map')],1500)
    // Play again: the TV, then the fridge round.
    await tap('attack')
    await id('drop').waitFor()
    await tap('drop')
    await page.getByText(t('Size the fridge'),{exact:false}).first().waitFor()
    await shot('02-fridge',['guess','drop','ruler'],[t('Size the fridge'),t('Lock size')],900)
    await tap('drop')
    await page.waitForTimeout(1200)
    // Three rounds played: the outfit chest is ready on the Hero page. Relaunch, open it.
    await open('?locale='+lang)
    await id('map').waitFor()
    await quiet()
    await tap('tab-Hero')
    await tap('chest')
    const openChest=page.getByRole('button',{name:t('Open chest')})
    await openChest.first().waitFor()
    await openChest.first().tap()
    await page.waitForTimeout(1500)
    await shot('06-treasure',[],[t('Outfit chest')],300)
    // Nobody Said That: a real answer, then the hands and the ones you missed.
    await open('?game=nobody&seed=25&mode=endless&locale='+lang)
    const round=nobody.generate(25,'easy',lang,'endless'),panel=nobodyPanel(round,0)
    const emu=panel.picks.find(p=>p.qid==='Q93208')
    assert(emu,'Emu not on seed 25 list')
    const box=page.getByRole('textbox').first()
    await box.waitFor()
    await box.fill(emu.name)
    await box.press('Enter')
    await id('nobody-missed').waitFor()
    const result=nobodyResult(round,0,emu.name)
    await shot('04-arena',['nobody-missed'],[emu.name,result.missed[0].name],1000)
    // Siege practice 5 v 5 in this language, at the first shot choice.
    await open('?game=siege&size=5&seed=25&locale='+lang)
    await id('siege-field').waitFor()
    await page.locator('[data-testid^="choice-"]').first().waitFor()
    await shot('03-siege',['siege-field',page.locator('[data-testid^="choice-"]').first()],[],900)
    // Touchdown: the globe loaded and ready.
    await open('?game=touchdown&seed=1&locale='+lang)
    await id('globe').waitFor()
    await shot('05-globe',['globe','touchdown-action'],[],1200)
    // An ordinary local word gives a useful clue without exposing the answer.
    await open('?game=lockpick&seed=25&locale='+lang)
    await id('lockpick').waitFor()
    const secret=lockpickLetters(lockpick.generate(25,'easy',lang,'endless').secrets[0],lang)
    const guess=lockpickLetters(firstGuess[lang],lang)
    assert.equal(guess.length,5)
    assert.notDeepEqual(guess,secret)
    assert(guess.some((letter,i)=>letter===secret[i]),'At least one dial should lock')
    for(const letter of guess)await tap('key-'+letter)
    await tap('lockpick-try')
    await page.waitForTimeout(900)
    await shot('08-lock',['lockpick','lockpick-tries'],[],400)
    assert.deepEqual(errors,[],'page errors')
    assert(blocked.every(b=>b==='POST /_play'),'unexpected request '+blocked.join(', '))
    const row={name,lang,guess:firstGuess[lang],blocked:blocked.length,files}
    await writeFile(resolve(dir,'manifest.json'),JSON.stringify(row,null,2)+'\n',{flag:'wx'})
    return row
  }finally{await context.close()}
}

async function memory(){
  // Windows: free physical and free commit (virtual) memory in GB.
  const {execFileSync}=await import('node:child_process')
  const raw=execFileSync('powershell',['-NoProfile','-Command','$o=Get-CimInstance Win32_OperatingSystem;"$($o.FreePhysicalMemory) $($o.FreeVirtualMemory)"'],{encoding:'utf8'})
  const [phys,commit]=raw.trim().split(/\s+/).map(n=>Number(n)/1048576)
  return {phys:+phys.toFixed(1),commit:+commit.toFixed(1)}
}

async function main(){
  const [port='8724',device='all',locale='all']=process.argv.slice(2)
  assert(/^\d{4,5}$/.test(port),'port')
  const origin='http://127.0.0.1:'+port
  const names=device==='all'?Object.keys(devices):[device]
  const langs=locale==='all'?Object.keys(languages):[locale]
  assert(names.every(n=>Object.hasOwn(devices,n))&&langs.every(l=>Object.hasOwn(languages,l)),'Unknown selection')
  const browser=await chromium.launch()
  const rows=[]
  try{
    for(const name of names){
      let english
      for(const lang of ['en',...langs.filter(l=>l!=='en')]){
        if(!langs.includes(lang)&&lang==='en')continue
        const saved=await verifiedSet(out,name,lang,english)
        if(saved){
          const row=saved
          console.log(name,lang,'already verified, kept')
          if(lang==='en')english=row.files
          rows.push(row);continue
        }
        // Free memory is checked before every context; a brief dip is retried, a lasting one stops the run.
        let m=await memory()
        for(let i=0;i<6&&!(m.commit>7&&m.phys>10);i++){await new Promise(r=>setTimeout(r,10000));m=await memory()}
        assert(m.commit>7&&m.phys>10,'Not enough free memory '+JSON.stringify(m))
        const row=await run(browser,origin,name,lang,english)
        row.memory=m
        if(lang==='en')english=row.files
        rows.push(row)
      }
    }
  }finally{await browser.close()}
  let bytes=0
  for(const r of rows)for(const f of Object.values(r.files))bytes+=(await stat(resolve(out,f.file))).size
  const manifest={origin,start,browser:'Chromium',captured:new Date().toISOString(),bytes,rows}
  const record=resolve(out,'manifest-'+names.join('-')+'-'+langs.join('-')+'.json')
  const prior=await readFile(record,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e})
  if(prior!==undefined){
    const saved=JSON.parse(prior)
    assert.equal(saved.origin,origin)
    assert.deepEqual(saved.rows.map(r=>r.files),rows.map(r=>r.files))
  }else await writeFile(record,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'})
  console.log(rows.reduce((n,r)=>n+Object.keys(r.files).length,0),'captures',(bytes/1e6).toFixed(1),'MB')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main()
