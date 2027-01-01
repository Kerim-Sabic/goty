// Keep all four rows and the current stakes visible together. Tap at viewport
// coordinates, since locator actions will bring even a buried button into view.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {lasso,lassoView} from '../packages/game-core/lasso.ts'

const url=process.env.GAME_URL??'http://127.0.0.1:8542/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)&&new URL(url).href===url)
const before=process.argv.includes('--before')
assert(before!==process.argv.includes('--strict'),'Choose --before or --strict')
const out='.cache/quality/amrudin/lasso-short/'+new URL(url).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})
const rows=[]
async function run(browser,engine,[width,height,locale,seed,difficulty]){
  const tag=[engine,locale,width,height].join('-')
  const rec={tag,issues:[],steps:[]}
  rows.push(rec)
  const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block'})
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===url?r.continue():r.abort())
  const page=await ctx.newPage()
  page.setDefaultTimeout(7000)
  page.on('pageerror',e=>rec.issues.push(e.name))
  const id=k=>page.getByTestId(k)
  const tile=n=>'tile-'+n
  const shot=step=>page.screenshot({path:out+'/'+tag+'-'+step+'.png'})
  const settle=()=>page.waitForFunction(()=>{
    const nodes=[...document.querySelectorAll('[data-testid^=tile-]')]
    const rects=nodes.map(e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]}).join()
    window.same=rects===window.rects?window.same+1:0
    window.rects=rects
    return nodes.length===16&&window.same>=7
  })
  const inspect=async stage=>{
    const data=await page.evaluate(()=>{
      const ids=['lasso-ropes','lasso-status','lasso-speed','lasso-pull','lasso-drop','lasso-score','lasso-continue','lasso-worth','lasso-speed-rule']
      const nodes=[...document.querySelectorAll('[data-testid^=tile-],'+ids.map(key=>'[data-testid='+key+']').join(','))]
      const hidden=[],small=[],clipped=[]
      const tiles=[]
      for(const el of nodes){
        const key=el.dataset.testid,{x,y,width:w,height:h}=el.getBoundingClientRect()
        if(y<-.5||x<-.5||x+w>innerWidth+.5||y+h>innerHeight+.5)hidden.push(key)
        if(el.getAttribute('role')==='button'&&Math.min(w,h)<43.9)small.push(key)
        for(const e of [el,...el.querySelectorAll('div')]){
          if(e.childElementCount||!e.textContent)continue
          if(e.scrollHeight-e.clientHeight>1||e.scrollWidth-e.clientWidth>1)clipped.push(key)
        }
        if(key.startsWith('tile-'))tiles.push([x,y,w,h])
      }
      return {hidden,small,clipped,tile:tiles[0],visible:16-hidden.filter(k=>k.startsWith('tile-')).length}
    })
    rec.steps.push({stage,...data})
    if(!before)for(const k of ['hidden','small','clipped'])if(data[k].length)rec.issues.push(stage+' '+k+' '+data[k].join())
  }
  const tap=async key=>{
    const {x,y,width:w,height:h}=await id(key).boundingBox()
    const cx=Math.round(x+w/2),cy=Math.round(y+h/2)
    assert(await id(key).evaluate((el,[x,y])=>el.contains(document.elementFromPoint(x,y)),[cx,cy]),key+' obscured')
    await page.touchscreen.tap(cx,cy)
  }
  try{
    const variant=locale==='hr'?'calm':undefined
    const round=lasso.generate(seed,difficulty,locale,'endless',variant)
    await page.goto(url+'?game=lasso&mode=endless&locale='+locale+'&large=1&seed='+seed+'&difficulty='+difficulty+(variant?'&variant=calm':''),{waitUntil:'domcontentloaded'})
    await id(tile(15)).waitFor({timeout:20000})
    await page.evaluate(()=>document.fonts.ready.then(()=>true))
    await settle()
    assert.deepEqual(await page.locator('[data-testid^="tile-"]').evaluateAll(els=>els.map(e=>e.getAttribute('aria-label'))),round.words)
    await inspect('deal')
    await shot('deal')
    if(before)return
    await tap(tile(15))
    await tap('lasso-drop')
    assert.equal(await id(tile(15)).getAttribute('aria-pressed'),'false')
    const groups=round.groups.map(g=>g.members)
    const pulls=[[...groups[0].slice(0,3),groups[1][0]],...groups]
    const life=()=>id('lasso-ropes').getAttribute('aria-label')
    const full=await life()
    for(const [i,pick] of pulls.entries()){
      for(const n of pick)await tap(tile(n))
      assert.equal(await id('lasso-pull').isEnabled(),true)
      if(i===0)await shot('picked')
      await tap('lasso-pull')
      if(i===4)break
      await page.waitForFunction(([i,first,free])=>{
        const get=n=>document.querySelector('[data-testid=tile-'+n+']')
        return (i?get(first)?.getAttribute('aria-hidden')==='true':!document.querySelector('[data-testid^=tile-][aria-pressed=true]'))&&get(free)?.getAttribute('aria-disabled')!=='true'
      },[i,pick[0],groups[i][0]])
      await settle()
      assert.notEqual(await life(),full)
      await inspect('pull'+i)
      if(i===0||i===3)await shot('pull'+i)
    }
    await id('lasso-score').waitFor()
    if(!round.timed)await id('lasso-continue').waitFor()
    await inspect('solved')
    await shot('solved')
    if(!round.timed)await tap('lasso-continue')
    await id('results').waitFor()
    const result=await page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0])
    const expected=lasso.score({round,moves:{pulls},elapsedMs:result.ms})
    rec.verdict={score:result.score,expected}
    assert.equal(result.game,'lasso')
    assert.equal(result.seed,seed)
    assert.equal(lassoView(round,pulls)?.mistakes,1)
    assert.equal(result.score,expected)
    await shot('results')
  }catch(e){
    rec.issues.push(e.message.slice(0,120))
    await shot('failed').catch(()=>{})
  }finally{
    console.log(tag,rec.steps[0]?.visible,rec.steps[0]?.tile.slice(2),rec.verdict,rec.issues.join(' '))
    await writeFile(out+'/'+tag+'.json',JSON.stringify(rec,null,2))
    await ctx.close()
  }
}
for(const driver of [chromium,webkit]){
  const browser=await driver.launch()
  try{
    for(const profile of [[568,234,'sr',194,'easy'],[568,320,'en',109,'easy'],[550,234,'hr',23,'hard'],[844,390,'bs',84,'medium']]){
      await run(browser,driver.name(),profile)
    }
  }finally{await browser.close()}
}
assert(rows.length===8&&rows.every(r=>!r.issues.length&&(!before||r.steps[0].hidden.includes('lasso-pull'))))
