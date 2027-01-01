// Oddsea (legacy one-question edition): natural local forms in the real game. Static loopback only.
//   $env:GAME_URL='http://127.0.0.1:8577/'; node --no-warnings tests/nobody-forms-touch.mjs --before
//   $env:GAME_URL='http://127.0.0.1:<build with src/Nobody.tsx>/'; node --no-warnings tests/nobody-forms-touch.mjs --strict
// One browser at a time. ENGINE=chromium (default) or webkit.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {nobody,nobodyResult} from '../packages/game-core/nobody.ts'
import {resolveNobody} from '../packages/game-core/nobodyForms.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8577/'
if(!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)||new URL(base).href!==base)throw Error('Numeric HTTP loopback only')
const before=process.argv.includes('--before')
if(before===process.argv.includes('--strict'))throw Error('Choose --before or --strict')
const engine=process.env.ENGINE??'chromium',driver={chromium,webkit}[engine]
if(!driver)throw Error('ENGINE must be chromium or webkit')
const out='.cache/quality/claude/nobody-forms/'+new URL(base).port+'/'+(before?'before':'strict')
await mkdir(out,{recursive:true})

// Easy endless rounds open on easy[seed % 12]: 4 kitchen, 5 zodiac animals, 6 EU.
const runs=[
 {locale:'bs',seed:6,form:'Njemačkoj',size:[390,844]},
 {locale:'hr',seed:6,form:'Italijom',size:[390,844]},
 {locale:'sr',seed:6,form:'Немачкој',size:[320,568],large:true},
 {locale:'en',seed:4,form:'knives',size:[390,844]},
 {locale:'bs',seed:5,form:'zmaja',size:[320,568],large:true,choose:true},
 {locale:'hr',seed:6,form:'Njemačkoj',size:[390,844],edit:true},
 {locale:'sr',seed:6,form:'Немачкој',size:[390,844],expire:true},
]
const MATCHED={en:'Matched',bs:'Priznato',hr:'Priznato',sr:'Признато'}
const reports=[]
const browser=await driver.launch()
try{for(const run of runs)reports.push(await exercise(run))}finally{await browser.close()}
await writeFile(out+'/'+engine+'.json',JSON.stringify(reports,null,2))
for(const r of reports)console.log(r.tag,r.issues.length?r.issues:'ok',JSON.stringify(r.observed))
if(reports.some(r=>r.issues.length))process.exitCode=1

async function exercise({locale,seed,form,size:[width,height],large,choose,edit,expire}){
 const tag=[engine,locale,seed,width].join('-')+(edit?'-edit':expire?'-expire':'')
 const row={tag,form,observed:{},issues:[]}
 const check=(flag,label)=>{if(!flag)row.issues.push(label)}
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:engine==='chromium',reducedMotion:'reduce',serviceWorkers:'block'})
 const page=await ctx.newPage(),id=k=>page.getByTestId(k)
 const shot=k=>page.screenshot({path:out+'/'+tag+'-'+k+'.png'})
 const frame=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))))
 const text=async k=>(await id(k).count())?(await id(k).innerText()).replace(/\s+/g,' ').trim():null
 const history=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')??'{"save":{"history":[]}}').save.history??[])
 async function reach(k){
   const b=await id(k).boundingBox()
   const inside=b&&b.x>=0&&b.y>=0&&b.x+b.width<=width+.5&&b.y+b.height<=height+.5
   const hit=await id(k).evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})
   const clipped=await id(k).evaluate(el=>[...el.querySelectorAll('*')].some(n=>n.textContent.trim()&&n.scrollWidth>n.clientWidth+1))
   check(inside&&hit&&b.width>=44&&b.height>=44&&!clipped,k+' reach '+JSON.stringify(b))
 }
 async function type(value){
   await id('answer').tap()
   await page.keyboard.insertText(value)
   await id('answer-submit').tap()
   await frame()
 }
 const clock=async()=>{const t=await text('arena-clock');const m=/(\d+):(\d+)/.exec(t??'');return m?60*+m[1]+ +m[2]:null}
 let stage='open'
 try{
   page.setDefaultTimeout(8000)
   page.on('pageerror',e=>row.issues.push('page error '+e.message))
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
   await page.goto(base+'?game=nobody&mode=endless&difficulty=easy&seed='+seed+'&locale='+locale+(large?'&large=1':''),{waitUntil:'domcontentloaded'})
   await id('answer').waitFor({timeout:18000})
   await page.evaluate(()=>document.fonts.ready.then(()=>true))
   const round=nobody.generate(seed,'easy',locale,'endless'),prompt=round.ids[0]
   const plan=resolveNobody(prompt,form,locale,round.day)
   check(plan.kind===(choose?'choose':'form'),'core plan '+plan.kind)
   const initial=(await history()).length
   stage='first try'
   const t0=Date.now(),c0=await clock()
   await type(form)
   row.observed.afterForm={offer:await text('nobody-offer-text'),hint:await text('nobody-retry-hint'),answer:await text('arena-answer')}
   await shot('offer')
   if(before){
     // The shipped game: a miss with -2s, or for "zmaja" an accepted snake.
     if(choose)check((row.observed.afterForm.answer??'').includes(plan.options[1].name),'old build credits the typo neighbour')
     else check(!!row.observed.afterForm.hint&&!row.observed.afterForm.offer,'old build rejects the form')
     return row
   }
   const target=plan.options[0]
   if(expire){
     // The clock keeps running while the offer waits; running out is an ordinary timeout.
     stage='expire'
     const c1=await clock()
     await page.waitForTimeout(2500)
     const c2=await clock()
     row.observed.ticking=[c0,c1,c2]
     check(c2!==null&&c1!==null&&c2<c1,'clock runs during offer')
     await id('nobody-next').waitFor({timeout:22000})
     row.observed.answer=await text('arena-answer')
     row.observed.score=await text('arena-score')
     check(!row.observed.answer?.includes(target.name)&&parseInt(row.observed.score??'0',10)===0,'timeout scores zero')
     await shot('expired')
     await page.waitForFunction(()=>document.querySelector('[data-testid=nobody-next]')?.getAttribute('aria-disabled')!=='true')
     await id('nobody-next').tap()
     await page.waitForFunction(n=>(JSON.parse(localStorage.getItem('witlands.journey.2')).save.history??[]).length===n+1,initial)
     const rec=(await history())[0]
     row.observed.saved={score:rec.score}
     check(rec.score===0,'saved zero')
     return row
   }
   if(edit){
     stage='edit'
     const c1=await clock()
     await id('answer').tap()
     await page.keyboard.press('End')
     await page.keyboard.insertText('x')
     await frame()
     const c2=await clock()
     row.observed.afterEdit={offer:await text('nobody-offer-text'),hint:await text('nobody-retry-hint'),value:await id('answer').inputValue(),clock:[c1,c2]}
     check(!row.observed.afterEdit.offer&&/2s/.test(row.observed.afterEdit.hint??''),'editing counts as No')
     check(c1!==null&&c2!==null&&c1-c2>=2&&c1-c2<=3,'edit costs 2 s '+c1+'->'+c2)
     await id('answer').fill('')
     await type(form)
     await id('nobody-yes').tap()
   }else if(choose){
     check(!!row.observed.afterForm.offer&&!row.observed.afterForm.answer,'choice shown before commit')
     await reach('nobody-pick-0');await reach('nobody-pick-1')
     check((await text('nobody-pick-0'))===plan.options[0].name&&(await text('nobody-pick-1'))===plan.options[1].name,'choice labels')
     await id('nobody-pick-0').tap()
   }else{
     check(row.observed.afterForm.offer?.includes(target.name)&&!row.observed.afterForm.hint,'offer text')
     await reach('nobody-yes');await reach('nobody-no')
     stage='no'
     const c1=await clock(),waited=Date.now()
     await id('nobody-no').tap()
     await frame()
     const c2=await clock()
     row.observed.noClock={beforeSubmit:c0,atOffer:c1,afterNo:c2,msOpen:Date.now()-waited,msSinceStart:Date.now()-t0}
     check(c1!==null&&c2!==null&&c1-c2>=2&&c1-c2<=3,'no costs 2 s '+c1+'->'+c2)
     row.observed.afterNo={offer:await text('nobody-offer-text'),hint:await text('nobody-retry-hint'),value:await id('answer').inputValue()}
     check(!row.observed.afterNo.offer&&/2s/.test(row.observed.afterNo.hint??'')&&row.observed.afterNo.value==='','no counts as a miss')
     stage='yes'
     await type(form)
     await id('nobody-yes').tap()
   }
   stage='reveal'
   await id('nobody-next').waitFor()
   const expected=nobodyResult(round,0,target.name)
   row.observed.answer=await text('arena-answer')
   row.observed.score=await text('arena-score')
   check(row.observed.answer===MATCHED[locale]+' · '+target.name,'accepted name '+row.observed.answer)
   check(parseInt(row.observed.score??'',10)===expected.score,'score '+row.observed.score+' expected '+expected.score)
   await shot('reveal')
   await page.waitForFunction(()=>document.querySelector('[data-testid=nobody-next]')?.getAttribute('aria-disabled')!=='true')
   await id('nobody-next').tap()
   await page.waitForFunction(n=>(JSON.parse(localStorage.getItem('witlands.journey.2')).save.history??[]).length===n+1,initial)
   const rec=(await history())[0]
   row.observed.saved={game:rec.game,seed:rec.seed,score:rec.score}
   check(rec.game==='nobody'&&rec.seed===seed&&rec.score===expected.score,'saved score')
 }catch(e){
   row.issues.push(stage+' '+e.name+' '+(e.message??'').split('\n')[0].slice(0,140))
   await shot('failure').catch(()=>{})
 }finally{await ctx.close()}
 return row
}
