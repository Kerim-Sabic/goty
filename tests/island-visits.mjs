import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {ids} from '../packages/game-core/common.ts'
import {translate} from '../src/words.ts'
import {readIsland,encodeIsland} from '../packages/game-core/postcard.ts'
const base=process.env.GAME_URL||'http://127.0.0.1:8267/'
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const out='.cache/quality/visit/'+new URL(base).port+'/'+engine.name()
await mkdir(out,{recursive:true})
const browser=await engine.launch(),errors=[]
try{
 for(const [width,height,locale] of [[320,568,'sr'],[390,844,'en'],[430,932,'bs'],[1366,768,'hr']]){
  const make=async()=>{
   const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:width<600,locale})
   p.setDefaultTimeout(7000)
   p.on('pageerror',e=>errors.push(e.message.slice(0,120)))
   await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
   await p.addInitScript(()=>{
    Object.defineProperty(navigator,'share',{value:undefined})
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
   })
   return p
  }
  const p=await make(),id=t=>p.getByTestId(t),save=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save)
  const shot=async(page,name)=>{
   await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
    await new Promise(done=>{
     let i=0
     function tick(){if(++i===18)done();else requestAnimationFrame(tick)}
     requestAnimationFrame(tick)
    })
   })
   assert.equal(await page.evaluate(()=>[...document.querySelectorAll('[role=button]')].filter(b=>{
    const r=b.getBoundingClientRect()
    return r.x<-.1||r.right>innerWidth+.1||r.top<-.1||r.bottom>innerHeight+.1
   }).length),0)
   await page.screenshot({path:out+'/'+locale+'-'+name+'.png'})
  }
  const params='locale='+locale+(width===320?'&large=1':'')
  await p.goto(base+'?'+params)
  await id('drop').tap()
  await id('map').waitFor()
  await p.getByRole('button',{name:translate(locale,'Hero'),exact:true}).first().tap()
  await id('invite-island').tap()
  const owner=await save(p)
  for(const game of [...ids,'scale']){
   await id('invite-'+game).tap()
   assert.equal(await id('invite-'+game).getAttribute('aria-pressed'),'true')
  }
  await shot(p,'invite')
  await id('invite-share').tap()
  await id('visit-status').waitFor()
  const url=await p.evaluate(()=>window.copied)
  const card=readIsland(new URL(url).searchParams.get('visit'))
  assert.equal(card.game,'scale')
  assert.equal(card.role,owner.role)
  assert.equal(card.locale,locale)
  assert.equal(card.world,owner.world)
  assert.equal(card.skin,owner.skin)
  const q=await make(),target=t=>q.getByTestId(t)
  await q.goto(url+'&'+params)
  await target('visit-play').waitFor()
  await shot(q,'guest')
  const before=await save(q)
  await target('visit-cheer').tap()
  await target('visit-status').waitFor()
  assert.equal(await q.evaluate(()=>window.copied),translate(locale,'A great island! Thanks for the challenge.'))
  await target('visit-play').tap()
  await target('drop').tap()
  await target('retry').waitFor()
  await shot(q,'result')
  await target('result-return').tap()
  await target('visit-play').waitFor()
  assert.deepEqual((await save(q))?.daily,before?.daily)
  assert.equal((await save(q))?.rounds,before?.rounds)
  const premium=encodeIsland({...card,skin:17,landmark:'sun'})
  await q.goto(base+'?visit='+premium+'&'+params)
  await target('visit-capital').tap()
  await shot(q,'capital')
  await target('visit-try').tap()
  await target('fitting-done').tap()
  await target('shop-back').tap()
  await target('visit-hero').tap()
  await shot(q,'founder')
  await target('visit-try').tap()
  await target('fitting-done').tap()
  await target('shop-back').tap()
  await target('island-visit').waitFor()
  const after=await save(q)
  assert.deepEqual(after.owned,[])
  assert.equal(after.skin,0)
  assert.equal(after.landmark,undefined)
  assert.deepEqual(await save(p),owner)
  console.log(engine.name(),width,locale,'guest challenge, reaction and both previews passed')
  await q.close()
  await p.close()
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
