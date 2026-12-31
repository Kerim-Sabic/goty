/** Local-only Petalreach regression. node tests/canal-life.mjs [baseline port] [existing scratch export name] */
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {execFileSync,spawn} from 'node:child_process'
import {resolve,join,extname,sep} from 'node:path'
import {chromium,webkit} from 'playwright'
import {probe} from './playback-probe.mjs'

const dir=resolve('.cache/quality/amrudin/life')
const out=join(dir,'run-'+Date.now())
const base=process.argv[2],saved=process.argv[3]
if(base)assert.match(base,/^\d{1,5}$/)
if(saved)assert.match(saved,/^site\d+$/)
const site=saved?join(dir,saved):join(out,'site')
const fixture=join(dir,'fixture')
const isolated=join(out,'fixture')
const url='http://127.0.0.1:8388/'
const before=base?'http://127.0.0.1:'+base+'/':null
const env={...process.env,CI:'1',EXPO_OFFLINE:'1',EXPO_NO_TELEMETRY:'1',EXPO_NO_DOTENV:'1'}
function build(cwd,destination){
  execFileSync(process.execPath,[resolve('node_modules/expo/bin/cli'),'export','--platform','web','--max-workers','2','--output-dir',destination],{cwd,env,windowsHide:true})
}
await mkdir(out,{recursive:true})
console.log('Evidence',out)
if(!saved)build(process.cwd(),site)
await mkdir(fixture,{recursive:true})
await writeFile(join(fixture,'app.json'),JSON.stringify({expo:{name:'Canal motion test',slug:'canal-life',web:{bundler:'metro',output:'single'}}}))
await writeFile(join(fixture,'package.json'),JSON.stringify({name:'canal-life',version:'1.0.0',private:true,main:'index.tsx'}))
await writeFile(join(fixture,'metro.config.js'),`
const root=require('node:path').resolve(__dirname,'../../../../..')
const config=require('expo/metro-config').getDefaultConfig(__dirname)
config.watchFolders=[root]
config.resolver.nodeModulesPaths=[root+'/node_modules']
module.exports=config
`)
await writeFile(join(fixture,'index.tsx'),`
import React,{useState} from 'react'
import {registerRootComponent} from 'expo'
import {View} from 'react-native'
import {Screen} from '../../../../../src/ui'
import {CrossingScene} from '../../../../../src/CrossingScene'
import {MarketGift} from '../../../../../src/Expedition'
window.cues=[]
function Test(){
 const [s,show]=useState({width:390,progress:0,finish:'cedar',id:0})
 window.show=show
 return <Screen.Provider value={{w:s.width,h:844,calm:!!s.calm,reduced:!!s.reduced,large:true,tap:k=>window.cues.push(k)}}>
   <View testID={'test-'+s.id} style={{backgroundColor:'#0E213A'}}>
     <CrossingScene {...s}/>
     {s.gift&&<MarketGift item={s.gift} size={s.width}/>}
   </View>
 </Screen.Provider>
}
registerRootComponent(Test)
`)
build(fixture,isolated)
const dist=isolated
const fixtureUrl='http://127.0.0.1:8389/'
const server=createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,fixtureUrl)
    assert.equal(u.origin+'/',fixtureUrl)
    const f=resolve(dist,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)))
    assert.ok(f.startsWith(dist+sep))
    const data=await readFile(f)
    const type={'.html':'text/html','.js':'text/javascript','.png':'image/png','.webp':'image/webp',
      '.wasm':'application/wasm','.mp3':'audio/mpeg','.ttf':'font/ttf','.woff2':'font/woff2'}[extname(f)]
    res.writeHead(200,{'Content-Type':type??'application/octet-stream','Cache-Control':'no-store'})
    res.end(data)
  }catch{res.writeHead(404);res.end()}
})

function observe(){
  const node=id=>document.querySelector('[data-testid="crossing-'+id+'"]')
  const cell=(id,cols)=>{
    const slot=node(id),img=slot?.querySelector('img')?.parentElement
    if(!img)return -1
    const rect=slot.getBoundingClientRect(),box=img.getBoundingClientRect()
    return Math.round((rect.left-box.left)/rect.width)+cols*Math.round((rect.top-box.top)/rect.height)
  }
  window.framesSeen=[]
  let start
  function sample(now){
    if(node('section-3')){
      start??=now
      const r=node('scene').getBoundingClientRect(),pip=node('pip')
      const x=(pip.getBoundingClientRect().left-r.left)/r.width
      window.framesSeen.push({ms:Math.round(now-start),x,pose:cell('pip',4),hinge:cell('section-3',4),
        fish:cell('koi',8),look:cell('landing',4),show:Number(node('landing')?.style.opacity||0)})
      if(now-start>4040)return
    }
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
}

async function play(engine){
  const browser=await engine.launch(),errors=[]
  const folder=join(out,engine.name())
  await mkdir(folder,{recursive:true})
  const shot=(p,k)=>p.screenshot({path:join(folder,k+'.png')})
  async function open(origin,width,height,still,fixtureOnly=false){
    const p=await browser.newPage({viewport:{width,height},hasTouch:true,serviceWorkers:'block',locale:still?'sr':'en'})
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(9500)
    await p.route('**/*',r=>{
      const u=r.request().url()
      return u.startsWith(origin)||u.startsWith('blob:'+origin)?r.continue():r.abort()
    })
    await p.addInitScript(probe,{})
    await p.addInitScript(s=>localStorage.setItem('witlands.save.1',JSON.stringify({large:s,calm:s,haptics:false})),still)
    await p.goto(origin+(fixtureOnly?'':'?expedition=survey&locale='+(still?'sr':'en')))
    await p.getByTestId('crossing-scene').waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await p.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth))
    return p
  }
  const geometry=p=>p.evaluate(()=>Array.from(document.querySelectorAll('[data-testid]'))
    .filter(n=>/^crossing-(scene|posts|reference|pip|canal|ghost|end|section-\d)$|^survey-(plus|minus|ruler|lock|next|reset)$/.test(n.dataset.testid))
    .map(n=>{const b=n.getBoundingClientRect();return [n.dataset.testid,b.x,b.y,b.width,b.height]}))
  try{
    for(const [w,h,still] of [[320,568,true],[390,844,false]]){
      const compare=[]
      for(const origin of [before,url].filter(Boolean)){
        const p=await open(origin,w,h,still)
        const label=(origin===url?'after':'before')+'-'+w
        const id=s=>p.getByTestId(s)
        assert.equal(await id('crossing-koi').count(),0)
        await id('survey-plus').tap()
        await shot(p,label+'-open')
        const geo=await geometry(p)
        if(!still)await p.evaluate(observe)
        await id('survey-lock').tap()
        await id('crossing-ghost').waitFor()
        if(!still){
          for(const [k,ms] of [['hinge',190],['under',1260],['turn',1790],['wake',2160],['land',3370]]){
            await p.waitForFunction(t=>window.framesSeen.at(-1)?.ms>=t,ms)
            await shot(p,label+'-'+k)
          }
          await p.waitForFunction(()=>window.framesSeen.at(-1)?.ms>=4040)
          const {frames,events}=await p.evaluate(()=>({frames:window.framesSeen,events:window.played.filter(x=>/^(pip-|bridge-seat-)/.test(x.name))}))
          await writeFile(join(folder,label+'.json'),JSON.stringify({frames,events}))
          const count=key=>new Set(frames.map(f=>f[key]).filter(n=>n>=0)).size
          const first=frames.find(f=>f.x>.006),last=frames.find(f=>f.x>.764)
          const cues=name=>events.filter(e=>e.name.startsWith(name)).length
          console.log(engine.name(),label,'hinge, walk, swim, landing poses',...['hinge','pose','fish','look'].map(count),
            'walk start/end ms',first?.ms,last?.ms,'seat,paw,curious',...['bridge-seat','pip-paw','pip-curious'].map(cues))
          assert.ok(first?.ms>400&&last?.ms<3720)
          if(origin===url){
            assert.ok(frames.every((f,i)=>!i||f.x>=frames[i-1].x-.00001))
            assert.ok(frames.filter(f=>f.x>.006).every(f=>f.hinge===11))
            assert.ok(frames.filter(f=>f.show).every(f=>f.x>.764))
            assert.ok(count('fish')>=35&&count('look')>=12&&count('pose')>=10&&count('hinge')>=7)
            assert.equal(cues('bridge-seat'),1)
            assert.equal(cues('pip-curious'),1)
            assert.ok(cues('pip-paw')>=16&&cues('pip-paw')<=20)
          }
        }else{
          assert.equal(await id('crossing-landing').count(),0)
          assert.equal(await id('crossing-koi').count(),0)
        }
        await id('survey-next').waitFor()
        await shot(p,label+'-done')
        compare.push([...geo,...await geometry(p)])
        if(!still&&origin===url){
          await id('survey-next').tap()
          await id('survey-lock').tap()
          await id('survey-skip').tap()
          await p.waitForFunction(()=>{
            const el=name=>document.querySelector('[data-testid=crossing-'+name+']')
            const r=el('scene').getBoundingClientRect()
            return Number(el('landing')?.style.opacity)===0&&
              Math.abs((el('pip').getBoundingClientRect().left-r.left)/r.width-.765)<.001
          },null,{timeout:250})
          const rect=await id('crossing-pip').boundingBox(),scene=await id('crossing-scene').boundingBox()
          assert.ok(Math.abs((rect.x-scene.x)/scene.width-.765)<.001)
        }
        await p.close()
      }
      if(compare.length===2){
        const [a,b]=compare
        assert.deepEqual(a.map(r=>r[0]),b.map(r=>r[0]))
        const delta=Math.max(...a.flatMap((r,i)=>r.slice(1).map((v,j)=>Math.abs(v-b[i][j+1]))))
        console.log(engine.name(),w,a.length,'baseline rectangles, max delta',delta)
        assert.ok(delta<.06)
      }
    }

    const p=await open(fixtureUrl,430,844,false,true)
    let n=0
    const show=async next=>{
      const s={width:430,progress:3,finish:'lantern',id:++n,...next}
      await p.evaluate(s=>window.show(s),s)
      await p.getByTestId('test-'+n).waitFor()
    }
    const get=name=>p.getByTestId('crossing-'+name)
    const pos=async()=> (await get('pip').boundingBox()).x/430
    for(const finish of ['jade','cedar','lantern']){
      for(const progress of [0,1,2,3]){
        await show({compact:true,width:98,progress,finish})
        await get('mini').locator('img').waitFor({state:'attached'})
        assert.equal(await get('scene').locator('img').count(),1)
      }
    }
    for(const mode of ['calm','reduced','background']){
      await show({progress:2})
      await show({animate:true})
      await p.waitForFunction(()=>document.querySelector('[data-testid=crossing-pip]').getBoundingClientRect().x>64)
      const background=mode==='background'
      const visibility=async state=>p.evaluate(state=>{
        Object.defineProperty(document,'visibilityState',{configurable:true,value:state})
        document.dispatchEvent(new Event('visibilitychange'))
      },state)
      if(background)await visibility('hidden')
      else await show({animate:true,[mode]:true})
      await get('koi').waitFor({state:'detached'})
      assert.equal(await get('landing').count(),0)
      await p.waitForFunction(()=>document.querySelector('[data-testid=crossing-pip]').getBoundingClientRect().x>328,null,{timeout:250})
      assert.ok(Math.abs(await pos()-.765)<.001)
      const prior=await p.evaluate(()=>window.cues)
      if(background)await visibility('visible')
      else await show({animate:true})
      await get('koi').waitFor({state:'attached'})
      await p.waitForFunction(()=>Number(document.querySelector('[data-testid=crossing-koi]').style.opacity)>.5)
      assert.ok(Math.abs(await pos()-.765)<.001)
      assert.deepEqual(await p.evaluate(()=>window.cues),prior)
    }
    for(const gift of ['lotus','koi','lantern']){
      await show({gift})
      const fish=await get('koi').boundingBox(),present=await p.getByTestId('installed-'+gift).boundingBox()
      assert.ok(present.x+present.width<fish.x)
    }
    await show({progress:0})
    await show({gift:'lotus',animate:true})
    await p.waitForFunction(()=>Number(document.querySelector('[data-testid=crossing-koi]')?.style.opacity)>.58)
    await p.waitForFunction(()=>document.querySelector('[data-testid=crossing-pip]').getBoundingClientRect().x>140)
    await shot(p,'festival')
    console.log('PASS',engine.name(),'12 miniatures, 3 gifts, skip, Calm, reduced and visibility interruptions')
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
// Run the same local in-memory host as the baseline so the invite row is present.
const local=spawn(process.execPath,['tools/host.mjs',site,'8388'],{env,windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
  await new Promise((ok,fail)=>{
    local.once('error',fail).once('exit',code=>fail(new Error('Local host exited '+code)))
    local.stdout.once('data',ok)
  })
  await new Promise((ok,fail)=>server.once('error',fail).listen(8389,'127.0.0.1',ok))
  for(const engine of [chromium,webkit])await play(engine)
}finally{server.close();local.kill()}
