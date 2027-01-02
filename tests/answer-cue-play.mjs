// Start the private host with npm run playtest, then pass its port here.
// One real timeout after an Epic find, a pulse, a manual pass, two input methods.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'

const [port,only='both',stamp='dive-2']=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port)&&+port<65536)
assert(['chromium','webkit','both'].includes(only))
const root='http://127.0.0.1:'+port+'/'
assert(['dive-1','dive-2'].includes(stamp))
const [first,fourth,fifth]=stamp==='dive-2'?[85,100,100]:[84,96,84]
const total=first+fourth+fifth
const kitchen=root+'?game=nobody&mode=endless&difficulty=easy&seed=96&edition=discovery-1&variant='+stamp+'&locale=en'

for(const engine of [chromium,webkit]){
 if(only!=='both'&&only!==engine.name())continue
 const browser=await engine.launch()
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.routeWebSocket('**/*',ws=>{errors.push('socket');ws.close()})
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin+'/'===root||u.protocol==='data:'||u.protocol==='blob:')return route.continue()
    errors.push('Blocked '+u.protocol)
    return route.abort()
  })
  const id=k=>page.getByTestId(k)
  const tap=key=>page.locator('[data-testid="'+key+'"]:not([aria-disabled=true])').tap()
  async function rotate(width,height){
    await id('answer').waitFor()
    await page.setViewportSize({width,height})
    // WebKit can dispatch the tap at the old position before React applies
    // visualViewport.resize. Check the real scene before sending new input.
    await page.waitForFunction(([w,h])=>{
      const r=document.querySelector('[data-testid=oddsea]')?.getBoundingClientRect()
      return !!r&&Math.abs(r.width-w)<1&&Math.abs(r.height-h)<1
    },[width,height],{timeout:1500})
  }
  async function at(m){
    await page.waitForFunction(v=>document.querySelector('[data-testid="odd-depth"]')?.textContent===v,m+' m')
  }
  async function locked(n,points,m){
    await id('rare-points').waitFor()
    assert.equal(await id('rare-points').innerText(),String(points))
    assert.equal(await id('nobody-round').innerText(),n+' / 5')
    for(const k of ['answer','answer-submit','rare-beat','rare-bank','rare-compare','encore-open'])assert.equal(await id(k).count(),0,k)
    await at(m)
  }
  await page.goto(kitchen+'&solo=1')
  await id('answer').waitFor({timeout:16000})
  assert.equal(await page.locator('meta[name="witlands-local"]').count(),0)
  await at(0)
  assert.equal(await id('arena-marquee').innerText(),'Name a kitchen tool, appliance or vessel.')
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-testid=arena-art] img')).filter(i=>i.naturalWidth).length>=4)
  await tap('odd-sonar')
  await tap('rare-hint')
  const cue=await id('rare-cue').innerText()
  await tap('rare-hint')
  assert.notEqual(await id('rare-cue').innerText(),cue)
  await id('answer').fill('cezve')
  await id('answer').press('Enter')
  await locked(1,first,first)
  await tap('odd-others')
  await id('discovery-note').waitFor()
  await tap('odd-close')
  await locked(1,first,first)
  await tap('nobody-next')
  await id('arena-clock').waitFor()
  const started=Date.now()
  await id('rare-points').waitFor({timeout:24000})
  assert.ok(Date.now()-started>=18800,'full second prompt')
  await locked(2,0,first)
  assert.equal(await id('arena-answer').innerText(),'Time’s up')
  await tap('nobody-next')
  await rotate(568,285)
  await tap('nobody-skip')
  await locked(3,0,first)
  assert.equal(await id('arena-answer').innerText(),'Passed')
  await tap('nobody-next')
  await id('answer').fill('Palau')
  await tap('answer-submit')
  await locked(4,fourth,first+fourth)
  await tap('nobody-next')
  await rotate(320,568)
  await id('answer').fill('anise')
  await tap('answer-submit')
  await locked(5,fifth,total)
  await tap('nobody-next')
  await id('odd-total').waitFor()
  assert.equal(await id('odd-total').innerText(),total+' m')
  assert.equal(await id('result-score').innerText(),String(Math.round(total/5)))
  assert.deepEqual(errors,[])
  console.log(engine.name(),stamp,first+' m → timeout → skip → '+(first+fourth)+' m → '+total+' m, '+Math.round(total/5)+'/100')
  await page.close()
 }finally{await browser.close()}
}
