/** node tests/crossing-art.mjs — isolated, credential-free Expo renderer on loopback only. */
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createServer} from 'node:http'
import {resolve,join,extname,sep} from 'node:path'
import {chromium,webkit} from 'playwright'

const proof=resolve('.cache/quality/amrudin')
const app=join(proof,'browser'),dist=join(app,'dist')
const local='http://127.0.0.1:8331/'
const kinds=['cedar','jade','lantern']
await mkdir(app,{recursive:true})
await Promise.all([
  writeFile(join(app,'package.json'),JSON.stringify({name:'crossing-proof',version:'1.0.0',private:true,main:'index.tsx'})),
  writeFile(join(app,'app.json'),JSON.stringify({expo:{name:'Crossing proof',slug:'crossing-proof',web:{bundler:'metro',output:'single'}}})),
  writeFile(join(app,'metro.config.js'),`
   const root=require('node:path').resolve(__dirname,'../../../..')
   const config=require('expo/metro-config').getDefaultConfig(__dirname)
   config.watchFolders=[root]
   config.resolver.nodeModulesPaths=[root+'/node_modules']
   module.exports=config
  `),
  writeFile(join(app,'index.tsx'),`
    import React,{useState} from 'react'
    import {View} from 'react-native'
    import {registerRootComponent} from 'expo'
    import {Screen} from '../../../../src/ui'
    import {CrossingScene} from '../../../../src/CrossingScene'
    function Proof(){
      const [p,show]=useState({id:0,progress:0,width:320,finish:'cedar'})
      window.show=show
      return <Screen.Provider value={{w:p.width,h:568,locale:p.locale,large:true,calm:!!p.calm,reduced:!!p.reduced,tap(){}}}>
        <View testID={'frame-'+p.id} style={{backgroundColor:p.dark?'#0F2035':'#F4F8FF',height:'100%'}}>
          <CrossingScene {...p}/>
        </View>
      </Screen.Provider>
    }
    registerRootComponent(Proof)
  `)
])
execFileSync(process.execPath,[resolve('node_modules/expo/bin/cli'),'export','--platform','web','--max-workers','2','--output-dir','dist'],{
  cwd:app,windowsHide:true,env:{...process.env,CI:'1',EXPO_NO_TELEMETRY:'1',EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1'}
})
const mime={'.js':'text/javascript','.html':'text/html','.webp':'image/webp','.png':'image/png','.ico':'image/x-icon'}
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,local)
    assert.equal(url.origin+'/',local)
    const file=resolve(dist,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)))
    assert.ok(file.startsWith(dist+sep))
    const bytes=await readFile(file)
    res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'})
    res.end(bytes)
  }catch{res.writeHead(404);res.end()}
})
async function test(engine){
  const browser=await engine.launch({headless:true})
  try{
    const tag=engine.name()
    const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,serviceWorkers:'block'})
    const errors=[]
    p.setDefaultTimeout(7500)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url().slice(-100))})
    await p.route('**/*',r=>r.request().url().startsWith(local)?r.continue():r.abort())
    await p.goto(local)
    let id=0
    const get=name=>p.getByTestId('crossing-'+name)
    await get('scene').waitFor()
    const box=name=>get(name).boundingBox()
    const loaded=()=>p.waitForFunction(()=>document.images.length&&[...document.images].every(i=>i.complete&&i.naturalWidth)&&
      [...document.querySelectorAll('[data-testid^="crossing-"]')].every(layer=>layer.querySelector('img')))
    const view=async(props)=>{
      await p.evaluate(props=>window.show(props),{id:++id,finish:'cedar',progress:0,width:320,...props})
      await p.getByTestId('frame-'+id).waitFor()
      await loaded()
    }
    const snap=async(name,width)=>p.screenshot({path:join(proof,tag+'-'+name+'.png'),clip:{x:0,y:0,width,height:Math.round(width*.68)}})
    const within=(value,target,tol=.06)=>assert.ok(Math.abs(value-target)<=tol,tag+' '+value+' expected '+target)
    let maxError=0
    for(const [locale,width] of [['sr',320],['en',390],['hr',430],['bs',610]]){
      await p.setViewportSize({width,height:width===320?568:840})
      for(const ratio of [.25,.4,.537,.65]){
        await view({width,reference:5*ratio,span:5,locale})
        const scene=await box('scene'),post=await box('posts'),ref=await box('reference')
        within(scene.width,width)
        within(scene.height,width*.68)
        const left=post.x+post.width/22,gap=post.width*10/11
        within(left,width*.2)
        within(ref.x,left)
        within(ref.width,gap*ratio)
        maxError=Math.max(maxError,Math.abs(ref.width-gap*ratio))
        assert.ok(ref.y>post.y+post.height)
        assert.equal(await get('ghost').count(),0)
        assert.equal(await get('scene').innerText(),'')
        assert.equal(await get('scene').evaluate(el=>getComputedStyle(el).pointerEvents),'none')
        if(ratio===.4)await snap('day-'+width,width)
      }
      for(const ghost of [0,2.5,5,5.75,12]){
        await view({width,span:5,ghost,reference:2,progress:1,finish:'jade'})
        const mark=await box('ghost')
        within(mark.x,.20*width)
        within(mark.width,Math.min(.8,.60*ghost/5)*width)
        const end=await box(ghost===12?'overflow':'end')
        within(end.y+end.height/2,width*.28)
        if(ghost===12)assert.ok(end.x+end.width<=width)
        else within(end.x+end.width/2,(.2+.6*ghost/5)*width)
        if(width===390&&[5.75,12].includes(ghost))await snap('ghost-'+ghost,width)
      }
    }
    await view({reference:2,span:0,ghost:4})
    assert.equal(await get('ghost').count()+await get('reference').count(),0)
    for(const [i,finish] of kinds.entries())for(let progress=0;progress<4;progress++){
      const width=[80,112,134,150][progress]
      await view({finish,progress,width,animate:true,compact:true})
      assert.equal(await get('scene').locator('img').count(),1)
      const f=await p.evaluate(()=>{
        const clip=document.querySelector('[data-testid=crossing-mini]'),img=clip.querySelector('img').parentElement
        return [img.getBoundingClientRect(),clip.getBoundingClientRect()].map(b=>[b.x,b.y,b.width,b.height])
      })
      within(f[0][0],-width*progress)
      within(f[0][1],-width*.68*i)
      if(progress===3)await snap(finish+'-mini',width)
    }
    await p.setViewportSize({width:430,height:870})
    for(const mode of ['calm','reduced']){
      await view({width:430,animate:true,finish:'lantern',progress:3,[mode]:true})
      within((await box('pip')).x,.765*430)
      await snap(mode,430)
      await view({width:430,animate:true,finish:'lantern',progress:3})
      within((await box('pip')).x,.765*430)
      await view({width:430,finish:'jade',progress:2})
    }
    // Record the displayed geometry at normal playback speed. The animator
    // must progress monotonically, settle its hinge, and only then move Pip.
    await p.evaluate(()=>{
      const q=id=>document.querySelector('[data-testid=crossing-'+id+']')
      const cell=node=>{
        const img=node?.querySelector('img')?.parentElement
        if(!img)return -1
        const slot=node.getBoundingClientRect(),bounds=img.getBoundingClientRect()
        return Math.round((slot.x-bounds.x)/slot.width)+4*Math.round((slot.y-bounds.y)/slot.height)
      }
      window.samples=[]
      window.before=[q('section-1'),q('section-2'),q('pip'),q('posts')].map(el=>el.querySelector('img'))
      let start
      function record(now){
        const node=q('pip'),section=q('section-3')
        if(section&&node){
          start??=now
          const i=cell(section),x=node.getBoundingClientRect().x/430
          window.samples.push({ms:Math.round(now-start),i,x,paw:cell(node),stable:window.before.every(el=>el?.isConnected&&el.complete)})
          if(x>.764||now-start>4700){window.done=true;return}
        }
        requestAnimationFrame(record)
      }
      requestAnimationFrame(record)
    })
    await view({width:430,finish:'jade',progress:3,animate:true})
    await snap('hinge',430)
    await p.waitForFunction(()=>window.samples.at(-1)?.x>.28)
    await snap('walk',430)
    await p.waitForFunction(()=>window.done)
    await snap('finish',430)
    const frames=await p.evaluate(()=>window.samples)
    await writeFile(join(proof,tag+'-frames.json'),JSON.stringify(frames))
    const moving=frames.filter(f=>f.x>.0052)
    const poseCount=new Set(moving.map(f=>f.paw)).size
    const angles=new Set(frames.map(f=>f.i).filter(i=>i>=0)).size
    assert.ok(frames.every(f=>f.stable),'earlier panels, posts and Pip stay mounted')
    assert.ok(poseCount>=9&&angles>=5,JSON.stringify({poseCount,angles}))
    assert.ok(moving.every(f=>f.i===11),'moved before landing')
    assert.ok(frames.every((f,i)=>i===0||f.x>=frames[i-1].x))
    within(frames.at(-1).x,.765,.001)
    assert.ok(moving[0].ms>350&&frames.at(-1).ms<3950)
    await view({width:430,progress:2})
    await view({width:430,progress:3,animate:true})
    await p.waitForFunction(()=>document.querySelector('[data-testid=crossing-pip]').getBoundingClientRect().x>43)
    await view({width:430,progress:3,animate:true,reduced:true})
    within((await box('pip')).x,.765*430)
    await view({width:430,progress:3,animate:true})
    within((await box('pip')).x,.765*430)
    assert.deepEqual(errors,[])
    console.log('PASS',tag,'rail error',maxError.toFixed(4),'px, 12 minis, 20 attempts, Calm + reduced,',angles,'hinge cells,',poseCount,'walk cells,',frames.at(-1).ms,'ms')
  }finally{await browser.close()}
}
try{
  await new Promise((ok,fail)=>server.once('error',fail).listen(8331,'127.0.0.1',ok))
  await Promise.all([test(chromium),test(webkit)])
}finally{server.close()}
