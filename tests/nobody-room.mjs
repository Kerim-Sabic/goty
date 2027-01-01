// Guest play in a short viewport. Keyboard height itself is not emulated.
import {chromium, webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'

const base=process.env.GAME_URL||'http://127.0.0.1:8534/'
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'))
const dir='.cache/quality/amrudin/short-answer/'+new URL(base).port
await mkdir(dir,{recursive:true})
const marks=[]
const normalize=s=>s.replace(/\s+/g,' ').trim()
function boxes(ids) {
  return ids.map(id=>{
    const element=document.querySelector('[data-testid="'+id+'"]')
    if(!element)return {id,missing:true}
    const {x,y,width,height}=element.getBoundingClientRect()
    const hit=element.contains(document.elementFromPoint(x+width/2,y+height/2))
    let top=0,left=0,right=innerWidth,bottom=innerHeight
    for(let p=element;p;p=p.parentElement){
      const r=p.getBoundingClientRect(),css=getComputedStyle(p)
      if(css.overflowX!=='visible'){left=Math.max(left,r.left);right=Math.min(right,r.right)}
      if(css.overflowY!=='visible'){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom)}
    }
    const nodes=document.createTreeWalker(element,NodeFilter.SHOW_TEXT)
    const range=document.createRange()
    let n,over=0
    while((n=nodes.nextNode())){
      if(n.textContent.trim()){
        range.selectNodeContents(n)
        for(const r of range.getClientRects())if(r.width>0)over=Math.max(over,left-r.left,r.right-right,top-r.top,r.bottom-bottom)
      }
    }
    return {id,x,y,width,height,over,hit,room:[Math.min(x+width,right)-Math.max(x,left),Math.min(y+height,bottom)-Math.max(y,top)]}
  })
}

async function flight(browser,locale,width,height) {
  const seed={en:11,sr:11,bs:6,hr:12}[locale],engine=browser.browserType().name()
  const tag=[engine,locale,width,height].join('-')
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const page=await ctx.newPage(),id=k=>page.getByTestId(k)
  const row={tag,errors:[],issues:[]}
  marks.push(row)
  const frame=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))))
  page.on('pageerror',e=>row.errors.push(e.name))
  page.setDefaultTimeout(8000)
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const shot=name=>page.screenshot({path:dir+'/'+tag+'-'+name+'.png'})
  const check=(value,msg)=>{if(!value)row.issues.push(msg)}
  async function measure(name,keys) {
    await frame()
    const list=row[name]=await page.evaluate(boxes,keys)
    for(const b of list){
      if(b.missing){row.issues.push(name+' '+b.id+' missing');continue}
      if(b.over>(b.id==='arena-marquee'?2:1))row.issues.push(name+' '+b.id+' clipped')
      if(['nobody-exit','nobody-info','nobody-next','answer','answer-submit'].includes(b.id)){
        check(b.hit&&Math.min(...b.room)>=43.95,name+' '+b.id+' unreachable')
      }
    }
    return list
  }
  try {
    const round=nobody.generate(seed,'medium',locale,'endless'),panel=nobodyPanel(round,0)
    const word=panel.picks.map(p=>p.name).sort((a,b)=>b.length-a.length)[0]
    const result=nobodyResult(round,0,word)
    await page.goto(base+'?game=nobody&mode=endless&seed='+seed+'&difficulty=medium&locale='+locale+'&large=1',{waitUntil:'domcontentloaded'})
    const input=id('answer')
    await input.waitFor()
    await page.evaluate(()=>document.fonts.ready.then(()=>true))
    const count=await page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history.length)
    check(normalize(await id('arena-marquee').innerText())===normalize(panel.question),'question')
    await input.tap()
    await page.keyboard.insertText('zzzzzzzz')
    await page.keyboard.press('Enter')
    await frame()
    await page.keyboard.insertText(word)
    assert.equal(await input.inputValue(),word)
    await measure('typing',['answer','answer-submit','arena-marquee','arena-clock','nobody-info','nobody-exit',...(before?[]:['nobody-round','nobody-retry-hint'])])
    await shot('entry')
    await id('answer-submit').tap()
    const next=id('nobody-next')
    await next.waitFor()
    await page.waitForFunction(()=>document.querySelector('[data-testid=nobody-next]')?.getAttribute('aria-disabled')!=='true')
    await measure('result',['arena-marquee','arena-clock','arena-answer','arena-score','nobody-next','nobody-exit','nobody-info',...(before?[]:['nobody-round'])])
    await shot('feedback')
    if(before)return
    check(normalize(await id('arena-answer').innerText())===word,'accepted name')
    check(parseInt(await id('arena-score').innerText())===result.score,'score')
    await measure('estimate',['nobody-estimate'])
    check(await id('nobody-estimate').innerText()===({en:'Estimate',bs:'Procjena',hr:'Procjena',sr:'Процена'})[locale],'estimate label')
    const [first]=await page.evaluate(boxes,['missed-0'])
    check(first.room[1]>=20,'first example out of view')
    const accepted=row.result.find(b=>b.id==='arena-answer')
    check(first.x>=accepted.x+accepted.width-1||first.y>=accepted.y+accepted.height-1,'examples overlap answer')
    for(const [i,missed] of result.missed.entries()){
      const key='missed-'+i
      check((await id(key).innerText()).includes(missed.name),'example '+i)
      await id(key).scrollIntoViewIfNeeded()
      await measure('example'+i,[key,'arena-answer','nobody-next'])
    }
    await shot('examples')
    await id('nobody-info').tap()
    await id('nobody-sample').waitFor()
    check(!await id('nobody-weight').count(),'no prior answers expected')
    await id('nobody-sample').scrollIntoViewIfNeeded()
    await measure('details',['nobody-sample','nobody-about-close'])
    await shot('details')
    await id('nobody-about-close').tap()
    await next.tap()
    await page.waitForFunction(n=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history.length===n+1,count)
    const record=await page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0])
    row.points=record.score
    check(record.game==='nobody'&&record.seed===seed&&record.score===result.score,'history')
  }catch(e){row.failure=e.message.split('\n')[0].slice(0,120)}
  finally{
    await ctx.close()
    await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
    console.log(tag,row.points??'',row.failure||row.issues.join(', '))
  }
}
for(const engine of [chromium,webkit]) {
  if(process.env.ENGINE&&engine.name()!==process.env.ENGINE)continue
  const browser=await engine.launch()
  try {
    for(const locale of ['sr','bs','hr','en']){
      for(const [w,h] of [[568,234],[320,315]])await flight(browser,locale,w,h)
    }
    if(!before)for(const [w,h] of [[550,234],[844,390],[320,260],[320,420]])await flight(browser,'sr',w,h)
  }finally{await browser.close()}
}
assert.ok(marks.length>0)
if(marks.some(r=>r.failure||r.errors.length||!before&&r.issues.length))process.exitCode=1
