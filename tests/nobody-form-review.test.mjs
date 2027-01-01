import test from 'node:test'
import assert from 'node:assert/strict'
import prompts from '../content/nobody/prompts.json' with {type:'json'}
import {matchNobody,nobody,nobodyResult,snapshotFromHistory,PROMPT_MS} from '../packages/game-core/nobody.ts'
import {nobodyFormsOf,resolveNobody} from '../packages/game-core/nobodyForms.ts'
import {registry} from '../server/registry.ts'

const languages=['en','bs','hr','sr']
const roster=id=>prompts.find(p=>p.id===id).answers
function noNewOffer(id,text,locale){
  const old=matchNobody(id,text,locale)
  assert.equal(resolveNobody(id,text,locale).kind,old?'accept':'reject',locale+' '+id+' '+text)
}

test('authored names and mixed-language aliases cannot supply unrelated answers',()=>{
  for(const locale of languages){
    const names=new Set(prompts.flatMap(p=>p.answers.map(a=>a[locale].split(' ')[0])))
    for(const name of locale==='en'?['Anna','Anne']:locale==='sr'?['Рами']:['Rami']){
      assert.ok(names.has(name))
      const id=locale==='en'?'elements':'zodiac_animals'
      assert.equal(resolveNobody(id,name,locale).kind,'reject')
    }
    if(locale!=='en'){
      for(const text of ['pani','poti','skilleti','пани','поти'])noNewOffer('kitchen',text,locale)
      noNewOffer('countries','usom',locale)
      assert.equal(resolveNobody('zodiac_animals','Ram',locale).kind,'accept')
    }
  }
})

test('symbols stay literal and an article needs a word boundary',()=>{
  let cases=0
  for(const a of roster('elements')){
    const symbol=a.aliases.find(s=>/^[A-Z][a-z]?$/.test(s))
    assert.ok(symbol,a.en)
    assert.equal(matchNobody('elements',symbol,'en').qid,a.qid)
    assert.deepEqual(nobodyFormsOf('elements','en',symbol),[])
    for(const prefix of ['a','a ','an','an ','the','the ']){
      noNewOffer('elements',prefix+symbol,'en')
      cases++
    }
  }
  console.log('symbol cases',cases)
  for(const text of ['aFork','a-fork','a.fork','theknives','the/pan'])noNewOffer('kitchen',text,'en')
  for(const text of ['a fork',' A  fork ','a\u00a0fork','knives','the knives'])assert.equal(resolveNobody('kitchen',text,'en').kind,'form',text)
  for(const [id,text] of [['elements','Andy'],['countries','anus'],['instruments','alute'],['capitals','Anakra'],['states','Ankansas']])noNewOffer(id,text,'en')
  assert.equal(resolveNobody('countries','the Zambia','en').kind,'choose')
  assert.equal(resolveNobody('instruments','a lute','en').kind,'choose')
})

test('offers ignore counts, confirmed names alone affect score and observation',()=>{
  const cutoff=Date.UTC(2027,0,1)
  for(const locale of languages){
    const [seed,id,text]=locale==='en'?[4,'kitchen','knives']:[6,'eu',locale==='sr'?'Немачкој':'Njemačkoj']
    const offer=resolveNobody(id,text,locale)
    assert.equal(offer.kind,'form')
    const {qid,name}=offer.options[0]
    const events=Array.from({length:200},(_,i)=>({participant:'fixture'+i,locale,prompt:id,qid,atMs:cutoff-1}))
    const snapshot=snapshotFromHistory(locale,cutoff,[...events,...events,{...events[0],participant:'late',atMs:cutoff}])
    const before=nobody.generate(seed,'easy',locale,'endless')
    const round=nobody.generate(seed,'easy',locale,'endless',snapshot)
    assert.deepEqual(resolveNobody(id,text,locale,round.day),offer)
    assert.equal(nobodyResult(round,0,text),null)
    const value=nobodyResult(round,0,name)
    assert.equal(value.sample,200)
    assert.equal(value.pick.qid,qid)
    assert.ok(value.score<nobodyResult(before,0,name).score)
    for(const ms of [0,PROMPT_MS-1,PROMPT_MS]){
      const moves={answers:[{id,text:name,ms}]}
      const attempt={round,moves,elapsedMs:PROMPT_MS}
      assert.equal(nobody.validate(attempt),ms<PROMPT_MS)
      if(ms<PROMPT_MS){
        assert.equal(nobody.score(attempt),value.score)
        assert.deepEqual(registry.nobody.answers(round,moves),[{prompt:id,qid}])
      }
    }
    const pass={answers:[{id,text:null,ms:PROMPT_MS}]}
    assert.ok(nobody.validate({round,moves:pass,elapsedMs:PROMPT_MS}))
    assert.deepEqual(registry.nobody.answers(round,pass),[])
    console.log(locale,name,nobodyResult(before,0,name).score,'->',value.score)
  }
})

test('a real conflict commits only the chosen roster identity in every mode',()=>{
  for(const locale of ['bs','hr','sr'])for(const mode of ['endless','daily','war','duel']){
    const round=nobody.generate(5,'easy',locale,mode)
    const id=round.ids[0],text=locale==='sr'?'Змаја':'zmaja'
    const choice=resolveNobody(id,text,locale)
    assert.equal(choice.kind,'choose')
    assert.deepEqual(choice.options.map(o=>o.qid),['Q7559','Q2102'])
    assert.equal(matchNobody(id,text,locale).qid,'Q2102')
    for(const option of choice.options){
      const moves={answers:round.ids.map((prompt,i)=>({id:prompt,text:i?null:option.name,ms:1000}))}
      const input={round,moves,elapsedMs:5000}
      assert.ok(nobody.validate(input))
      assert.equal(nobody.score(input),Math.round(nobodyResult(round,0,option.name).score/round.ids.length))
      assert.deepEqual(registry.nobody.answers(round,moves),[{prompt:id,qid:option.qid}])
    }
  }
})

if(process.env.NOBODY_REVIEW_URL)test('guest offers, edits, timer and Calm on integrated export',async()=>{
  const base=process.env.NOBODY_REVIEW_URL
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/)
  const {chromium}=await import('playwright')
  const browser=await chromium.launch()
  try{
    for(const [locale,seed,text,expected,calm] of [
      ['en',7,'Anna'],['en',7,'Andy'],['en',7,'an Dy'],['en',4,'a fork','Fork'],
      ['en',3,'Anakra','Ankara'],['bs',5,'Rami'],['hr',4,'pani'],['sr',5,'Рами',null,true],
      ['bs',5,'zmaja','Zmaj'],['hr',5,'zmaja','timeout'],['sr',5,'Змаја','Змај',true],
    ]){
      const ctx=await browser.newContext({viewport:{width:320,height:568},hasTouch:true,isMobile:true,serviceWorkers:'block'})
      await ctx.routeWebSocket('**/*',s=>s.close())
      await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
      const page=await ctx.newPage(),id=k=>page.getByTestId(k),errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.setDefaultTimeout(8000)
      await page.goto(base+'?game=nobody&mode=endless&difficulty=easy&large=1&seed='+seed+'&locale='+locale+(locale==='bs'?'':'&variant=day'))
      await id('answer').waitFor()
      if(calm){
        await page.evaluate(()=>{
          const k='witlands.journey.2',v=JSON.parse(localStorage.getItem(k))
          v.save.settings.calm=true
          localStorage.setItem(k,JSON.stringify(v))
        })
        await page.reload()
        await id('nobody-skip').waitFor()
      }
      const t=await page.evaluate(()=>Date.now())
      await page.clock.setFixedTime(t)
      const submit=async()=>{await id('answer').fill(text);await id('answer-submit').tap()}
      await submit()
      if(!expected){
        await id('nobody-retry-hint').waitFor()
        assert.equal(await id('nobody-offer').count(),0)
        assert.equal(await id('arena-clock').textContent(),calm?'Без сата':'0:18')
      }else{
        if(seed===5){
          await id('nobody-pick-1').waitFor()
          if(calm)await page.clock.setFixedTime(t+35000)
          else{
            await id('answer').fill('x')
            await id('nobody-retry-hint').waitFor()
            assert.equal(await id('arena-clock').textContent(),'0:18')
            await submit()
            await id('nobody-pick-0').waitFor()
          }
          if(expected==='timeout')await page.clock.setFixedTime(t+18100)
          else await id('nobody-pick-0').tap()
        }else if(seed===4)await id('nobody-yes').tap()
        await id('nobody-next').waitFor()
        if(expected!=='timeout')assert.ok((await id('arena-answer').textContent()).includes(expected))
        const round=nobody.generate(seed,'easy',locale,'endless')
        assert.equal(Number(await id('arena-score').textContent()),expected==='timeout'?0:nobodyResult(round,0,expected).score)
      }
      assert.deepEqual(errors,[])
      console.log(locale,text,expected||'rejected')
      await ctx.close()
    }
  }finally{await browser.close()}
})
