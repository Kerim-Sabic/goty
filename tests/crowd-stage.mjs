import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'
import assert from 'node:assert/strict'
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'))
const base=process.env.GAME_URL??'http://127.0.0.1:8594/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/?$/)
const root=new URL(base)
const engine=process.argv.includes('--webkit')?webkit:chromium
const out='.cache/quality/mesa/crowd-stage/'+root.port
await mkdir(out,{recursive:true})
const rows=[]
const norm=s=>s.replace(/\s+/g,' ').trim()
const hint={en:'Fewer hands, more points',sr:'Мање руку, више поена',hr:'Manje ruku, više bodova',bs:'Manje ruku, više bodova'}
const labels={en:'Score',sr:'Поени',bs:'Bodovi',hr:'Bodovi'}
function layout(keys){
 return keys.map(k=>{
   const el=document.querySelector('[data-testid="'+k+'"]')
   if(!el)return k+' absent'
   const {x,y,width:w,height:h}=el.getBoundingClientRect()
   if(x<-.5||y<-.5||x+w>innerWidth+.5||y+h>innerHeight+.5)return k+' outside viewport'
   if(['nobody-info','nobody-exit','answer','answer-submit','nobody-next'].includes(k)){
    if(w<43.9||h<43.9||!el.contains(document.elementFromPoint(x+w/2,y+h/2)))return k+' touch'
   }else if(el.scrollWidth>el.clientWidth+1)return k+' text clipped'
   return null
 }).filter(Boolean)
}
function readBar(){
 const bar=document.querySelector('[data-testid=arena-split]')
 if(!bar)return null
 const width=bar.getBoundingClientRect().width
 return [...bar.children].map(e=>Math.round(e.getBoundingClientRect().width/width*100))
}
const b=await engine.launch()
try{
 for(const [locale,width,height,day,zero,still,full] of [
  ['sr',320,568,false,false],['en',390,844,false,false],['sr',568,234,true,false],
  ['hr',320,568,true,true],['bs',390,844,true,false],['en',390,844,false,true],['sr',320,568,true,true],['en',568,234,false,false,true],
  ['en',320,568,false,false,false,true]]){
  const key=[engine.name(),locale,width,zero?'zero':full?'full':'hands'].join('-')
  const ctx=await b.newContext({locale,viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:zero||still?'reduce':'no-preference',serviceWorkers:'block'})
  try{
   const p=await ctx.newPage()
   const id=k=>p.getByTestId(k)
   const verify=async keys=>{
    const problems=await p.evaluate(layout,keys)
    assert.deepEqual(problems,[],key+' '+problems.join(', '))
   }
   const shot=s=>p.screenshot({path:out+'/'+key+'-'+s+'.png'})
   p.setDefaultTimeout(8000)
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url())
    if(u.origin!==root.origin)return r.abort()
    if(req.method()==='GET')return r.continue()
    return u.pathname==='/_play'&&['hello','sync','daily.status','look.set'].includes(req.postDataJSON().op)?r.continue():r.abort()
   })
   const round=nobody.generate(11,'medium',locale,'endless')
   const panel=nobodyPanel(round,0)
   const target=zero?0:full?100:73
   const word=panel.picks.find(v=>v.hands===target).name
   const result=nobodyResult(round,0,word)
   const hands=result.pick.hands
   await p.goto(root.href+'?game=nobody&mode=endless&seed=11&difficulty=medium&locale='+locale+(day?'&variant=day':'')+(locale!=='en'?'&large=1':''))
   await id('answer').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await p.waitForFunction(()=>[...document.images].some(e=>e.src.includes('arena')&&e.naturalWidth>0))
   await p.waitForTimeout(120)
   const always=['nobody-round','nobody-exit','nobody-info','arena-marquee','arena-clock','arena-score']
   if(!before)always.push('arena-score-label')
   assert.equal(norm(await id('arena-marquee').innerText()),norm(panel.question))
   assert.equal(await id('arena-score').innerText(),'0')
   assert.equal(await p.locator('[data-testid^=seat-], [data-testid=arena-split], [data-testid=arena-answer], [data-testid=nobody-missed]').count(),0)
   if(!before)assert.equal(await id('arena-score-label').innerText(),labels[locale])
   await shot('ask')
   if(!before){
    const rule=p.getByText(hint[locale],{exact:true})
    assert(await rule.isVisible(),key+' missing rule')
    assert(await rule.evaluate(e=>e.scrollWidth<=e.clientWidth+1),key+' cut rule')
   }
   await id('answer').tap()
   await p.keyboard.insertText(word)
   await verify([...always,'answer','answer-submit'])
   await id('answer-submit').tap()
   await id('nobody-next').waitFor()
   await p.waitForTimeout(240)
   const rising=await p.evaluate(readBar)
   await shot('rise')
   await p.waitForTimeout(850)
   await shot('reveal')
   const row={key,hands,score:result.score,visible:await id('arena-score').innerText(),seats:await p.locator('[data-testid^=seat-]').count()}
   row.rising=rising
   row.final=await p.evaluate(readBar)
   rows.push(row)
   console.log(key,hands,row.visible,rising,row.final)
   await verify([...always,'arena-answer','nobody-next','nobody-estimate'])
   assert.equal(row.seats,hands)
   assert.equal(Number(row.visible),result.score)
   assert.equal(await id('arena-clock').innerText(),'+'+result.score)
   assert.equal(norm(await id('arena-answer').innerText()),word)
   const banner=await id('arena-marquee').innerText()
   if(hands)assert.equal(parseInt(banner),hands)
   else assert.equal(banner,({en:'Nobody!',hr:'Nitko!',sr:'Нико!'})[locale])
   if(!before){
    assert.deepEqual(row.final,[hands,result.score])
    if(zero||still)assert.deepEqual(row.rising,row.final)
    else assert(row.rising[0]<=hands&&row.rising[1]===result.score)
   }
   if(!before)await verify(['arena-split'])
   await id('nobody-info').tap()
   await id('nobody-about').waitFor()
   await id('nobody-about-close').tap()
   await id('nobody-next').tap()
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history.length===1)
   const entry=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0])
   assert(entry.game==='nobody'&&entry.score===result.score&&entry.seed===11)
  }finally{await ctx.close()}
 }
}finally{await b.close()}
await writeFile(out+'/'+engine.name()+'.json',JSON.stringify(rows,null,2))
