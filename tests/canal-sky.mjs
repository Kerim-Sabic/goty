/** Compare two local web exports with an empty, quiet guest profile. */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {chromium,webkit} from 'playwright'

const [baseline='8365',site='site1',port='8393']=process.argv.slice(2)
for(const n of [baseline,port])assert.ok(/^\d{1,5}$/.test(n)&&+n>0&&+n<65536)
assert.match(site,/^site\d+$/)
const dir=resolve('.cache/quality/amrudin/sky')
const out=join(dir,'proof-'+Date.now())
await mkdir(out,{recursive:true})
console.log('Proof',out)
const mini=await readFile('assets/crossing/mini.webp')
assert.equal(createHash('sha256').update(mini).digest('hex'),
  'c6644d1ed95b814a9e7676f25152d53668e67ad412cae07e31cb4a477b768e71','compact atlas changed')

async function run(browser,folder,width,height,before){
  const url='http://127.0.0.1:'+(before?baseline:port)+'/'
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const errors=[]
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>{
    const u=r.request().url()
    return u.startsWith(url)||u.startsWith('blob:'+url)?r.continue():r.abort()
  })
  await p.addInitScript(large=>localStorage.setItem('witlands.save.1',JSON.stringify({
    large,calm:true,haptics:false,sound:false
  })),width===320)
  const id=k=>p.getByTestId(k)
  const result={}
  async function capture(state){
    const name=state==='lantern'?'dusk':'canal'
    await p.waitForFunction(key=>{
      const i=document.querySelector('[data-testid="crossing-canal"] img')
      return i?.src.includes('/'+key+'.')&&i.naturalWidth===1500&&i.naturalHeight===1020&&
        [...document.images].every(a=>a.complete&&a.naturalWidth)
    },name)
    const img=await id('crossing-canal').locator('img').getAttribute('src')
    const src=new URL(img,url).href
    assert.ok(src.startsWith(url))
    const bytes=await (await p.request.get(src)).body()
    const current=await readFile('assets/crossing/'+name+'.webp')
    assert.equal(bytes.equals(current),!before,'expected distinct baseline and current '+name+' plate')
    const scene=id('crossing-scene')
    const prefix=join(folder,width+'-'+(before?'a':'b')+'-'+state)
    await scene.screenshot({path:prefix+'.png'})
    await p.screenshot({path:prefix+'-screen.png'})
    const rects=await p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-testid]')]
      .filter(n=>/^crossing-(scene|posts|reference|pip|canal|ghost|end|section-\d)$|^survey-(plus|minus|lock|ruler|next|reset)$|^finish-/.test(n.dataset.testid))
      .map(n=>{
        const {x,y,width,height}=n.getBoundingClientRect()
        return [n.dataset.testid,[x,y,width,height]]
      })))
    assert.ok(rects['crossing-posts'])
    if(state==='survey')assert.ok(rects['crossing-reference']&&rects['survey-lock']&&!rects['crossing-ghost'])
    else assert.ok(rects['crossing-section-2'])
    result[state]={rects,src,bytes:bytes.length}
  }
  try{
    await p.goto(url+'?expedition=survey&locale='+(width===320?'sr':'en'))
    await id('survey-lock').waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await capture('survey')
    await id('survey-lock').tap()
    await id('survey-answer').waitFor()
    await capture('locked')
    await id('survey-back').tap()
    await id('finish-jade').tap()
    await capture('jade')
    await id('finish-lantern').tap()
    await capture('lantern')
    assert.deepEqual(errors,[])
    return result
  }finally{await p.close()}
}

const local=spawn(process.execPath,['tools/host.mjs',join(dir,site),port],{windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
  await new Promise((ok,fail)=>{
    local.once('error',fail).once('exit',code=>fail(new Error('host exit '+code)))
    local.stdout.once('data',ok)
  })
  for(const engine of [chromium,webkit]){
    const folder=join(out,engine.name())
    await mkdir(folder)
    const browser=await engine.launch()
    try{
      for(const [width,height] of [[390,844],[320,568],[1366,768]]){
        const a=await run(browser,folder,width,height,true)
        const b=await run(browser,folder,width,height,false)
        await writeFile(join(folder,width+'.json'),JSON.stringify({a,b},null,2))
        let count=0
        for(const [key,val] of Object.entries(a)){
          const {['crossing-pip']:pip,...fixed}=val.rects
          const {['crossing-pip']:now,...same}=b[key].rects
          assert.deepEqual(same,fixed,engine.name()+' '+width+' '+key)
          // The walk uses a transform. Allow subpixel rounding on Pip alone.
          assert.ok(pip.every((v,i)=>Math.abs(v-now[i])<1/32),'Pip anchor moved')
          count+=Object.keys(val.rects).length
        }
        console.log('PASS',engine.name(),width,count,'rectangles, survey, lock, jade and lantern')
      }
    }finally{await browser.close()}
  }
}finally{local.kill()}
