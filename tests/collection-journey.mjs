// Run against a local Expo web export. No shared profile, credentials or cloud.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'
import prompts from '../content/nobody/prompts.json' with {type:'json'}

const before=process.argv.includes('--baseline')
const base=process.env.GAME_URL??(before?'http://127.0.0.1:8239/':'http://127.0.0.1:8252/')
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const out='.cache/quality/mesa/'+(before?'a':'b')+'-'+engine.name()
await mkdir(out,{recursive:true})
const browser=await engine.launch()
const errors=[]
const journeyKey='witlands.journey.2'
const current=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),journeyKey)
const savedRounds=(p,n)=>p.waitForFunction(([key,n])=>JSON.parse(localStorage.getItem(key))?.save.rounds===n,[journeyKey,n])

async function screen(width,height,locale,play){
 const p=await browser.newPage({viewport:{width,height},locale,hasTouch:true,isMobile:width<700,
   colorScheme:width===320?'dark':'light',reducedMotion:width===320?'reduce':'no-preference',serviceWorkers:'block'})
 p.setDefaultTimeout(9000)
 // The renderer boots CanvasKit from a same-origin blob on WebKit.
 await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
 const id=t=>p.getByTestId(t),tr=t=>translate(locale,t)
 const button=name=>p.getByRole('button',{name:tr(name),exact:true}).first()
 const tap=name=>button(name).tap()
 const shot=async name=>{
  await p.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>null)))
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await p.screenshot({path:out+'/'+locale+'-'+width+'-'+name+'.png'})
 }
 try{return await play({p,id,tap,button,shot,tr})}
 catch(e){console.log(p.url(),errors,(await p.locator('body').innerText()).slice(0,320));await shot('error');throw e}
 finally{await p.context().close()}
}

async function earn({p,id,tap,button,shot}){
 for(let i=0;i<4;i++){
  await p.goto(i?base+'?game=scale&seed=0':base)
  const width=await id('ruler').evaluate(el=>el.clientWidth)
  await id('ruler').tap({position:{x:14+(width-28)*16/30,y:25}})
  await p.getByText('30 cm',{exact:true}).first().waitFor()
  assert.equal(await id('guess').innerText(),'30 cm')
  await id('drop').tap()
  await id(i?'retry':'map').waitFor()
  await savedRounds(p,i+1)
  if(!before&&i)assert.equal(await id('result-atlas').count(),0,'repeated cards should not claim a discovery')
 }
 await tap('Back to map');await tap('Hero');await id('chest').tap()
 await tap('Open chest');await tap('Wear it');await id('chest').waitFor()
 await tap('Season rewards');await id('tier-4').tap();await tap('Wear pin');await tap('Back')
 await id('chest').waitFor()
 const j=await current(p)
 assert.equal(j.save.opened,1);assert.equal(j.save.skin,1);assert.equal(j.save.keepsakes.pin,4)
 await p.goto(base);await tap('Hero');await id('chest').waitFor()
 await shot('worn')
 await tap('Mage');await tap('Knight')
 const restored=await p.getByText('Emberfall',{exact:true}).count()
 console.log('4 played rounds, outfit + pin worn. Equipped preview restored after Mage → Knight:',!!restored)
 if(!before)assert.equal(restored,1)
 await shot('returned')
 await tap('The Atlas')
 const first=p.getByText(j.save.atlas.at(-1).name,{exact:true}).first()
 if(!before)await first.waitFor()
 await shot('earned')
 if(!before){
  await tap('Back');await tap('Next outfit')
  assert.equal(await button('Outfit locked').isDisabled(),true)
  await tap('Back');await tap('Hero')
  const after=(await current(p)).save
  for(const key of ['atlas','skin','role','heroSkins','opened','owned','keepsakes'])assert.deepEqual(after[key],j.save[key])
  for(const fresh of [true,false]){
   await p.goto(base+'?game=scale&seed=1')
   await id('drop').tap();await id('retry').waitFor()
   await savedRounds(p,fresh?5:6)
   if(fresh){
    await id('result-atlas').waitFor()
    const played=(await current(p)).save
    assert.equal(played.atlas.length,j.save.atlas.length+2)
    await shot('reward')
    await id('result-atlas').tap()
    const top=id('discovery-'+(played.atlas.length-1))
    await top.waitFor()
    assert.ok((await top.innerText()).includes(played.atlas.at(-1).name))
    await shot('new')
    await tap('Back');await id('retry').waitFor()
    const saved=(await current(p)).save
    assert.deepEqual(saved.atlas,played.atlas)
    assert.equal(saved.rounds,5)
   }else assert.equal(await id('result-atlas').count(),0)
  }
  await tap('Back to map');await tap('Hero');await id('chest').tap()
  // A rapid second press and an early exit must not spend two unlocks
  // or equip the newly earned Mage outfit on top of the player's Knight.
  await button('Open chest').evaluate(el=>{el.click();el.click()})
  await button('Wear it').waitFor();await tap('Back');await id('chest').waitFor()
  await p.goto(base);await tap('Hero');await id('chest').waitFor()
  const kept=(await current(p)).save
  assert.equal(kept.opened,2);assert.equal(kept.heroSkins.length,6)
  assert.ok(kept.heroSkins.includes('mage-1'))
  assert.equal(kept.role,'knight');assert.equal(kept.skin,1);assert.equal(kept.keepsakes.pin,4)
  await tap('Mage');await tap('Next outfit');await tap('Equip')
  await p.getByText('Equipped',{exact:true}).first().waitFor()
  await p.reload();await tap('Hero');await id('chest').waitFor()
  const changed=(await current(p)).save
  assert.equal(changed.role,'mage');assert.equal(changed.skin,1)
  assert.equal(changed.keepsakes.pin,4);assert.deepEqual(changed.atlas,kept.atlas)
  console.log('New cards → Atlas → Results, duplicate, interrupted chest, re-equip, reload passed')
 }
 return j
}

// Use genuine, distinct catalog entries plus a legacy card without optional
// artwork and a Lasso card with diacritics. Membership never grants rights.
function archive(guest,locale){
 const atlas=new Map()
 for(const {answers,id} of prompts)for(const a of answers){
  if(atlas.size<1000)atlas.set(a.qid,{id:a.qid,name:a[locale],art:'realm/0',description:id.replaceAll('_',' ')+' · '+Math.round(100*a.prior[locale])+' / 100 hands'})
 }
 const last={id:'lasso-sr-test',name:'Воће из воћњака',description:'Јабука · Шљива · Крушка · Трешња',art:'games/rope'}
 const first={id:'legacy',name:'Đurđevak',art:null,description:null}
 const s=structuredClone(guest)
 s.save={...s.save,locale,atlas:[first,...atlas.values(),last],
  settings:{...s.save.settings,calm:true,reduced:true,sound:false,music:false,large:true}}
 return s
}

async function browse(guest,width,height,locale){
 const fixture=archive(guest,locale),cards=fixture.save.atlas
 await screen(width,height,locale,async({p,id,tap,button,shot,tr})=>{
  await p.addInitScript(([key,j])=>{
    if(!sessionStorage.getItem(key)){sessionStorage.setItem(key,'seeded');localStorage.setItem(key,JSON.stringify(j))}
  },[journeyKey,fixture])
  await p.goto(base);await tap('Hero');await id('chest').waitFor();await shot('hero')
  const box=await button('The Atlas').boundingBox(),tabs=await button('Play').boundingBox()
  const visible=box.y+box.height<=tabs.y
  const at=Date.now()
  await tap('The Atlas')
  const search=p.getByRole('textbox')
  await search.waitFor()
  await shot('archive')
  const count=await p.locator('img').count()
  console.log(locale,width,'Atlas entry above tabs:',visible,'mounted images:',count,'ready incl. screenshot:',Date.now()-at+'ms')
  if(!before){
   assert.ok(visible,'the Atlas link should be fully above navigation')
   assert.ok(count<80,'archive should only mount nearby rows')
   const name=cards.at(-1).name
   await p.getByText(name,{exact:true}).first().waitFor()
   const list=id('atlas-list')
   // Variable-height rows are measured as they appear. Travel several
   // windows, checking that a fresh batch is available at each edge.
   for(let i=0;i<4;i++){
    const tail=await list.locator('[data-testid^="discovery-"]').last().getAttribute('data-testid')
    await list.evaluate(el=>{el.scrollTop=el.scrollHeight})
    await p.waitForFunction(old=>{
     const rows=document.querySelectorAll('[data-testid^="discovery-"]')
     return rows.length&&rows[rows.length-1].dataset.testid!==old
    },tail)
   }
   assert.ok(await list.evaluate(el=>el.scrollTop>el.clientHeight*3))
   await id('atlas-order').tap();await p.getByText(cards[0].name,{exact:true}).waitFor()
   await id('atlas-order').tap()
   await search.fill('  vOcE  ');await p.getByText(name,{exact:true}).waitFor()
   assert.equal(await list.evaluate(el=>el.scrollTop),0)
   await search.fill('sljiva');await p.getByText(name,{exact:true}).waitFor()
   await shot('match')
   await search.fill('djurdjevak');await p.getByText(cards[0].name,{exact:true}).waitFor()
   await search.fill(tr('Lasso'));await p.getByText(name,{exact:true}).waitFor()
   await search.fill('does not exist');await p.getByText(tr('No match'),{exact:true}).waitFor()
   await id('atlas-clear').tap();assert.equal(await search.inputValue(),'')
   await p.getByText(name,{exact:true}).waitFor()
   await search.fill(cards[365].name)
   await p.getByText(cards[365].name,{exact:true}).first().waitFor()
   await tap('Back');await id('chest').waitFor();await p.reload();await tap('Hero')
   const after=(await current(p)).save
   assert.deepEqual(after.atlas,cards);assert.equal(after.keepsakes.pin,4);assert.equal(after.skin,1)
  }else{
   await search.fill('sljiva')
   console.log('Latin description search found Cyrillic card:',!!await p.getByText(cards.at(-1).name).count())
  }
 })
}
try{
 const earned=await screen(390,844,'en',earn)
 for(const [w,h,l] of [[320,568,'sr'],[390,844,'hr'],[430,932,'bs'],[1024,768,'en']])await browse(earned,w,h,l)
 assert.deepEqual(errors,[])
 console.log(engine.name(),'collection journeys passed, no page or HTTP errors')
}finally{await browser.close()}
