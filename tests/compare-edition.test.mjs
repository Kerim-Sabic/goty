import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as comparison from '../packages/game-core/compareEdition.ts'
import * as legacy from '../packages/game-core/top.ts'
import * as insight from '../packages/game-core/topInsight.ts'
import {catalog,families} from '../content/top/compare-v1/catalog.ts'
import {checked,reviewsDue,sources} from '../content/top/compare-v1/sources.ts'
import {distances,origins} from '../content/top/compare-v1/travel.ts'
import {greatCircleKm} from '../packages/game-core/touchdown.ts'
import places from '../content/touchdown/places.json' with {type:'json'}

const {compareEdition:game,compareCards,compareInsight,compareName,compareSource,
  compareTurns,compareValue,isCompareRound}=comparison
const locales=['en','bs','hr','sr']
const modes=['daily','endless','duel','war']
const difficulties=['easy','medium','hard']
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex')
const input=(round,picks,elapsedMs=5000)=>({round,moves:{picks},elapsedMs})
const solve=round=>compareTurns(round).map(t=>t.winner)
const lose=(picks,i)=>[...picks.slice(0,i),1-picks[i]]
const facts=new Map(Object.values(catalog).flatMap(p=>p.facts.map(f=>[f.qid,f])))

test('18 panels, five families, local labels and a traceable source for each observation',()=>{
  assert.deepEqual(families.flat().sort(),Object.keys(catalog).sort())
  assert.equal(facts.size,928)
  const cited=new Set()
  for(const p of Object.values(catalog)){
    assert.ok(p.facts.length>=20)
    assert.ok(Object.isFrozen(p.facts))
    assert.equal(new Set(p.facts.map(f=>f.mark)).size,p.facts.length)
    for(const locale of locales){
      assert.ok(p.question[locale].endsWith('?')&&p.scope[locale]&&p.detail[locale])
      assert.equal(new Set(p.facts.map(f=>compareName(f,locale))).size,p.facts.length)
    }
    for(const f of p.facts){
      assert.equal(facts.get(f.qid),f)
      assert.ok(Object.isFrozen(f))
      assert.ok(Number.isSafeInteger(f.value)&&f.value>0)
      assert.match(f.mark,/^[a-zA-Z0-9]{1,2}$/)
      for(const l of locales)assert.ok(f[l].length>0&&f[l]===f[l].trim())
      assert.match(f.sr,/[А-Яа-яЂђЉљЊњЋћЈјЏџ]/)
      const src=sources[f.source]
      assert.ok(src.publisher&&src.field&&src.url.startsWith('https://'))
      cited.add(f.source)
    }
  }
  assert.equal(cited.size,Object.keys(sources).length)
  assert.deepEqual(reviewsDue(checked),[])
  assert.deepEqual(reviewsDue('2027-07-01'),['tower'])
  assert.deepEqual(reviewsDue('2031-01-01').sort(),['census','cities','moon','planet','tower'])
  assert.throws(()=>reviewsDue('2027-02-29'))
  // Freeze the evidence, eligibility and ordering independently of copy edits.
  assert.equal(hash(Object.entries(catalog).map(([id,p])=>[id,p.unit,p.minGap,p.minPercent,
    p.facts.map(t=>[t.qid,t.value])])),'1709741c85bf65919e1d55fe1504972815712c273b111777e05eb01bf063bdcc')
})

test('known facts, reference units and independent checks on derived quantities',()=>{
  const value=(topic,name)=>catalog[topic].facts.find(f=>f.en===name).value
  for(const [subject,a,b] of [
    ['film','The Gold Rush',1925],['film','Shrek',2001],['tech','Game Boy',1989],
    ['tech','iPhone',2007],['olympics','Sarajevo',1984],['olympics','Paris',1900],
    ['nations','Switzerland',2002],['nations','Japan',1956],['residents','California',39538223],
    ['radius','Titan',2575],['radius','Mercury',2439],['protons','gold',79],
    ['tower','Empire State Building',381],['gestation','Giraffe',435],
    ['energy','Watermelon',22],['water','Watermelon',94],['water','Dried soybeans',11],
  ])assert.equal(value(subject,a),b)
  // Add DC to the 50 states to recover the published resident total.
  assert.equal(catalog.residents.facts.reduce((s,f)=>s+f.value,689545),331449281)
  let derived=0
  const point=id=>places.find(c=>c.qid===id)
  for(const [id,mark,...km] of distances){
    const city=point(id)
    assert.ok(city.source.includes(id+'#P625')&&city.statement)
    for(const [i,origin] of origins.entries()){
      const from=origin==='equator'?{lat:0,lon:city.lon}:point(origin)
      assert.equal(km[i],10*Math.round(greatCircleKm(from,city)/10))
      if(origin===id)assert.equal(km[i],0)
      else{
        const f=facts.get(origin+'-'+id)
        assert.equal(f.value,km[i])
        assert.equal(f.mark,mark)
        for(const locale of locales)assert.equal(f[locale],city.names[locale])
        derived++
      }
    }
  }
  assert.equal(derived,379)
})

test('36,000 complete runs, independent ordering, carry, upsets and progressive margins',t=>{
  const seen=new Set(),pairs=new Set(),deals=new Set(),right=Array(10).fill(0)
  const difficulty=difficulties.map(()=>Array(10).fill(0))
  const count=12000
  const agreement=[0,0,0],sameRun=[0,0,0]
  let upsets=0
  for(let seed=0;seed<count;seed++){
    let previous
    const solutions=[]
    for(const [d,level] of difficulties.entries()){
      const r=game.generate(seed,level),turns=compareTurns(r)
      assert.ok(isCompareRound(r)&&r.version==='compare-1')
      assert.equal(r.groups.length,5)
      for(const family of families)assert.equal(r.groups.filter(topic=>family.includes(topic)).length,1)
      assert.equal(new Set(r.sequence).size,15)
      assert.equal(turns.length,10)
      deals.add(r.sequence.join('|'))
      const picks=[]
      for(const [i,turn] of turns.entries()){
        const {topic,panel,winner,carry,pair,gap}=turn
        assert.equal(topic,r.groups[i>>1])
        assert.equal(panel,catalog[topic])
        assert.equal(carry,i%2?picks[i-1]:null)
        const [a,b]=pair
        assert.notEqual(a.value,b.value)
        if(topic==='capsule')assert.notEqual(a.source==='cinema',b.source==='cinema')
        assert.ok(panel.facts.includes(a)&&panel.facts.includes(b))
        const best=Number(panel.unit==='year'?a.value>b.value:a.value<b.value)
        assert.equal(winner,best)
        assert.equal(gap,Math.abs(a.value-b.value))
        assert.ok(gap>=(panel.minGap??1))
        assert.ok(gap*100>=Math.min(a.value,b.value)*(panel.minPercent??0))
        const max=Math.max(a.value,b.value)
        difficulty[d][i]+=gap/(panel.unit==='year'?100:max)
        if(i%2){
          const last=turns[i-1]
          assert.equal(pair[carry],last.pair[carry])
          assert.equal(pair[1-carry].qid,r.sequence[3*(i>>1)+2])
          assert.ok(gap<last.gap)
          if(winner!==carry)upsets++
        }else{
          assert.equal(a.qid,r.sequence[3*(i>>1)])
          assert.equal(b.qid,r.sequence[3*(i>>1)+1])
          if(previous){
            const old=previous[i]
            assert.equal(old.topic,topic)
            assert.ok(gap*(panel.unit==='year'?1:Math.max(...old.pair.map(f=>f.value)))<=
              old.gap*(panel.unit==='year'?1:max))
          }
        }
        right[i]+=best
        seen.add(a.qid);seen.add(b.qid)
        pairs.add([a.qid,b.qid].sort().join('|'))
        picks.push(best)
      }
      assert.equal(game.score(input(r,picks,600)),100)
      solutions.push(picks)
      previous=turns
    }
    // A practice level on the same seed must not be an answer key.
    for(let i=0;i<3;i++){
      const matches=solutions[i].filter((side,j)=>side===solutions[(i+1)%3][j]).length
      agreement[i]+=matches
      if(matches===10)sameRun[i]++
    }
  }
  assert.equal(seen.size,facts.size)
  assert.equal(deals.size,count*3)
  assert.ok(pairs.size>20_000)
  assert.ok(right.every(n=>Math.abs(n/(count*3)-.5)<.04))
  assert.ok(Math.abs(upsets/(count*15)-.5)<.03)
  assert.ok(agreement.every(n=>Math.abs(n/(count*10)-.5)<.025))
  assert.ok(sameRun.every(n=>n<count*.005))
  for(const row of difficulty)for(let i=2;i<10;i++)assert.ok(row[i]<row[i-2])
  for(let i=0;i<10;i++)assert.ok(difficulty[0][i]>difficulty[1][i]&&difficulty[1][i]>difficulty[2][i])
  t.diagnostic(JSON.stringify({deals:deals.size,facts:seen.size,pairs:pairs.size,right,upsets,agreement,sameRun,
    spread:difficulty.map(a=>a.map(n=>Math.round(n/count*100)))}))
})

test('locales, modes, JSON round trips, legacy pins and edition isolation',()=>{
  assert.equal(hash([24,25,26,27].map(s=>legacy.top.generate(s,'medium'))),
    'b101a224ab2b7db2f5e8ba257ccc0628ebbab8430f8fc651637a1cff3ab9fad3')
  assert.equal(hash([0,1,2,4000,-7,2000000].map(s=>game.generate(s,'medium'))),
    '3615da08a01261eb309c9a801f50e14fee51017637e42264ec0d8aeefda6f291')
  for(const seed of [-5,0,1,137,4294967295,Number.MAX_SAFE_INTEGER]){
    for(const mode of modes)for(const level of difficulties)for(const locale of locales){
      const r=game.generate(seed,level,locale,mode,undefined)
      assert.deepEqual(r.sequence,game.generate(seed,level,'en',mode).sequence)
      assert.deepEqual(r,JSON.parse(JSON.stringify(r)))
      const picks=solve(r)
      assert.equal(game.score(JSON.parse(JSON.stringify(input(r,picks)))),100)
      assert.equal(legacy.top.validate(input(r,picks)),false)
      assert.deepEqual(legacy.topCards(r,{picks}),[])
      const old=legacy.top.generate(seed,level,locale,mode)
      const oldPicks=legacy.topTurns(old).map(t=>t.winner)
      assert.equal(legacy.top.score(input(old,oldPicks)),100)
      assert.equal(game.validate(input(old,oldPicks)),false)
      assert.deepEqual(compareCards(old,{picks:oldPicks}),[])
      for(const turn of compareTurns(r)){
        assert.notEqual(...turn.pair.map(f=>compareValue(turn.panel,f.value,locale)))
        assert.ok(compareSource(turn.panel))
        const {text,tilt}=compareInsight(turn,locale)
        assert.ok(text.length>0&&tilt>=4&&tilt<=11)
        if(turn.panel.unit==='year')assert.equal(text,turn.pair.map(f=>f.value).sort((a,b)=>a-b).join(' → '))
        else assert.match(text,/[×%]$/)
      }
    }
  }
})

test('first miss is final, Atlas has exactly the seen facts, forged input fails closed',()=>{
  for(const [j,locale] of locales.entries()){
    const r=game.generate(j,'hard',locale,'duel'),turns=compareTurns(r),picks=solve(r)
    assert.equal(compareCards(r,{picks}).length,15)
    for(let i=0;i<10;i++){
      const miss=lose(picks,i)
      const played=input(r,miss,miss.length*60)
      assert.ok(game.validate(played))
      assert.equal(game.score(played),10*i)
      assert.equal(game.validate(input(r,miss,played.elapsedMs-1)),false)
      const cards=compareCards(r,{picks:miss})
      assert.deepEqual(cards.map(f=>f.id),[...new Set(turns.slice(0,i+1).flatMap(t=>t.pair.map(f=>'top-c1-'+f.qid)))])
      assert.ok(cards.every(f=>f.name&&f.description&&f.art==='games/scales'))
      for(const invalid of [picks.slice(0,i),[...miss,0]]){
        assert.equal(game.validate(input(r,invalid)),false)
        assert.deepEqual(compareCards(r,{picks:invalid}),[])
      }
    }
    for(const patch of [{edition:undefined},{edition:'compare-2'},{version:'stale'},{kind:'invalid'},
      {groups:r.groups.slice().reverse()},{groups:null},{sequence:[]},{sequence:r.sequence.slice().reverse()},
      {difficulty:'expert'},{locale:'fr'},{seed:2**54},{mode:'raid'},{seed:r.seed+1}]){
      const changed={...r,...patch}
      assert.equal(game.validate(input(changed,picks)),false)
      assert.equal(game.score(input(changed,picks)),0)
      assert.deepEqual(compareCards(changed,{picks}),[])
    }
    for(const invalid of [null,{},input(null,picks),input(r,picks,NaN),input(r,picks,Infinity),
      ...[null,'0',[],[2],[-1],['0'],[false],[null],new Array(4),[...picks,1]].map(p=>input(r,p))]){
      assert.equal(game.validate(invalid),false)
      assert.equal(game.score(invalid),0)
    }
  }
})

// Execute the actual Top TSX with an in-memory React host. These checks cover
// events, rendered props and values, not native layout, paint or real audio.
const noop=()=>{},fail=e=>{throw e},host={}
let priority=0
const renderer=reconciler({
  supportsMutation:true,isPrimaryRenderer:true,
  getRootHostContext:()=>host,getChildHostContext:()=>host,getPublicInstance:i=>i,
  createInstance:()=>({}),createTextInstance:String,
  appendInitialChild:noop,appendChild:noop,appendChildToContainer:noop,commitUpdate:noop,commitTextUpdate:noop,
  clearContainer:noop,removeChild:noop,removeChildFromContainer:noop,insertBefore:noop,insertInContainerBefore:noop,
  finalizeInitialChildren:()=>false,prepareForCommit:()=>null,resetAfterCommit:noop,detachDeletedInstance:noop,
  shouldSetTextContent:()=>false,maySuspendCommit:()=>false,
  scheduleTimeout:setTimeout,cancelTimeout:clearTimeout,noTimeout:-1,
  getCurrentUpdatePriority:()=>priority,setCurrentUpdatePriority:v=>{priority=v},resolveUpdatePriority:()=>2,
})
const js=ts.transpileModule(readFileSync(new URL('../src/Top.tsx',import.meta.url),'utf8'),{
  fileName:'Top.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

function mount(t,w,h,os){
  const page=new EventTarget(),out={},events=[],timers=new Set()
  const modules={
    react:React,'../packages/game-core/top':legacy,'../packages/game-core/compareEdition':comparison,
    '../packages/game-core/topInsight':insight,
    'react-native':{Platform:{OS:os},Image:'Image',Modal:'Modal',View:'View',Pressable:'Pressable',
      ScrollView:'ScrollView',Animated:{View:'Beam',Value:class {setValue(){} interpolate(){return 0}}}},
    'expo-linear-gradient':{LinearGradient:'Gradient'},
    './roundCues':{useRoundCues:()=>({verdict:x=>events.push(x),next:()=>events.push('next')})},
    './ui':{Tap:'Tap',T:'T',ArrowFace:'Arrow',CTA:'CTA',Pic:'Pic',IconFace:'Icon',
      useScreen:()=>({w,h,large:true,calm:true})},
  }
  const defer=(cb,ms)=>{assert.equal(ms,160);timers.add(cb);return cb}
  Function('require','exports','window','document','Date','setTimeout','clearTimeout',js)(
    k=>k.endsWith('.webp')?k:modules[k]??assert.fail(k),out,page,page,{now:()=>500},defer,cb=>timers.delete(cb))
  const root=renderer.createContainer({},1,null,false,null,'',fail,fail,fail,noop)
  const flush=()=>{renderer.flushSyncWork();renderer.flushPassiveEffects()}
  const draw=props=>{renderer.updateContainerSync(props?React.createElement(out.Top,props):null,root,null);flush()}
  const find=(id,node=root.current)=>{
    if(!node)return
    if(typeof node.type==='string'&&node.memoizedProps.testID===id)return node.memoizedProps
    return find(id,node.child)??find(id,node.sibling)
  }
  function key(key,repeat=false){
    page.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key,repeat}))
    flush()
  }
  function advance(){
    const next=find('top-next')
    next.onPress();next.onPress();flush()
    assert.equal(timers.size,1)
    for(const cb of timers)cb()
    timers.clear();flush()
  }
  t.after(()=>draw(null))
  return {draw,find,key,events,flush,advance,timers}
}

test('real component reveals only the pair, carries one value, resets at each topic and grades once',t=>{
  const visited=new Set()
  for(const [i,locale] of locales.entries()){
    const {draw,find,key,events,flush,advance}=mount(t,...(i%2?[568,240]:[320,568]),i<2?'web':'android')
    for(const seed of [0,2,3,5,6,7,9,13,21,22,137]){
      const round=game.generate(seed,'medium',locale)
      const turns=compareTurns(round),finished=[],progress=[]
      draw({round,finish:m=>finished.push(m),progress:n=>progress.push(n)})
      events.length=0
      for(const [j,turn] of turns.entries()){
        const {pair,winner,panel,carry,topic}=turn
        visited.add(topic)
        assert.equal(find('top-question').children,panel.question[locale])
        assert.equal(find('top-scope').children.replace('\n',' · '),panel.scope[locale])
        for(const id of ['top-insight','top-gap','top-feedback','top-next','top-source'])assert.equal(find(id),undefined)
        const choices=['top-left','top-right']
        for(const s of [0,1]){
          const value=compareValue(panel,pair[s].value,locale)
          assert.equal(find('top-name-'+s).children,compareName(pair[s],locale))
          assert.equal(find('top-value-'+s)?.children,s===carry?value:undefined)
          assert.equal(find(choices[s]).label,compareName(pair[s],locale)+(s===carry?' · '+value:''))
        }
        if(!j){
          find('top-info').onPress();flush()
          assert.equal(find('top-source').children,compareSource(panel))
          key('ArrowLeft')
          assert.equal(find('top-next'),undefined)
          find('top-close').onPress();flush()
          key('ArrowLeft',true)
          assert.equal(find('top-next'),undefined)
        }
        if(i<2&&j%2)key(winner?'ArrowRight':'ArrowLeft')
        else{
          const act=find(choices[winner]).onPress
          act();act();flush()
        }
        assert.equal(find('top-score').children,(j+1)*10)
        assert.ok(find('top-feedback').children.includes('+10'))
        assert.ok(find('top-gap').children.replaceAll('\u00a0',' ').includes(compareValue(panel,turn.gap,locale,true)))
        assert.equal(find('top-left'),undefined)
        for(const s of [0,1])assert.equal(find('top-value-'+s).children,compareValue(panel,pair[s].value,locale))
        if(panel.unit==='year'){
          const order=pair.map(f=>f.value)
          if(carry!==null)order.push(turns[j-1].pair[1-carry].value)
          assert.equal(find('top-date-2')!==undefined,order.length===3)
          assert.deepEqual(order.sort((a,b)=>a-b).map(String),order.map((_,i)=>find('top-date-'+i).children[1].props.children))
        }else{
          assert.equal(find('top-insight').children,compareInsight(turn,locale).text)
          for(const s of [0,1]){
            const peak=panel.unit==='g'?100:pair[winner].value
            assert.equal(find('top-bar-'+s).style.width,(100*pair[s].value/peak)+'%')
          }
        }
        advance()
      }
      assert.deepEqual(progress,[1,2,3,4,5,6,7,8,9,10])
      assert.deepEqual(finished,[{picks:solve(round)}])
      assert.equal(events.filter(x=>x==='next').length,10)
      assert.equal(events.filter(x=>x==='good-hit').length,9)
      assert.equal(events.filter(x=>x==='great-hit').length,1)
    }
  }
  assert.deepEqual([...visited].sort(),Object.keys(catalog).sort())
})

test('same-seed edition switch clears the pending advance, legacy reveal stays intact, first miss ends',t=>{
  const {draw,find,key,events,flush,timers,advance}=mount(t,390,844,'web')
  const old=legacy.top.generate(24,'medium'),round=game.generate(24,'medium')
  const finished=[],finish=m=>finished.push(m)
  draw({round:old,finish})
  const turn=legacy.topTurns(old)[0]
  key(turn.winner?'ArrowRight':'ArrowLeft')
  assert.equal(find('top-insight').children,insight.topInsight(old.kind,turn,'en').text)
  key('Enter')
  assert.equal(timers.size,1)
  draw({round,finish})
  assert.equal(timers.size,0)
  assert.equal(find('top-score').children,0)
  const miss=lose(solve(round),0)
  find(miss[0]?'top-right':'top-left').onPress();flush()
  assert.equal(find('top-feedback').children,'Missed')
  assert.equal(events.at(-1),'miss')
  assert.equal(find('top-next').label,'See result')
  advance()
  assert.deepEqual(finished,[{picks:miss}])
})
