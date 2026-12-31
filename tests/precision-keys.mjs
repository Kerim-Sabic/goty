// Navigate both practice boards and return to Play without programmatic focus.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {generatePrecision} from '../packages/game-core/precision.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const dir='.cache/quality/lead/precision/'+new URL(base).port
await mkdir(dir,{recursive:true})
for(const engine of [chromium,webkit]){
  if(process.env.ENGINE && engine.name()!==process.env.ENGINE)continue
  const browser=await engine.launch()
  const context=await browser.newContext({viewport:{width:390,height:844},locale:'en',serviceWorkers:'block'})
  const p=await context.newPage(),key=k=>p.keyboard.press(k),id=k=>p.getByTestId(k)
  const fail=[],calls=[]
  p.on('pageerror',e=>fail.push(e.message))
  await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin+'/'!==base){fail.push('external request');return route.abort()}
    if(url.pathname==='/_play' && req.method()==='POST')calls.push(req.postDataJSON().op)
    return route.continue()
  })
  const now=seed=>p.clock.setFixedTime(new Date(418*2**32+seed))
  const at=()=>p.evaluate(()=>document.activeElement?.getAttribute('data-testid')??document.activeElement?.tagName)
  const focus=async target=>{
    await id(target).waitFor()
    try{await p.waitForFunction(t=>document.activeElement?.getAttribute('data-testid')===t,target,{timeout:1700})}
    catch{assert.equal(await at(),target,'focus should move to '+target+' but reached '+await at())}
  }
  const reach=async(target,back=false)=>{
    const visited=[]
    for(let i=0;i<35;i++){
      const here=await at()
      if(here===target)return
      visited.push(here)
      await key(back?'Shift+Tab':'Tab')
    }
    assert.fail(target+' unreachable via '+visited.join(' '))
  }
  const times=async (k,n)=>{for(let i=0;i<n;i++)await key(k)}
  const shot=async name=>{
    if(name!=='play'){
      const guide=id('precision-sample-slice')
      let gold=0
      for(let i=0;i<2&&gold<4;i++){
        const bytes=await guide.screenshot()
        gold=await p.evaluate(async encoded=>{
          const img=new Image()
          img.src='data:image/png;base64,'+encoded
          await img.decode()
          const c=document.createElement('canvas'),ctx=c.getContext('2d')
          c.width=img.width
          c.height=img.height
          ctx.drawImage(img,0,0)
          const a=ctx.getImageData(0,0,c.width,c.height).data
          let n=0
          for(let k=0;k<a.length;k+=4)if(a[k]>232&&a[k+1]>158&&a[k+1]<220&&a[k+2]<88)n++
          return n
        },bytes.toString('base64'))
      }
      assert.ok(gold>3,'the gold half cut is missing from the slice review')
    }
    await p.screenshot({path:dir+'/'+engine.name()+'-keys-'+name+'.png'})
  }
  const scores=async()=>{
    await id('perfect-craft-score').waitFor()
    await focus('perfect-cta')
    const n=await id('perfect-craft-score').innerText()
    await key('Enter')
    return n
  }
  p.setDefaultTimeout(5000)
  try{
    await p.goto(base)
    await id('drop').click()
    await id('tab-Play').click()
    await id('pick-perfect').click()
    await id('precision-entry').waitFor()
    const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
    const before=await save()
    await reach('precision-entry')
    calls.length=0
    await now(9)
    await key('Enter')
    await focus('slice-pad')
    await key('Space')
    await times('ArrowRight',5)
    await key('Escape')
    await key('Space')
    await times('ArrowRight',2)
    await key('Shift+Tab')
    await reach('slice-pad')
    assert.equal(await id('perfect-craft-score').count(),0,'cancelled stroke scored')
    await times('ArrowLeft',16)
    await key('Enter')
    await times('ArrowRight',20)
    await key('Enter')
    const first=[await scores()]
    await focus('angle-pad')
    await times('Shift+ArrowLeft',12)
    await reach('perfect-cta')
    await key('Enter')
    first.push(await scores())
    assert.equal(first[1],'0')
    await focus('circle-pad')
    await key('Space')
    for(const d of ['Right','Down','Left','Up'])await times('Arrow'+d,7)
    await key('Space')
    first.push(await scores())
    await focus('precision-retry')
    const total=await id('precision-score').innerText()
    await shot('review')
    await key('Enter')
    await focus('angle-pad')
    await times('ArrowRight',2)
    await reach('perfect-cta')
    await key('Space')
    assert.equal(await scores(),'100')
    await focus('precision-retry')
    assert.match(await id('precision-latest').innerText(),/100\/100/)
    assert.equal(await id('precision-score').innerText(),total)
    for(const [i,value] of first.entries())assert.equal(await id('precision-mark-'+i).innerText(),value)
    await shot('retry')
    await reach('precision-again')
    await now(659)
    await key('Space')
    await focus('perfect-cta')
    await id('stopwatch-touch').waitFor()
    await key('Enter')
    await p.waitForFunction(()=>document.querySelector('[data-testid="stopwatch-readout"]')?.textContent.includes('•'))
    await focus('perfect-cta')
    await key('Enter')
    assert.equal(await scores(),'0')
    await focus('perfect-cta')
    await id('color-target').waitFor()
    await key('Enter')
    await focus('slider-hue')
    const t=generatePrecision(659,false).tests[1]
    for(const [k,v] of [['hue','h'],['sat','s'],['light','l']]){
      await reach('slider-'+k)
      await key('ArrowRight')
      const slider=id('slider-'+k)
      assert.equal(Number(await slider.getAttribute('aria-valuenow')),t.start[v]+(k==='hue'?3:2))
      for(const [edge,bound] of [['End','max'],['Home','min']]){
        await key(edge)
        assert.equal(await slider.getAttribute('aria-valuenow'),await slider.getAttribute('aria-value'+bound))
      }
    }
    await reach('perfect-cta')
    await key('Enter')
    await scores()
    await focus('angle-pad')
    await key('ArrowUp')
    await reach('perfect-cta')
    await key('Enter')
    await scores()
    await focus('precision-retry')
    await key('Enter')
    await focus('perfect-cta')
    await reach('precision-exit',true)
    await key('Enter')
    await focus('precision-retry')
    await reach('precision-back',true)
    await key('Enter')
    await focus('precision-entry')
    await shot('play')
    assert.deepEqual(before,await save())
    assert.deepEqual(calls.filter(op=>!['daily.status','look.set','hello','world.state'].includes(op)),[])
    assert.deepEqual(fail,[])
    console.log(engine.name(),'PASS five tasks, cancelled stroke, retry 0 to 100, original',first,total,'and return')
  }catch(e){
    console.error(engine.name(),await at(),e.message.slice(0,220))
    await p.screenshot({path:dir+'/'+engine.name()+'-keys-failure.png'}).catch(()=>{})
    throw e
  }finally{await browser.close()}
}
