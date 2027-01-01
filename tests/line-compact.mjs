// Real web guest rounds, including a deliberate unhurried traversal after par.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {line,solveLine} from '../packages/game-core/line.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8521/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Numeric loopback only')
const out='.cache/quality/amrudin/line/'+new URL(base).port+'/'+Date.now()
await mkdir(out,{recursive:true})
console.log(out)
const profiles=[
  [568,234,'easy'],[568,320,'hard'],[844,390,'medium','calm'],[550,272,'hard'],
]
const issues=[]
async function run(browser,locale,[width,height,difficulty,variant],paced){
  const name=[browser.browserType().name(),locale,width,height,variant||difficulty,paced?'paced':'touch'].join('-')
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,serviceWorkers:'block',
    reducedMotion:'reduce',viewport:{width,height}})
  const p=await ctx.newPage()
  const id=k=>p.getByTestId('line-'+k)
  p.setDefaultTimeout(10000)
  p.on('pageerror',error=>issues.push([name,error.name]))
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const shot=s=>p.screenshot({path:out+'/'+name+'-'+s+'.png'})
  const report={name}
  try{
    const round=line.generate(25,difficulty,locale,'endless',variant)
    const solution=solveLine(round),cols=round.cols
    assert.equal(solution.length,cols*cols)
    await p.goto(base+'?game=line&mode=endless&locale='+locale+'&difficulty='+difficulty+'&seed=25&large=1'+(variant?'&variant='+variant:''),{waitUntil:'domcontentloaded'})
    await id('board').locator('canvas').waitFor({timeout:18000})
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    const grid=await id('board').evaluate((board,cols)=>{
      const rect=board.querySelector('canvas').getBoundingClientRect()
      return {x:rect.x,y:rect.y,size:rect.width/cols}
    },cols)
    report.grid=grid
    async function inspect(stage){
      const measure=await p.evaluate(()=>{
        const root=document.querySelector('[data-testid=line]')
        const failures=[]
        const clipped=[]
        for(const e of root.querySelectorAll('*')){
          if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue
          const b=e.getBoundingClientRect()
          if(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1||
            b.x<-.5||b.y<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5)
            clipped.push(e.textContent)
        }
        const sizes={}
        for(const name of ['board','exit','undo','clear','clock','hint','progress']){
          const node=root.querySelector('[data-testid=line-'+name+']')
          const b=node.getBoundingClientRect()
          if(b.x<-.5||b.y<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5)failures.push(name+' outside')
          if(['exit','undo','clear'].includes(name)){
            if(b.width<44||b.height<44)failures.push(name+' too small')
            if(!node.hasAttribute('aria-disabled')&&!node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))
              failures.push(name+' covered')
          }
          sizes[name]=[b.x,b.y,b.width,b.height]
        }
        return {failures,clipped,sizes}
      })
      report[stage]=measure
      if(measure.failures.length||measure.clipped.length)issues.push([name,stage,measure.failures,measure.clipped])
    }
    const go=i=>p.touchscreen.tap(Math.round(grid.x+(i%cols+.5)*grid.size),
                                    Math.round(grid.y+(Math.floor(i/cols)+.5)*grid.size))
    const count=async n=>p.waitForFunction(n=>parseInt(document.querySelector('[data-testid=line-progress]')?.textContent,10)===n,n,{timeout:2000})
    await inspect('ready')
    if(difficulty==='easy'){
      await go(13) // seed 25 has a wall above the start
      await inspect('blocked')
      await shot('wall')
    }
    await go(solution[1]);await go(solution[2]);await count(3)
    await inspect('drawing')
    await id('undo').tap();await count(2)
    await id('clear').tap();await count(1)
    const start=await p.evaluate(()=>performance.now())
    for(let i=1;i<solution.length;i++){
      // Keep the game clock intact. Place one contact every 850 ms in the paced run.
      if(paced)await p.waitForFunction(t=>performance.now()>=t,start+850*i)
      await go(solution[i])
      if(i===solution.length-2){
        await count(i+1)
        await inspect('last')
        await shot('last')
      }
    }
    await p.getByTestId('results').waitFor()
    const {score,ms,seed,game}=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0])
    const expected=line.score({round,moves:{path:solution},elapsedMs:ms})
    report.result={ms,score,expected,par:round.parTimeMs}
    assert.equal(seed,25)
    assert.equal(game,'line')
    assert.equal(score,expected)
    if(paced)assert.ok(ms>round.parTimeMs&&score<100)
    if(variant==='calm')assert.equal(score,100)
    await p.getByText(String(score),{exact:true}).first().waitFor()
    console.log(name,ms,score)
  }catch(e){
    issues.push([name,e.message.split('\n')[0]])
    await shot('error').catch(()=>{})
  }finally{
    await writeFile(out+'/'+name+'.json',JSON.stringify(report,null,2))
    await ctx.close()
  }
}
let attempts=0
for(const driver of [chromium,webkit]){
  if(process.env.ENGINE&&process.env.ENGINE!==driver.name())continue
  const browser=await driver.launch()
  try{
    for(const [i,loc] of ['sr','hr','bs','en'].entries()){
      const scenarios=process.argv.includes('--paced')?[profiles[0]]:
        process.argv.includes('--full')?profiles:[profiles[0],profiles[1+i%3]]
      for(const scenario of scenarios){
        await run(browser,loc,scenario,process.argv.includes('--paced'))
        attempts++
      }
      if(process.argv.includes('--paced'))break
    }
  }finally{await browser.close()}
}
assert.ok(attempts)
assert.deepEqual(issues,[])
console.log('PASS',attempts,'One Line small-window rounds')
