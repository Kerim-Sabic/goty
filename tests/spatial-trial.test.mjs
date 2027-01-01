import test from 'node:test'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as spatial from '../packages/game-core/spatialTrial.ts'
import {seedFor,clamp} from '../packages/game-core/common.ts'
import {trialScore} from '../packages/game-core/instinct.ts'
import assert from 'node:assert/strict'
import {
  spatialKinds,spatialTitle,spatialBoard,spatialTarget,evaluateSpatialTrial as score,
  flightPoint,landingY,splitPoint,projectSplit,areaCenter,spatialStart,spatialStep
} from '../packages/game-core/spatialTrial.ts'

const seeds=Array.from({length:512},(_,i)=>i)
const mid={x:500,y:250}
const nearest=n=>Math.round(n/5)*5

test('contracts, titles, fixed vectors and JSON replay',()=>{
  assert.deepEqual(spatialKinds,['count','landing','split','center'])
  assert.deepEqual(spatialKinds.map(k=>spatialTarget(spatialBoard(k,42))),
    [{value:12},{value:520},{value:250},{x:797,y:185}])
  for(const locale of ['en','bs','hr','sr']){
    const titles=spatialKinds.map(k=>spatialTitle(k,locale))
    assert.equal(new Set(titles).size,4)
    for(const t of titles)assert.match(t,locale==='sr'?/^[\p{Script=Cyrillic} ]+$/u:/\S/)
  }
  for(const k of spatialKinds)for(const seed of [...seeds,-1,4294967295]){
    const b=spatialBoard(k,seed)
    const t=JSON.parse(JSON.stringify(spatialTarget(b)))
    assert.equal(score(k,seed,t),100)
    assert.deepEqual(b,spatialBoard(k,seed))
    if(k==='count')continue
    const origin=spatialStart(b,seed),step=spatialStep(b,seed)
    const keyboard=k==='center'?{x:nearest(t.x),y:nearest(t.y)}:
      {value:origin.value+step*Math.round((t.value-origin.value)/step)}
    assert.equal(score(k,seed,keyboard),100)
    const neutral=k==='center'?mid:{value:k==='split'?projectSplit(b,mid):500}
    assert.ok(score(k,seed,neutral)<100)
    let prev=100
    for(let d=1;d<=400;d+=7){
      const x='value' in t?t.value:t.x
      const shifted=x+(x>500?-d:d)
      const v=score(k,seed,k==='center'?{x:shifted,y:t.y}:{value:shifted})
      assert.ok(Number.isInteger(v)&&v>=0&&v<=prev)
      prev=v
    }
    assert.equal(prev,0)
  }
})

test('reject malformed moves without calling getters or accepting coercions',()=>{
  const hostile=new Proxy({},{ownKeys(){throw Error('trap')}})
  let calls=0
  for(const k of spatialKinds){
    for(const v of [null,undefined,NaN,true,7,'3',[],{},hostile,{value:0.2},{value:Infinity},
      {value:'4'},{value:1001},{value:2,extra:1},{get value(){calls++;return 7}},
      {x:0,y:-1},{x:0,y:501},{x:1001,y:0},{x:3,y:2.5},{x:4,y:1,z:3}])
      assert.equal(score(k,0,v),null)
    for(const seed of [1.5,Infinity,NaN,{},'2'])assert.equal(score(k,seed,spatialTarget(spatialBoard(k,0))),null)
  }
  assert.equal(score('count',1,{value:0}),null)
  assert.equal(score('count',1,{value:31}),null)
  assert.equal(score('other',2,{value:1}),null)
  assert.equal(calls,0)
})

test('glints have safe margins and remain distinct before grouping',()=>{
  const counts=new Set()
  for(const seed of seeds){
    const {stars}=spatialBoard('count',seed)
    counts.add(stars.length)
    assert.ok(stars.length>=7&&stars.length<=24)
    assert.equal(score('count',seed,{value:stars.length-1}),87)
    for(const [i,p] of stars.entries()){
      assert.ok(p.x>=30&&p.x<=970&&p.y>=30&&p.y<=470)
      for(const q of stars.slice(i+1))assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>=60)
    }
  }
  assert.equal(counts.size,18)
})

test('both directions, varied gravity, airborne disappearance and exact first contact',()=>{
  const gravity=new Set(),direction=new Set()
  for(const seed of seeds){
    const b=spatialBoard('landing',seed)
    direction.add(Math.sign(b.vx))
    gravity.add(b.g)
    const end=flightPoint(b,b.time)
    assert.ok(Math.abs(end.y-landingY)<1e-8&&end.x>50&&end.x<950)
    assert.ok(flightPoint(b,b.time-.001).y<landingY)
    assert.ok(flightPoint(b,-b.vy/b.g).y>30)
    assert.ok(b.time*b.visible>.4&&b.visible<.75)
    assert.ok(Math.abs(end.x-flightPoint(b,b.time*b.visible).x)>45)
    assert.equal(Math.round(end.x),spatialTarget(b).value)
  }
  assert.equal(direction.size,2)
  assert.ok(gravity.size>250)
})

test('oblique projections measure from gold and clamp beyond both tips',()=>{
  const fractions=new Set(),slopes=new Set()
  for(const seed of seeds){
    const b=spatialBoard('split',seed)
    fractions.add(b.num/b.den)
    slopes.add(Math.sign(b.end.y-b.start.y))
    const t=1000*b.num/b.den
    for(const v of [-100,0,t,1000,1200]){
      const p=splitPoint(b,v)
      p.x+=(b.end.y-b.start.y)*.1
      p.y-=(b.end.x-b.start.x)*.1
      assert.equal(projectSplit(b,p),Math.max(0,Math.min(1000,Math.round(v))))
    }
  }
  assert.equal(fractions.size,7)
  assert.equal(slopes.size,2)
})

test('uniform area centroid, both windings, circle and polygon extents',()=>{
  const triangle=[{x:0,y:0},{x:4,y:0},{x:12,y:0},{x:0,y:6}]
  for(const v of [triangle,triangle.slice().reverse()])assert.deepEqual(areaCenter(v),{x:4,y:2})
  const sizes=new Set()
  for(const seed of seeds){
    const b=spatialBoard('center',seed)
    sizes.add(b.outline.length)
    if(!b.outline.length)assert.deepEqual(spatialTarget(b),b.origin)
    for(const p of b.outline)assert.ok(p.x>20&&p.x<980&&p.y>20&&p.y<480)
  }
  assert.equal(sizes.size,6)
})

test('fixed button recipes, half-board guesses and doubled travel stay weak',()=>{
  const runs=3000
  const stats={}
  function record(key,t,move){
    const points=trialScore(t,move)
    assert.notEqual(points,null)
    const s=stats[key]??={sum:0,clear:0,perfect:0}
    s.sum+=points
    s.clear+=Number(points>=42)
    s.perfect+=Number(points===100)
  }
  for(const kind of ['split','center','landing'])for(let i=0;i<runs;i++){
    const seed=seedFor('hold',kind,i),t={kind,seed},b=spatialBoard(kind,seed)
    if(kind==='split'){
      const steps=Math.round(200*b.num/b.den)
      const step=spatialStep(b,seed)
      assert.ok(step>=3&&step<=7)
      record('split',t,{value:clamp(spatialStart(b,seed).value+(steps-100)*step,0,1000)})
      record('fromStop',t,{value:clamp(steps*step,0,1000)})
    }else if(kind==='center'){
      record('half',t,{x:b.origin.x<500?295:705,y:250})
    }else{
      const x=b.start.x
      record('side',t,{value:x<500?370:630})
      record('double',t,{value:clamp(Math.round(2*flightPoint(b,b.time*b.visible).x-x),0,1000)})
    }
  }
  // Final points after the Instinct curve, including its 42-point benchmark.
  for(const [name,s] of Object.entries(stats)){
    const mean=s.sum/runs
    assert.ok(mean<({split:25,fromStop:42,half:28,side:35,double:60})[name],name+' '+mean)
    assert.ok(s.clear<runs*({split:.25,fromStop:.42,half:.30,side:.33,double:.57})[name],name)
    assert.ok(s.perfect<runs*(name==='fromStop' ? .25 : .05))
  }
})

const noop=()=>{},fail=e=>{throw e},host={}
let priority=0
const renderer=reconciler({
  supportsMutation:true,isPrimaryRenderer:true,
  getRootHostContext:()=>host,getChildHostContext:()=>host,getPublicInstance:i=>i,
  createInstance:()=>new EventTarget(),createTextInstance:String,
  appendInitialChild:noop,appendChild:noop,appendChildToContainer:noop,commitUpdate:noop,commitTextUpdate:noop,
  clearContainer:noop,removeChild:noop,removeChildFromContainer:noop,insertBefore:noop,insertInContainerBefore:noop,
  finalizeInitialChildren:()=>false,prepareForCommit:()=>null,resetAfterCommit:noop,detachDeletedInstance:noop,
  shouldSetTextContent:()=>false,maySuspendCommit:()=>false,
  scheduleTimeout:setTimeout,cancelTimeout:clearTimeout,noTimeout:-1,
  getCurrentUpdatePriority:()=>priority,setCurrentUpdatePriority:v=>{priority=v},resolveUpdatePriority:()=>2,
})
// Load only this TSX module, in memory, with the same core as the checks above.
const js=ts.transpileModule(readFileSync(new URL('../src/SpatialTrial.tsx',import.meta.url),'utf8'),{
  fileName:'SpatialTrial.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

function mount(t,os='web'){
  const modules={
    react:React,'../packages/game-core/spatialTrial':spatial,'../packages/game-core/common':{clamp},
    'react-native':{Platform:{OS:os},AppState:{addEventListener:()=>({remove:noop})},View:'View',TextInput:'TextInput'},
    '@shopify/react-native-skia':{Canvas:'Canvas',Group:'Group',Path:'Path'},
    'expo-linear-gradient':{LinearGradient:'Gradient'},
    './ui':{Tap:'Tap',T:'T',useScreen:()=>({large:true})},
  }
  const page=new EventTarget(),out={}
  Function('require','exports','window','document',js)(k=>modules[k]??assert.fail(k),out,page,page)
  const root=renderer.createContainer({},1,null,false,null,'',fail,fail,fail,noop)
  function flush(){renderer.flushSyncWork();renderer.flushPassiveEffects()}
  function find(predicate,node=root.current){
    if(!node)return
    if(typeof node.type==='string'&&predicate(node.memoizedProps,node.type))return node.memoizedProps
    return find(predicate,node.child)??find(predicate,node.sibling)
  }
  const get=id=>find(p=>p.testID===id)
  const submitted=[]
  function render(kind,seed,move,locale='en'){
    renderer.updateContainerSync(React.createElement(out.SpatialTrial,{
      kind,seed,move,locale,calm:true,submit:v=>submitted.push(v)
    }),root,null)
    flush()
  }
  function layout(width,height){
    find(p=>p.onLayout).onLayout({nativeEvent:{layout:{width,height}}})
    flush()
  }
  t.after(()=>{renderer.updateContainerSync(null,root,null);flush()})
  return {render,layout,get,find,flush,page,submitted}
}


test('web uses the release sample in CSS bounds and discards interrupted previews',t=>{
  const {render,layout,get,flush,page,submitted}=mount(t)
  render('center',42)
  layout(320,500)
  const event=(key,x,id=1)=>{
    get('instinct-board')[key]({nativeEvent:{button:0,clientX:10+x,clientY:58,pointerId:id},
      currentTarget:{getBoundingClientRect:()=>({left:10,top:8,width:200,height:100})}})
    flush()
  }
  event('onPointerDown',18)
  event('onPointerMove',38)
  assert.ok(get('instinct-submit').disabled)
  event('onPointerUp',110)
  assert.equal(get('instinct-submit').disabled,false)
  event('onPointerDown',145)
  event('onPointerCancel',160)
  event('onPointerUp',190)
  event('onPointerDown',80)
  page.dispatchEvent(new Event('blur'))
  flush()
  event('onPointerUp',180)
  event('onPointerDown',12)
  event('onPointerDown',160,2)
  event('onPointerUp',160,2)
  event('onPointerUp',52)
  get('spatial-step').onPress()
  flush()
  get('spatial-up').onPress()
  flush()
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[{x:550,y:200}])
})

test('native split projects release, cancels on termination and protects the mark on rotation',t=>{
  const {render,layout,get,flush,submitted}=mount(t,'ios')
  render('split',0)
  layout(320,500)
  const b=spatialBoard('split',0)
  const event=(key,v)=>{
    const p=splitPoint(b,v)
    get('instinct-board')[key]({nativeEvent:{identifier:1,locationX:p.x*.304,locationY:p.y*.304,touches:[{}]}})
    flush()
  }
  event('onResponderGrant',100)
  event('onResponderMove',200)
  event('onResponderRelease',250)
  event('onResponderGrant',680)
  event('onResponderTerminate',780)
  event('onResponderGrant',860)
  layout(568,180)
  event('onResponderRelease',800)
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[{value:250}])
})

test('split starts independently and advances by accessible coarse and fine steps',t=>{
  const {render,layout,get,flush,submitted}=mount(t)
  render('split',13)
  layout(568,180)
  assert.ok(get('instinct-submit').disabled)
  for(const id of ['spatial-forward','spatial-minus','instinct-submit','instinct-submit']){
    get(id).onPress()
    flush()
  }
  const b=spatialBoard('split',13)
  assert.deepEqual(submitted,[{value:spatialStart(b,13).value+9*spatialStep(b,13)}])
})
