import test from 'node:test'
import assert from 'node:assert/strict'
import {
  recallKinds,recallTitle,recallRound,recallReview,recallDuration,
  evaluateRecallTrial as score,wrapKey,beatCount
} from '../packages/game-core/recallTrial.ts'

const seeds=Array.from({length:1024},(_,i)=>i)
const taps=period=>({intervals:Array(beatCount-1).fill(period)})
const perfect=b=>{
  switch(b.kind){
    case 'duration':return {ms:b.ms}
    case 'tempo':return taps(b.period)
    case 'memory':return {cells:b.cells}
    case 'rotation':return {degrees:b.degrees}
  }
}

test('fixed vectors, four languages and canonical JSON replay',()=>{
  assert.deepEqual(recallKinds,['tempo','duration','memory','rotation'])
  assert.deepEqual(recallKinds.map(k=>recallRound(k,42)),[
    {kind:'tempo',period:820},{kind:'duration',ms:6500},{kind:'memory',cells:[1,3,4,8,11]},
    {kind:'rotation',degrees:56}
  ])
  for(const locale of ['en','bs','hr','sr']){
    const names=recallKinds.map(k=>recallTitle(k,locale))
    assert.equal(new Set(names).size,4)
    for(const name of names)assert.match(name,locale==='sr'?/^[\p{Script=Cyrillic} ]+$/u:/\S/)
  }
  for(const kind of recallKinds)for(const seed of [...seeds,-1,4294967295]){
    const b=recallRound(kind,seed)
    const move=JSON.parse(JSON.stringify(perfect(b)))
    assert.deepEqual(b,recallRound(kind,seed))
    assert.equal(score(kind,seed,move),100)
    assert.equal(recallReview(kind,seed,move).error,0)
    assert.equal(recallDuration(kind,move),kind==='tempo'?4*b.period:kind==='duration'?b.ms:0)
  }
})

test('tempo ignores starting phase and charges both drift and mean absolute jitter',()=>{
  const run=origin=>{
    const t=[0,820,1640,2460,3280].map(dt=>dt+origin)
    return {intervals:t.slice(1).map((v,i)=>v-t[i])}
  }
  assert.equal(score('tempo',42,run(100)),score('tempo',42,run(9183)))
  const jitter={intervals:[720,920,720,920]}
  assert.deepEqual(recallReview('tempo',42,jitter),
    {kind:'tempo',target:820,actual:820,error:0,jitter:100,intervals:jitter.intervals,score:78})
  assert.equal(recallDuration('tempo',jitter),3280)
  assert.equal(score('tempo',42,taps(920)),73)
  assert.equal(score('tempo',42,taps(720)),73)
  assert.equal(score('tempo',42,taps(5000)),0)
  assert.equal(recallDuration('tempo',taps(100)),400)
  const periods=new Set(seeds.map(seed=>recallRound('tempo',seed).period))
  assert.equal(periods.size,47)
  assert.equal(Math.min(...periods),440)
  assert.equal(Math.max(...periods),900)
})

test('invisible clock uses measured whole milliseconds, symmetric around varied targets',()=>{
  const goals=new Set()
  for(const seed of seeds){
    const {ms}=recallRound('duration',seed)
    goals.add(ms)
    assert.equal(score('duration',seed,{ms:ms+200}),score('duration',seed,{ms:ms-200}))
    assert.ok(score('duration',seed,{ms:ms+200})>score('duration',seed,{ms:ms+600}))
    assert.equal(recallDuration('duration',{ms:ms+333}),ms+333)
  }
  assert.equal(goals.size,51)
  assert.equal(score('duration',42,{ms:60000}),0)
  assert.equal(recallDuration('duration',{ms:60000}),60000)
})

test('memory scores spatial sets with no tap-order or speed component',()=>{
  const boards=new Set(),sizes=new Set()
  for(const seed of seeds){
    const {cells}=recallRound('memory',seed)
    boards.add(cells.join())
    sizes.add(cells.length)
    const missing=Array.from({length:12},(_,i)=>i).filter(i=>!cells.includes(i))
    let prev=101
    for(let i=0;i<=cells.length;i++){
      const m={cells:[...cells.slice(i),...missing.slice(0,i)].sort((a,b)=>a-b)}
      const r=recallReview('memory',seed,m)
      assert.equal(r.error,i)
      assert.ok(r.score<prev)
      prev=r.score
    }
    assert.equal(prev,0)
    assert.equal(score('memory',seed,{cells:cells.slice(1)}),null)
  }
  assert.deepEqual([...sizes].sort(),[4,5,6])
  assert.ok(boards.size>700)
})

test('rotation follows the short arc across north and rejects a full-turn alias',()=>{
  assert.equal(wrapKey(-1),359)
  assert.equal(wrapKey(721),1)
  for(const seed of seeds){
    const {degrees}=recallRound('rotation',seed)
    assert.ok(score('rotation',seed,{degrees:0})<100)
    for(const error of [1,17,65,90,160,180]){
      const a=recallReview('rotation',seed,{degrees:wrapKey(degrees-error)})
      assert.equal(a.error,error)
      assert.equal(a.score,score('rotation',seed,{degrees:wrapKey(degrees+error)}))
      assert.ok(Number.isInteger(a.score)&&a.score>=0&&a.score<100)
    }
  }
})

test('bad seeds, sparse, oversized and hostile inputs never score or inflate elapsed time',()=>{
  const hostile=new Proxy({},{ownKeys(){throw Error('trap')}})
  let calls=0
  const intervals=[600,600,600,600]
  Object.defineProperty(intervals,1,{get(){calls++;return 600}})
  for(const kind of recallKinds){
    for(const m of [null,undefined,42,NaN,'',[],{},hostile,{get ms(){calls++;return 800}},
      {ms:0},{ms:1.2},{ms:60001},{ms:'2000'},{ms:2,extra:1},{degrees:360},{degrees:-1},{degrees:2.5},
      {cells:[1,1,2,3,4]},{cells:[3,2,1,0,4]},{cells:[0,1,2,3,12]},
      {intervals},taps(99),taps(5001),taps(NaN),taps('500'),{intervals:[700,700,700]},
      {intervals:new Array(4)},{intervals:new Array(50000)}]){
      assert.equal(score(kind,42,m),null)
      assert.equal(recallDuration(kind,m),0)
    }
    for(const seed of [2.5,{},NaN,'1',Infinity])assert.equal(score(kind,seed,perfect(recallRound(kind,42))),null)
  }
  assert.equal(score('unknown',42,{ms:1}),null)
  assert.equal(calls,0)
})

// ---- Stream separation, playback guard and dial gesture ---------------------
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as recall from '../packages/game-core/recallTrial.ts'
import {rng,seedFor,shuffle} from '../packages/game-core/common.ts'
const {trainBeat,trainSlackMs,trainAttempts,trainRestartMs,turnStep}=recall

test('memory size has its own stream, keeps legacy cell order and deals every full row',()=>{
  const full={},lit={},pair=new Set()
  for(let s=0;s<10000;s++){
    const {cells}=recallRound('memory',s),n=cells.length
    const key=seedFor('instinct-recall-v1','memory',s)
    // The shuffle stream is the legacy one: every board is a prefix of the legacy order.
    assert.deepEqual(cells,shuffle(Array.from({length:12},(_,i)=>i),key).slice(0,n).sort((a,b)=>a-b))
    // Size is no longer the shuffle's first draw: all 3 sizes meet all 12 first swaps.
    pair.add(n+'/'+Math.floor(rng(key)()*12))
    for(const y of [0,1,2])if([0,1,2,3].every(x=>cells.includes(y*4+x)))full[n+'/'+y]=(full[n+'/'+y]??0)+1
    for(const c of cells)(lit[n]??=Array(12).fill(0))[c]++
  }
  assert.equal(pair.size,36)
  // Before the split, row size-4 was never full at that size (0 of 10000 seeds).
  for(const n of [4,5,6])for(const y of [0,1,2])assert.ok(full[n+'/'+y]>0,`size ${n} row ${y}`)
  for(const n of [4,5,6]){
    const mean=lit[n].reduce((a,b)=>a+b)/12
    for(const c of lit[n])assert.ok(Math.abs(c-mean)<mean*.1,`size ${n} cell count ${c} vs ${mean}`)
  }
})

test('tempo guard keeps near-slot beats and restarts a displaced train',()=>{
  assert.equal(trainSlackMs,20);assert.equal(trainAttempts,3)
  const {period}=recallRound('tempo',19)
  assert.equal(period,500)
  // Reviewer case: beats shown 0/90/0/90/0 ms late. The second beat already fails.
  assert.equal(trainBeat(period,[1000],1590),'restart')
  assert.equal(trainBeat(period,[1000],1500),'keep')
  assert.equal(trainBeat(period,[],Number.NaN),'restart')
  assert.equal(trainBeat(Number.NaN,[1000],1500),'restart')
  assert.equal(trainBeat(period,[0,500,1000,1500,2000],2500),'restart')
  // Gradual drift is bounded against the first beat, not only beat to beat.
  assert.equal(trainBeat(period,[0,515,1030],1545),'restart')
  // Worst accepted train over every period and every 0/slack lateness pattern:
  // copying exactly what was shown still scores at least 90.
  let floor=100
  for(let p=440;p<=900;p+=10)for(let mask=0;mask<16;mask++){
    const shown=[0]
    for(let i=1;i<beatCount;i++){
      const at=i*p+(mask>>(i-1)&1)*trainSlackMs
      if(trainBeat(p,shown,at)!=='keep')break
      shown.push(at)
    }
    if(shown.length<beatCount)continue
    const intervals=shown.slice(1).map((t,i)=>t-shown[i])
    const seed=[...Array(4096).keys()].find(s=>recallRound('tempo',s).period===p)
    floor=Math.min(floor,score('tempo',seed,{intervals}))
  }
  assert.ok(floor>=90,String(floor))
  // The displaced copy the guard now refuses scored 68 before.
  assert.equal(score('tempo',19,{intervals:[590,410,590,410]}),68)
})

test('dial gesture applies the final pointer and cancellation rolls back',()=>{
  let t={angle:40,start:null}
  t=turnStep(t,'move',90);assert.deepEqual(t,{angle:40,start:null})
  t=turnStep(t,'grant',100);assert.deepEqual(t,{angle:100,start:40})
  t=turnStep(t,'move',-10);assert.deepEqual(t,{angle:350,start:40})
  t=turnStep(t,'release',212.4);assert.deepEqual(t,{angle:212,start:null})
  t=turnStep(t,'grant',null);assert.deepEqual(t,{angle:212,start:212})
  t=turnStep(t,'move',30);t=turnStep(t,'release',null);assert.deepEqual(t,{angle:30,start:null})
  t=turnStep(t,'grant',300);t=turnStep(t,'move',310);t=turnStep(t,'terminate',null)
  assert.deepEqual(t,{angle:30,start:null})
  assert.deepEqual(turnStep(t,'terminate',99),t)
})

// In-memory React host with an injected clock: this drives the real component
// code for playback and gestures, not device timers, paint or hit testing.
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
const js=ts.transpileModule(readFileSync(new URL('../src/RecallTrial.tsx',import.meta.url),'utf8'),{
  fileName:'RecallTrial.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

// lag[k] delays the k-th clock firing, standing in for a dropped frame or a busy thread.
function mount(t,lag=[]){
  let now=1000,seq=0,fired=0
  const queue=[],cues=[]
  const clock={
    setTimeout:(fn,ms=0)=>{const id=++seq;queue.push({id,at:now+Math.max(0,ms),fn});return id},
    clearTimeout:id=>{const i=queue.findIndex(x=>x.id===id);if(i>=0)queue.splice(i,1)},
    performance:{now:()=>now},
  }
  const modules={
    react:React,'../packages/game-core/recallTrial':recall,
    'react-native':{View:'View'},
    'expo-linear-gradient':{LinearGradient:'Gradient'},
    './ui':{T:'T',Tap:'Tap',center:{},row:{},ink:'#000',
      useScreen:()=>({reduced:false,calm:false,tap:()=>cues.push(now)})},
  }
  const out={}
  Function('require','exports','setTimeout','clearTimeout','performance',js)(
    k=>modules[k]??assert.fail(k),out,clock.setTimeout,clock.clearTimeout,clock.performance)
  const root=renderer.createContainer({},1,null,false,null,'',fail,fail,fail,noop)
  const flush=()=>{renderer.flushSyncWork();renderer.flushPassiveEffects()}
  function find(predicate,node=root.current){
    if(!node)return
    if(typeof node.type==='string'&&predicate(node.memoizedProps))return node.memoizedProps
    return find(predicate,node.child)??find(predicate,node.sibling)
  }
  const get=id=>find(p=>p.testID===id)
  const submitted=[]
  function render(kind,seed,move){
    renderer.updateContainerSync(React.createElement(out.RecallTrial,{
      kind,seed,move,locale:'en',calm:false,submit:v=>submitted.push(v)}),root,null)
    flush()
    find(p=>p.onLayout).onLayout({nativeEvent:{layout:{width:360,height:640}}})
    flush()
  }
  function advance(ms){
    const until=now+ms
    for(;;){
      queue.sort((a,b)=>a.at-b.at||a.id-b.id)
      if(!queue.length||queue[0].at>until)break
      const x=queue.shift()
      now=Math.max(now,x.at)+(lag[fired++]??0)
      x.fn();flush()
    }
    now=Math.max(now,until)
  }
  const press=id=>{get(id).onPress();flush()}
  t.after(()=>{renderer.updateContainerSync(null,root,null);flush()})
  return {render,advance,press,get,find,flush,cues,queue,submitted,now:()=>now}
}

test('a train displaced 0/90/0/90/0 ms is never shown to the end and retries stop',t=>{
  const m=mount(t,Array(40).fill(0).map((_,i)=>i%2?90:0))
  m.render('tempo',19)
  m.press('recall-start')
  m.advance(60000)
  // Each attempt shows its on-time first beat, then discards the late second one.
  assert.equal(m.cues.length,trainAttempts)
  assert.equal(m.queue.length,0)
  assert.ok(m.get('recall-start'),'manual retry offered')
  assert.equal(m.get('instinct-submit'),undefined)
  assert.deepEqual(m.submitted,[])
})

test('a displaced train restarts from its first beat without catch-up',t=>{
  const m=mount(t,[0,90])
  m.render('tempo',19)
  m.press('recall-start')
  m.advance(6000)
  const [first,...train]=m.cues
  assert.equal(first,1250)
  assert.equal(train.length,beatCount)
  assert.ok(train[0]-(1250+500+90)>=trainRestartMs,'pause before the replay')
  assert.deepEqual(train.slice(1).map((x,i)=>x-train[i]),[500,500,500,500])
  assert.ok(m.get('instinct-submit'),'input after the clean train')
  for(let i=0;i<beatCount;i++){m.press('instinct-submit');m.advance(500)}
  assert.deepEqual(m.submitted,[{intervals:[500,500,500,500]}])
  assert.equal(score('tempo',19,m.submitted[0]),100)
})

test('lateness inside the slack keeps the train and its shown rhythm',t=>{
  const m=mount(t,[0,15,0,15,0])
  m.render('tempo',19)
  m.press('recall-start')
  m.advance(4000)
  assert.equal(m.cues.length,beatCount)
  assert.deepEqual(m.cues.slice(1).map((x,i)=>x-m.cues[i]),[515,485,515,485])
})

test('dial release takes the final pointer and a cancelled drag rolls back',t=>{
  const m=mount(t)
  m.render('rotation',42)
  m.press('recall-start')
  m.advance(1750)
  const dial=()=>m.find(p=>p.onResponderGrant)
  const d=dial().style.width
  const at=deg=>{const r=deg*Math.PI/180
    return {nativeEvent:{locationX:d/2+d*.4*Math.sin(r),locationY:d/2-d*.4*Math.cos(r)}}}
  const fire=(name,deg)=>{dial()[name](deg===null?{nativeEvent:{locationX:d/2,locationY:d/2}}:at(deg));m.flush()}
  fire('onResponderGrant',100);fire('onResponderMove',150);fire('onResponderRelease',200)
  fire('onResponderGrant',210);fire('onResponderMove',300);fire('onResponderTerminate',310)
  m.press('instinct-submit')
  assert.deepEqual(m.submitted,[{degrees:200}])
})
