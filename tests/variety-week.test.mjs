import test from 'node:test'
import assert from 'node:assert/strict'
import {translate} from '../src/words.ts'
import {varietyWeek} from '../src/varietyWeek.ts'
import {ids,seedFor,dailySeed,utcDate} from '../packages/game-core/common.ts'
import {init,reward,consumeDaily} from '../packages/game-core/progress.ts'
import {seasonDates,DAY_MS,SEASON_MS} from '../packages/game-core/seasons.ts'
import {mastery,settleSeason} from '../packages/game-core/achievements.ts'
import {challenges,standing} from '../packages/game-core/mastery.ts'
import {solveLine,line} from '../packages/game-core/line.ts'
import {solveRound,perfect} from '../packages/game-core/perfect.ts'
import {top,topTurns} from '../packages/game-core/top.ts'
import {nobody} from '../packages/game-core/nobody.ts'
import {lockpick,lockpickAlphabet} from '../packages/game-core/lockpick.ts'
import {scale} from '../packages/game-core/scale.ts'
import {scalePractice} from '../packages/game-core/scalePresentation.ts'

const titles={nobody:'Nobody Said That',lockpick:'Lockpick',scale:'To Scale',touchdown:'Touchdown',
  lasso:'Lasso',line:'One Line',perfect:'Perfect',top:'Top That'}
const locales=['en','bs','hr','sr']
const {start,end}=seasonDates(Date.UTC(2027,0,1))
const week=challenges(start).find(c=>c.kind==='variety')
const tip=(save,chosen='scale',at=week.from,mode='endless')=>varietyWeek(save,chosen,mode,titles,at)
// Minimal history fixtures exercise eligibility independently of game strategy.
const entry=(game,at=week.from,score=0,mode='endless')=>({game,mode,score,day:utcDate(at),ms:20000,seed:0})

test('all subsets and selections agree with the weekly rule, preserving manual choice',()=>{
  let checks=0,eligible=0
  for(const locale of locales)for(let mask=0;mask<256;mask++){
    const played=ids.filter((_,i)=>mask&(1<<i))
    const history=played.map((g,i)=>entry(g,week.from,i,['daily','endless','duel','war'][i%4]))
    const expected=standing(week,history,undefined,'',week.from)
    const save=Object.freeze({locale,history:Object.freeze(history)})
    for(const chosen of ids){
      const t=tip(save,chosen)
      checks++
      if(expected.done||!expected.count){assert.equal(t,undefined);continue}
      eligible++
      assert.equal(t.count,expected.count)
      assert.equal(t.target,week.target)
      assert.equal(t.until,week.until)
      assert.ok(!played.includes(t.game))
      if(!played.includes(chosen))assert.equal(t.game,chosen)
      assert.deepEqual(tip(save,t.game),t)
      assert.ok(t.label.includes(t.count+'/6'))
    }
  }
  console.log({checks,eligible})
})

test('first capture is counted immediately even before mastery opens',()=>{
  const labels=['This week 1/6 · Touchdown','Ove sedmice 1/6 · Touchdown','Ovaj tjedan 1/6 · Touchdown','Ове недеље 1/6 · Тачдаун']
  for(const [i,locale] of locales.entries()){
    const fresh=init(locale)
    assert.equal(tip(fresh),undefined)
    const round=scale.generate(0,'easy',locale,'endless'),moves={guess:round.start+1}
    const input={round,moves,elapsedMs:2500}
    assert.ok(scale.validate(input))
    const score=scale.score(input)
    assert.ok(score>42)
    const save=reward(fresh,entry('scale',week.from,score))
    assert.equal(mastery(save,undefined,'',week.from).open,false)
    assert.equal(tip(save).label,labels[i])
    assert.equal(tip(save,'line').game,'line')
    console.log(locale,score,tip(save).label)
  }
})

test('rotating weeks, UTC rollover, returning saves and recorded marks',()=>{
  for(let i=0;i<8;i++){
    const at=start+i*SEASON_MS
    const v=challenges(at).find(c=>c.kind==='variety')
    const save=init()
    save.history=[entry('top',v.from),entry('top',v.from),entry('line',v.from-1),entry('scale',v.until),
      entry('nobody',v.from,101),entry('invalid',v.from)]
    assert.equal(tip(save,'top',v.from-1),undefined)
    for(const time of [v.from,v.from+DAY_MS-1,v.from+DAY_MS,v.until-1]){
      assert.equal(tip(save,'top',time).count,1)
      assert.equal(tip(save,'top',time).game,'nobody')
      for(const mode of ['daily','duel','war'])assert.equal(tip(save,'top',time,mode),undefined)
    }
    assert.equal(tip(save,'top',v.until),undefined)
    for(const c of challenges(at).filter(c=>c.scope==='week'&&c.kind!=='variety')){
      assert.equal(tip({locale:'en',history:[entry('top',c.from)]},'top',c.from),undefined)
    }
  }
  const save=init()
  save.history=ids.slice(0,6).map(g=>entry(g,week.from,100))
  assert.equal(tip(save),undefined)
  assert.equal(mastery(save,undefined,'',week.from).marks,0)
  save.history.push(...Array.from({length:30},()=>entry('scale',week.from,100)))
  save.keepsakes=settleSeason(save,{start,awards:[]},'',week.from)
  save.history=Array.from({length:512},()=>entry('scale'))
  assert.equal(mastery(save,undefined,'',week.from).list.find(x=>x.challenge.kind==='variety').done,true)
  assert.equal(tip(save),undefined)
  assert.equal(tip({locale:'en',history:[entry('scale',week.from-1)]}),undefined)
  const old=init()
  old.history=[entry('scale',week.from),entry('top',week.from-1)]
  assert.equal(tip(old,'scale',week.until-1).count,1)
})

// Two real, solved One Line paces. Substitute only the first Endless slot
// on each of five dates. Other titles use deterministic legal probes.
function season(pace,follow){
  let save=init()
  const switches=[]
  for(let day=0;day<28;day++)for(let slot=0;slot<4;slot++){
    const now=start+day*DAY_MS+3600000,date=utcDate(now)
    const suggestion=follow&&slot===1&&tip(save,'line',now)
    const game=suggestion?.game??'line',mode=slot?'endless':'daily'
    if(suggestion)switches.push(game)
    const seed=slot?seedFor('solo',day,slot,game):dailySeed(game,date)
    const plugin={line,perfect,top,nobody,lockpick,scale:scalePractice}[game]
    const b=plugin.generate(seed,slot?'easy':'medium','en',mode)
    const moves={
      line:()=>({path:solveLine(b,1000000)}),
      perfect:()=>solveRound(b),
      top:()=>({picks:[1-topTurns(b)[0].winner]}),
      nobody:()=>({answers:b.ids.map(id=>({id,text:null,ms:20000}))}),
      lockpick:()=>({guesses:Array.from({length:6},()=>Array(5).fill(lockpickAlphabet('en')[0]))}),
      scale:()=>({guess:b.start}),
    }[game]()
    const ms=game==='line'?Math.round(b.parTimeMs*pace):30000
    const input={round:b,moves,elapsedMs:ms}
    assert.ok(plugin.validate(input),game)
    if(!slot)save=consumeDaily(save,game,date)
    save=reward(save,{game,mode,day:date,seed,ms,score:plugin.score(input)})
    save.keepsakes=settleSeason(save,{start,awards:[]},'',now)
  }
  const m=mastery(save,undefined,'',end-1)
  return {rounds:save.rounds,xp:m.xp,marks:m.marks,rank:m.rank,switches}
}

test('the same five substitutions can earn one mark without increasing rank',()=>{
  for(const pace of [1.82,1.14]){
    const original=season(pace,false),tour=season(pace,true)
    console.log(pace,JSON.stringify({original,tour}))
    assert.equal(tour.rounds,112)
    assert.deepEqual(tour.switches,['perfect','top','nobody','lockpick','scale'])
    assert.equal(tour.marks,original.marks+1)
    assert.equal(tour.rank-original.rank,pace===1.82?0:1)
  }
})

test('opportunity depends on opening Play during the actual week',()=>{
  const exposure={}
  for(const path of ['specialist','mixed','returning','late','replay']){
    let save=init(),seen=0
    for(let d=0;d<28;d++){
      const now=start+d*DAY_MS
      if(path==='returning'&&d%8>=4||path==='late'&&now<week.until-DAY_MS)continue
      for(let k=0;k<4;k++){
        const game=path==='mixed'?ids[(d+2*k)%8]:'line'
        if(path!=='replay'&&tip(save,game,now))seen++
        save=reward(save,entry(game,now))
      }
    }
    exposure[path]=seen
  }
  assert.deepEqual(exposure,{specialist:27,mixed:5,returning:15,late:3,replay:0})
  const next=challenges(start+SEASON_MS).find(c=>c.kind==='variety')
  console.log('Play visits with hint',exposure,'next window',utcDate(next.from),utcDate(next.until-1))
})

if(process.env.VARIETY_URL)test('integrated Play, first capture, selection and UTC rollover',async()=>{
  const base=process.env.VARIETY_URL
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/)
  const {chromium}=await import('playwright')
  const browser=await chromium.launch()
  try{
    for(const [locale,width,height] of [['en',390,844],['hr',320,568],['bs',568,234],['sr',412,915]]){
      const ctx=await browser.newContext({locale,viewport:{width,height},hasTouch:true,isMobile:true,serviceWorkers:'block'})
      await ctx.routeWebSocket('**/*',s=>s.close())
      await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
      const p=await ctx.newPage(),id=k=>p.getByTestId(k),errors=[]
      p.on('pageerror',e=>errors.push(e.message))
      p.setDefaultTimeout(8000)
      const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
      const tap=async k=>{
        if(await id('network-notice').isVisible())await id('network-notice').tap()
        await id(k).tap()
      }
      const now=locale==='en'?week.until-60000:week.from+3600000
      if(locale==='en')await p.clock.install({time:now})
      else await p.clock.setFixedTime(now)
      await p.goto(base)
      await id('drop').waitFor({timeout:18000})
      if(locale!=='en'){
        await p.waitForFunction(()=>localStorage.getItem('witlands.journey.2'))
        await p.evaluate(l=>{
          const k='witlands.journey.2',v=JSON.parse(localStorage.getItem(k))
          v.save.locale=l
          v.save.settings.large=true
          localStorage.setItem(k,JSON.stringify(v))
        },locale)
        await p.reload()
      }
      for(const k of ['size-plus','drop','tab-Play'])await tap(k)
      await id('variety-pip').waitFor()
      const initial=await save(),expected=tip(initial,'scale',now)
      assert.equal(expected.game,'touchdown')
      assert.equal(await id('pick-scale').getAttribute('aria-pressed'),'true')
      assert.equal(await id('variety-pip').count(),1)
      assert.equal(await id('pick-touchdown').getAttribute('aria-label'),expected.hint)
      if(height>=745)assert.equal(await id('variety-tip').innerText(),expected.label)
      else assert.equal(await id('variety-tip').count(),0)
      await tap('mode-daily')
      await id('variety-pip').waitFor({state:'detached'})
      await tap('mode-endless')
      await tap('pick-touchdown')
      assert.equal(await id('pick-touchdown').getAttribute('aria-pressed'),'true')
      assert.equal(await id('variety-pip').count(),1)
      await tap('pick-lockpick')
      await p.getByRole('button',{name:translate(locale,'Switch variant'),exact:true}).tap()
      assert.equal(await id('pick-lockpick').getAttribute('aria-pressed'),'true')
      if(locale==='en')await p.clock.fastForward(65000)
      else {
        await p.clock.setFixedTime(week.until)
        await tap('pick-scale')
      }
      await id('variety-pip').waitFor({state:'detached'})
      assert.deepEqual((await save()).history,initial.history)
      assert.deepEqual(errors,[])
      console.log(width,height,expected.hint)
      await ctx.close()
    }
  }finally{await browser.close()}
})
