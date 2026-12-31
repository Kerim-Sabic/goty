// node tests/sky-cycle.mjs [loopback-port] [chromium|webkit]
import { chromium, webkit } from 'playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const port = process.argv[2] || '8372', baseline = port === '8362'
const engine = {chromium,webkit}[process.argv[3] || 'chromium']
assert.ok(engine && /^[1-9]\d{0,4}$/.test(port) && Number(port)<=65535,'Expected a numeric loopback port and chromium or webkit')
const url = 'http://127.0.0.1:'+port+'/'
const captures = '.cache/quality/amrudin/horizon/'
const root = captures+port+'/'+engine.name()
const realms = ['cloudbreak','petalreach','meridian','emberfall','frostveil','sunken-crown']
const phases = ['dawn','noon','golden','night'], hours = [6,12,18,22]
const browser = await engine.launch(), errors = [], results = []
await mkdir(root,{recursive:true})

async function start(width,height,calm,reduced,large=false) {
  const p = await browser.newPage({locale:'en',timezoneId:'UTC',viewport:{width,height},
    reducedMotion:reduced?'reduce':'no-preference',hasTouch:width<=430,isMobile:width<=430})
  p.setDefaultTimeout(8500)
  p.on('pageerror',err=>errors.push(String(err)))
  await p.addInitScript(({calm})=>{
    localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,attempts:1,best:70,
      haptics:false,sound:false,calm}))
  },{calm})
  const id = s=>p.getByTestId(s)
  const date = h=>Date.UTC(2026,11,31,h)
  if(!baseline) await p.clock.install({time:date(6)})
  async function jump(index) {
    const hour = hours[index]
    if (baseline || !index) {
      if (baseline) await p.clock.setFixedTime(date(hour))
      await p.goto(url+(large?'?large=1':''))
      await id('map').waitFor()
      const close = p.getByRole('button',{name:'Close replay'})
      if (index) await close.waitFor({timeout:2000}).catch(()=>{})
      if (await close.isVisible()) await close.click()
    } else {
      await p.clock.fastForward(date(hour)-date(hours[index-1]))
    }
    await p.locator('[data-testid^="sky-"][data-testid$="-'+phases[index]+'"]').first().waitFor()
  }
  async function choose(name,phase) {
    const sky = id('sky-'+name+'-'+phase)
    for(let i=0;i<6 && !await sky.count();i++) {
      const old = await id('realm-title').innerText()
      if (width<=430) await id('next-realm').tap()
      else await id('next-realm').click()
      await p.waitForFunction(old=>document.querySelector('[data-testid="realm-title"]').innerText!==old,old)
    }
    await sky.waitFor()
    await p.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all([...document.images].map(i=>i.decode().catch(()=>null)))
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    })
    return sky
  }
  return {p,id,jump,choose}
}

async function series(width,height,calm,reduced) {
  const {p,id,jump,choose} = await start(width,height,calm,reduced,width===320)
  const wide = width>900
  for (const [i,phase] of phases.entries()) {
    await jump(i)
    for (const name of realms) {
      const sky = await choose(name,phase)
      const box = await sky.boundingBox(), board = await id('playfield').boundingBox()
      assert.ok(Math.abs(box.width-board.width)<1 && box.height>=height-1)
      assert.equal((await id('realm-title').innerText()).toLowerCase().replace(' ','-'),name)
      assert.equal(await sky.evaluate(el=>getComputedStyle(el).pointerEvents),'none')
      assert.ok((await id('tab-Play').boundingBox()).y<height)
      if(!baseline && wide) await id('wide-'+name+'-'+phase).waitFor()
      if (!baseline) {
        assert.equal(await p.locator('[data-testid^="horizon-"]').count(),1)
        const clip = id('horizon-'+phase)
        const source = await clip.locator('img').evaluate(img=>[img.src,img.naturalWidth])
        assert.ok(source[1]>0)
        if (phase==='night') assert.ok(source[0].includes(name==='frostveil'?'realm/sky/frostveil':'horizon/'+name))
        if(wide) assert.ok(await id('wide-'+name+'-'+phase).locator('img').evaluateAll((xs,n)=>xs.some(x=>x.src.includes('wings-'+n)&&x.naturalWidth>0),name))
        if(name==='petalreach' && i===0) {
          const pose = ()=>id('sky-flight').evaluate(el=>getComputedStyle(el).transform)
          const still=await pose()
          await p.clock.fastForward(1400)
          assert.equal(await pose(),still)
        }
      }
      const plots = await p.locator('[data-testid^="plot-"]').evaluateAll(els=>els.map(e=>{
        const {x,y,width,height} = e.getBoundingClientRect()
        return [x,y,width,height].map(Math.round)
      }))
      assert.ok(plots.length>0)
      const file = [width,phase,name].join('-')+'.png'
      await p.screenshot({path:root+'/'+file})
      results.push({width,phase,name,file,box,plots})
    }
    console.log(width,phase,'6/6')
  }
  await p.close()
  const sheet = await browser.newPage({viewport:{width:wide?1460:984,height:600}})
  let html='<style>body{background:#0a1730;margin:6px;color:white;font:12px system-ui}section{display:flex;gap:2px}img{width:'+(wide?238:160)+'px}</style>'
  for(const phase of phases){
    html+='<div>'+phase+'</div><section>'
    for(const r of results.filter(r=>r.width===width&&r.phase===phase))
      html+='<img src="data:image/png;base64,'+(await readFile(root+'/'+r.file)).toString('base64')+'">'
    html+='</section>'
  }
  await sheet.setContent(html)
  await sheet.screenshot({path:root+'/'+width+'.png',fullPage:true})
  await sheet.close()
}

async function motion() {
  const {p,id,jump,choose}=await start(390,844,false,false)
  await jump(0)
  await choose('petalreach','dawn')
  const pose=()=>id('sky-flight').evaluate(el=>getComputedStyle(el).transform)
  const from=await pose()
  await p.clock.fastForward(1250)
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)))
  const to=await pose()
  assert.notEqual(from,to,'flight did not move')
  for(const [index,phase] of phases.entries()){
    if(!index)continue
    await jump(index)
    const previous = id('horizon-'+phases[index-1])
    await id('horizon-'+phase).locator('img').evaluate(im=>im.decode())
    const opacity=await previous.evaluate(el=>new Promise(resolve=>{
      function sample(){
        const k=Number(getComputedStyle(el.parentElement).opacity)
        if(k>0 && k<.8)resolve(k)
        else if(!el.isConnected)resolve(0)
        else requestAnimationFrame(sample)
      }
      sample()
    }))
    assert.ok(opacity>0 && opacity<1)
    await p.screenshot({path:root+'/into-'+phase+'.png'})
    await previous.waitFor({state:'detached'})
    console.log('transition',phase,opacity)
  }
  await p.screenshot({path:root+'/settled.png'})
  for(const [width,height,name] of [[430,932,'cloudbreak'],[844,390,'frostveil'],[360,800,'meridian']]){
    await p.setViewportSize({width,height})
    await p.waitForFunction(width=>Math.abs(document.querySelector('[data-testid=playfield]').getBoundingClientRect().width-width)<1,width)
    console.log('resize',width)
    await choose(name,'night')
    await p.screenshot({path:root+'/fit-'+width+'.png'})
  }
  await p.clock.fastForward(8*3600000)
  await id('sky-meridian-dawn').waitFor()
  await id('horizon-night').waitFor({state:'detached'})
  console.log('flight',from,to,'and dawn return')
  await p.close()
}

try {
 if (process.argv[4]!=='motion') {
  await series(320,568,true,false)
  await series(1440,900,false,true)
  await writeFile(root+'/states.json',JSON.stringify(results))
  if(!baseline){
    const original=await readFile(captures+'8362/'+engine.name()+'/states.json','utf8').catch(err=>{
      if (err.code!=='ENOENT' || port==='8372') throw err
      console.log('No 8362 capture on this machine, skipping baseline comparison only')
    })
    if(original){
      assert.deepEqual(results,JSON.parse(original),'baseline layout drift')
      console.log('Unchanged target rectangles',results.reduce((sum,r)=>sum+r.plots.length,0))
    }
  }
 }
  if(!baseline)await motion()
  assert.deepEqual(errors,[])
  console.log('PASS',engine.name(),results.length ? results.length+' screens' : 'motion')
} finally {await browser.close()}
