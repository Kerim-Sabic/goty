/**
 * node tests/dominion-journey.mjs
 * Standalone local Expo fixture. Only UI, the game's assets and the supplied
 * Hub callbacks are exercised. No SDK, account, service or checkout is loaded.
 */
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {join,relative,resolve,extname,sep} from 'node:path'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'

const cache=resolve('.cache/amrudin-commerce'),stamp=Date.now()
const app=join(cache,'dominion-app-'+stamp),proof=join(cache,'dominion-'+stamp)
const dist=join(proof,'dist')
let base
const roles=['knight','mage','rogue','barbarian'],capitals=['sun','moon']
const ids=[...roles.map(r=>'divine-'+r),...capitals.map(k=>'capital-'+k)]
const price='BAM 31,40',total='BAM 43,50',saving='BAM 12,10'

async function build(){
 await mkdir(app,{recursive:true})
 await mkdir(proof,{recursive:true})
 await Promise.all([
  writeFile(join(app,'package.json'),JSON.stringify({private:true,name:'dominion-proof',version:'0.0.1',main:'index.tsx'})),
  writeFile(join(app,'app.json'),JSON.stringify({expo:{name:'Dominion proof',slug:'dominion-proof',web:{bundler:'metro',output:'single'}}})),
  writeFile(join(app,'metro.config.js'),`
   const root=require('node:path').resolve(__dirname,'../../..')
   const config=require('expo/metro-config').getDefaultConfig(__dirname)
   config.watchFolders=[root]
   config.resolver.nodeModulesPaths=[root+'/node_modules']
   module.exports=config
  `),
  writeFile(join(app,'index.tsx'),`
   import React,{useState} from 'react'
   import {registerRootComponent} from 'expo'
   import {useFonts} from 'expo-font'
   import {View,useWindowDimensions} from 'react-native'
   import {init} from '../../../packages/game-core/progress'
   import {Dominion} from '../../../src/Dominion'
   import {Screen} from '../../../src/ui'
   const q=new URLSearchParams(location.search)
   const ids=${JSON.stringify(ids)}
   window.events=[]
   function Fixture(){
    const {width,height:h}=useWindowDimensions()
    const w=Math.min(width,Math.round(Math.max(420,h*.615)),650)
    const [ready,error]=useFonts({Bricolage:require('../../../assets/fonts/Bricolage.ttf'),Onest:require('../../../assets/fonts/Onest.ttf'),Black:require('../../../assets/fonts/Black.ttf')})
    const [save,update]=useState(()=>({...init(q.get('locale')||'en'),role:q.get('role')||'knight',owned:q.has('partial')?[ids[0],ids[5]]:q.has('owned')?ids:[]}))
    const [bundle,quote]=useState({signed:!q.has('guest'),partial:q.has('partial'),owned:q.has('owned'),
      ...(!q.has('none')?{price:${JSON.stringify(price)},total:${JSON.stringify(total)},saving:${JSON.stringify(saving)}}:{})})
    const [motion,motionChange]=useState({reduced:q.has('reduced'),calm:q.has('calm')})
    const [visit,reopen]=useState({id:0})
    if(error)throw error
    if(!ready)return null
    window.fixture={save,quote,motionChange,reopen:initial=>reopen(v=>({id:v.id+1,initial})),change:patch=>update(s=>({...s,...patch}))}
    return <View style={{backgroundColor:'#0C1730',width,height:h,alignItems:'center'}}>
     <View style={{width:w,height:h,overflow:'hidden'}}>
      <Screen.Provider value={{w,h,locale:save.locale,large:q.has('large'),...motion,tap(){}}}>
       <Dominion key={visit.id} initial={visit.initial} save={save} bundle={bundle} preview={(role,capital)=>window.events.push(['preview',role,capital])}
        set={patch=>{window.events.push(['set',patch]);update(s=>({...s,...patch}))}}
        go={route=>window.events.push(['go',route])}/>
      </Screen.Provider>
     </View>
    </View>
   }
   registerRootComponent(Fixture)
  `)
 ])
 const logs=execFileSync(process.execPath,[resolve('node_modules/expo/bin/cli'),'export','--platform','web','--max-workers','2','--output-dir',relative(app,dist)],{
   cwd:app,encoding:'utf8',windowsHide:true,env:{...process.env,CI:'1',EXPO_NO_TELEMETRY:'1',EXPO_OFFLINE:'1',EXPO_NO_DOTENV:'1'}})
 console.log(logs.trim().split('\n').at(-1))
}
const types={'.js':'application/javascript','.html':'text/html','.webp':'image/webp','.ttf':'font/ttf','.png':'image/png','.ico':'image/x-icon','.json':'application/json'}
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,base)
  assert.equal(url.origin+'/',base)
  const file=resolve(dist,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)))
  assert.ok(file.startsWith(dist+sep))
  const bytes=await readFile(file)
  res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream'})
  res.end(bytes)
 }catch{res.writeHead(404);res.end()}
})
const errors=[]
async function open(browser,locale,w,h,flags=''){
 const p=await browser.newPage({viewport:{width:w,height:h},locale,hasTouch:true,isMobile:w<=430,serviceWorkers:'block',reducedMotion:flags.includes('reduced')?'reduce':'no-preference'})
 p.setDefaultTimeout(9000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url().slice(-95))})
 await p.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort())
 if(flags.includes('optin'))await p.addInitScript(()=>localStorage.setItem('witlands.insights.opt-in','yes'))
 await p.goto(base+'?locale='+locale+'&'+flags)
 await p.getByTestId('dominion').waitFor()
 await p.evaluate(()=>document.fonts.ready)
 return p
}
const item=(p,id)=>p.getByTestId('dominion-'+id)
const tap=(p,id)=>item(p,id).tap()
const events=p=>p.evaluate(()=>window.events)
async function image(p,name){
 await p.waitForFunction(()=>document.images.length>1&&[...document.images].every(i=>i.src&&i.complete&&i.naturalWidth>0))
 await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
 await p.screenshot({path:join(proof,p.context().browser().browserType().name()+'-'+name+'.png')})
}
const heroes=['Ivory Seraph','Star Keeper','Aurora Veil','Rose Sun'],lands=['Sun Throne','Moon Sanctuary']
const names={en:'Celestial Dominion',bs:'Nebesko carstvo',hr:'Nebesko kraljevstvo',sr:'Небеско царство'}
const visible=(p,id)=>item(p,id).waitFor()
const absent=async(p,id)=>assert.equal(await item(p,id).count(),0,id)
const label=(p,id)=>item(p,id).getAttribute('aria-label')
const journal=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.insights.local')||'[]'))
async function checkLayout(p,full=false){
 const issues=await p.getByTestId('dominion').evaluate((root,full)=>{
  const issues=[]
  const screen=root.getBoundingClientRect()
  const inside=root.querySelector('[data-testid=dominion-scroll]')
  if(full&&inside.scrollHeight-inside.clientHeight>2)issues.push('overflow '+(inside.scrollHeight-inside.clientHeight)+'px')
  for(const el of root.querySelectorAll('[role="button"]')){
   const b=el.getBoundingClientRect()
   if(b.width<43.9||b.height<43.9||b.x<screen.x-1||b.right>screen.right+1||(full&&(b.y<0||b.bottom>screen.bottom+1)))issues.push([el.dataset.testid,b.toJSON()])
  }
  for(const text of root.querySelectorAll('*')){
   if(text.childElementCount||!text.textContent.trim())continue
   const b=text.getBoundingClientRect()
   if(b.x<screen.x-1||b.right>screen.right+1||text.scrollWidth>text.clientWidth+1)issues.push([text.textContent,'overflow'])
  }
  return issues
 },full)
 assert.deepEqual(issues,[],p.url()+JSON.stringify(issues))
}
async function selection(p,locale,r,k){
 const selected=await p.locator('[aria-pressed="true"]').evaluateAll(nodes=>nodes.map(el=>el.dataset.testid))
 assert.deepEqual(selected,['dominion-'+r,'dominion-'+k])
 assert.equal(await item(p,'selection').textContent(),translate(locale,heroes[roles.indexOf(r)])+' · '+translate(locale,lands[capitals.indexOf(k)]))
}
async function sheets(p,moving){
 // Verify both sprites advance, not just that the animation control toggles.
 const coords=()=>p.evaluate(()=>['hero','capital'].map(id=>{
  const el=document.querySelector('[data-testid="dominion-'+id+'-art"] img')?.parentElement
  if(!el)return null
  const r=el.getBoundingClientRect(),clip=el.parentElement.getBoundingClientRect()
  return [Math.round(r.width/clip.width),Math.round(r.x-clip.x),Math.round(r.y-clip.y)]
 }))
 // React may commit a motion preference after the dispatching browser task.
 await p.waitForFunction(width=>['hero','capital'].every(id=>{
  const el=document.querySelector('[data-testid="dominion-'+id+'-art"] img')?.parentElement
  if(!el)return false
  return el.clientWidth>0&&Math.round(el.clientWidth/el.parentElement.clientWidth)===width
 }),moving?4:1)
 const start=await coords()
 if(!moving){assert.deepEqual(start.map(s=>s[0]),[1,1]);return}
 assert.deepEqual(start.map(s=>s[0]),[4,4])
 await p.waitForFunction(before=>['hero','capital'].every((id,i)=>{
  const el=document.querySelector('[data-testid="dominion-'+id+'-art"] img')?.parentElement
  if(!el)return false
  const r=el.getBoundingClientRect(),clip=el.parentElement.getBoundingClientRect()
  return Math.round(r.x-clip.x)!==before[i][1]||Math.round(r.y-clip.y)!==before[i][2]
 }),start)
}
async function fittings(browser){
 const p=await open(browser,'en',390,844)
 assert.ok((await p.locator('body').innerText()).includes(names.en))
 for(const amount of [price,total,saving])assert.ok((await p.locator('body').innerText()).includes(amount))
 await checkLayout(p,true)
 await image(p,'sun')
 await sheets(p,true)
 await tap(p,'motion')
 await sheets(p,false)
 assert.equal(await label(p,'motion'),'Play animations')
 await tap(p,'motion')
 await sheets(p,true)
 for(const role of roles){
  await tap(p,role)
  for(const capital of capitals){
   await tap(p,capital)
   await selection(p,'en',role,capital)
   await tap(p,'preview')
   assert.deepEqual((await events(p)).at(-1),['preview',role,capital])
   if(role==='mage'&&capital==='moon')await image(p,'moon')
  }
 }
 assert.equal((await events(p)).length,8)
 const [,role,capital]=(await events(p)).at(-1)
 await tap(p,'knight')
 await tap(p,'sun')
 await selection(p,'en','knight','sun')
 await p.evaluate(pair=>window.fixture.reopen(pair),{role,capital})
 await item(p,'barbarian').and(p.locator('[aria-pressed="true"]')).waitFor()
 await selection(p,'en',role,capital)
 await tap(p,'compare')
 await visible(p,'list')
 await image(p,'compare')
 await checkLayout(p)
 assert.equal(await item(p,'list').locator('[data-testid=dominion-hero-art] img').count(),2)
 for(const id of ids){
  await tap(p,'piece-'+id)
  assert.deepEqual((await events(p)).at(-1),['go','Shop/'+id])
 }
 await tap(p,'compare')
 await selection(p,'en',role,capital)
 await tap(p,'bundle')
 await tap(p,'back')
 assert.deepEqual((await events(p)).slice(-2),[['go','Shop/dominion'],['go','Shop/featured']])
 assert.deepEqual(await journal(p),[])
 assert.equal((await events(p)).filter(e=>e[0]==='set').length,0)
 await p.close()
}
async function compact(browser){
 const p=await open(browser,'sr',320,568,'large&reduced')
 await tap(p,'rogue')
 await tap(p,'moon')
 await selection(p,'sr','rogue','moon')
 assert.ok((await p.locator('body').innerText()).includes(names.sr))
 assert.equal(await item(p,'motion').getAttribute('aria-disabled'),'true')
 await image(p,'small')
 await sheets(p,false)
 await checkLayout(p,true)
 await tap(p,'preview')
 assert.deepEqual((await events(p)).at(-1),['preview','rogue','moon'])
 // The rights change before the refreshed price flags arrive.
 await p.evaluate(()=>window.fixture.change({owned:['divine-knight','capital-moon']}))
 await item(p,'bundle').waitFor({state:'detached'})
 assert.ok((await item(p,'quote').textContent()).includes('Комплет није доступан'))
 assert.ok(!(await p.locator('body').innerText()).includes('BAM'))
 await image(p,'partial')
 await tap(p,'compare')
 await checkLayout(p)
 for(const id of ids){
  if(['divine-knight','capital-moon'].includes(id)){
   await visible(p,'owned-'+id)
   await absent(p,'piece-'+id)
  }else{
   await tap(p,'piece-'+id)
   assert.deepEqual((await events(p)).at(-1),['go','Shop/'+id])
  }
 }
 await absent(p,'bundle')
 await absent(p,'equip')
 await image(p,'partial-list')
 await tap(p,'compare')
 await selection(p,'sr','rogue','moon')
 await p.close()
}
async function noRates(browser){
 const p=await open(browser,'bs',430,932,'guest&calm&none')
 await image(p,'guest')
 await sheets(p,false)
 await checkLayout(p,true)
 assert.ok((await p.locator('body').innerText()).includes(names.bs))
 assert.equal(await item(p,'quote').textContent(),'Cijena nije dostupna')
 assert.equal(await label(p,'bundle'),'Vidi komplet')
 await tap(p,'preview')
 await tap(p,'bundle')
 assert.deepEqual(await events(p),[['preview','knight','sun'],['go','Shop/dominion']])
 await p.evaluate(({price,saving})=>window.fixture.quote({price,saving,signed:true,owned:false,partial:false}),{price,saving})
 await p.getByText(price,{exact:true}).waitFor()
 assert.ok(!(await p.locator('body').innerText()).includes(saving))
 await p.evaluate(()=>window.fixture.quote({signed:true,partial:true,owned:false}))
 await item(p,'bundle').waitFor({state:'detached'})
 assert.ok((await item(p,'quote').textContent()).includes('Komplet nije dostupan'))
 await p.close()
}
async function ownership(browser){
 const p=await open(browser,'hr',1200,860,'owned&optin')
 await item(p,'mage').press('Enter')
 await item(p,'moon').click()
 await selection(p,'hr','mage','moon')
 await checkLayout(p,true)
 await image(p,'owned')
 const text=await p.locator('body').innerText()
 assert.ok(text.includes(names.hr)&&!text.includes('BAM'))
 await absent(p,'bundle')
 await tap(p,'preview')
 assert.deepEqual(await journal(p),[])
 // Stale full-set prop cannot grant an unconfirmed hero or capital.
 for(const missing of ['divine-mage','capital-moon']){
  await p.evaluate(owned=>window.fixture.change({owned}),ids.filter(id=>id!==missing))
  await item(p,'equip').and(p.locator('[aria-disabled="true"]')).waitFor()
  await item(p,'equip').evaluate(e=>e.click())
  await tap(p,'compare')
  await visible(p,'pending-'+missing)
  await absent(p,'piece-'+missing)
  await tap(p,'compare')
 }
 assert.deepEqual(await events(p),[['preview','mage','moon']])
 assert.deepEqual(await journal(p),[])
 await p.evaluate(owned=>window.fixture.change({owned}),ids)
 await item(p,'equip').click()
 const applied={role:'mage',skin:4,landmark:'moon',chosen:true}
 assert.deepEqual((await events(p)).at(-1),['set',applied])
 assert.equal(await item(p,'equip').getAttribute('aria-disabled'),'true')
 await item(p,'equip').evaluate(e=>e.click())
 assert.equal((await events(p)).length,2)
 const rows=await journal(p)
 assert.equal(rows.length,1)
 assert.deepEqual(rows[0],{name:'cosmetic_equipped',product:'dominion',at:rows[0].at})
 await tap(p,'compare')
 assert.equal(await p.locator('[data-testid^=dominion-owned-]').count(),6)
 assert.equal(await p.locator('[data-testid^=dominion-piece-]').count(),0)
 await tap(p,'compare')
 await p.evaluate(()=>window.fixture.motionChange({calm:false,reduced:true}))
 await sheets(p,false)
 await p.evaluate(()=>{localStorage.setItem('witlands.insights.opt-in','no')})
 await tap(p,'sun')
 await tap(p,'equip')
 assert.deepEqual((await events(p)).at(-1),['set',{...applied,landmark:'sun'}])
 assert.deepEqual(await journal(p),rows)
 await p.close()
}
async function languages(browser){
 for(const locale of ['en','bs','hr','sr']){
  const p=await open(browser,locale,320,568,'large&reduced')
  await tap(p,'moon')
  for(const role of roles){
   await tap(p,role)
   await selection(p,locale,role,'moon')
   await checkLayout(p,true)
  }
  await image(p,'compact-'+locale)
  await tap(p,'compare')
  await checkLayout(p)
  for(const id of ids){
   const name=heroes.concat(lands)[ids.indexOf(id)]
   assert.ok((await label(p,'piece-'+id)).includes(translate(locale,name)))
  }
  await p.close()
 }
}
async function journey(browser){
 for(const run of [fittings,compact,noRates,ownership,languages]){
  await run(browser)
  console.log('PASS',browser.browserType().name(),run.name)
 }
}
console.log('Proof',proof)
await build()
try{
 await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
 base='http://127.0.0.1:'+server.address().port+'/'
 await Promise.all([chromium,webkit].map(async engine=>{
  const browser=await engine.launch({headless:true})
  try{await journey(browser)}finally{await browser.close()}
 }))
 assert.deepEqual(errors,[])
}finally{server.close()}
