import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as reflection from '../packages/game-core/reflectionTrial.ts'
import {skillPoints} from '../packages/game-core/instinct.ts'
import {seedFor} from '../packages/game-core/common.ts'
const {reflectionRound:round,reflectionAnswer:answer,evaluateReflectionTrial:score,
 reflectPoint:reflect,reflectionPosition:pos,reflectionTitle}=reflection
const at=(x,y)=>({x,y})
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
test('known horizontal, vertical, diagonal and offset oblique mirrors',()=>{
 for(const [origin,normal,expected] of [
  [at(0,10),at(0,2),at(3,16)],[at(1,2),at(-4,0),at(-1,4)],
  [at(0,0),at(1,-1),at(4,3)],[at(2,2),at(1,2),at(1,0)]
 ])assert.deepEqual(reflect(at(3,4),{origin,normal}),expected)
 for(const l of ['en','bs','hr','sr'])assert.ok(reflectionTitle(l))
})
test('stable optimum, strict JSON moves and score limits',()=>{
 let read=false
 for(const m of [{get x(){read=true;return 2},y:0},null,[],0,'',{},at(1,-1),at(1001,3),at(0,501),
  at(1.5,2),at('2',3),at(0,NaN),at(Infinity,10),{x:0,y:0,z:1},Object.create(at(1,2))])
  assert.equal(score(0,m),null)
 assert.equal(read,false)
 assert.equal(score(NaN,at(0,0)),null)
 for(const seed of [-1,0,42,4294967295]){
  const p=answer(seed)
  assert.deepEqual(round(seed),round(seed))
  assert.equal(score(seed,JSON.parse(JSON.stringify(p))),100)
  assert.equal(score(seed,at(p.x+4,p.y)),100)
  assert.ok(score(seed,at(p.x+5,p.y))<100)
  assert.equal(score(seed,at(p.x>500?0:1000,0)),0)
 }
})
test('opposite orientation, perpendicular bisectors, bounds and strategy comparison',()=>{
 const N=4096,stats={},bins=new Set(),quadrants=new Set()
 for(let i=0;i<N;i++){
  const seed=seedFor('reflection-check',i)
  const {mirror,source,target,stars,image,start}=round(seed)
  const {origin:o,normal:n}=mirror
  assert.ok(Math.abs(Math.hypot(n.x,n.y)-1)<1e-10)
  assert.ok(dist(source,target)>=220)
  assert.ok(dist(source,start)>150)
  const angle=Math.atan2(n.x,-n.y)*180/Math.PI
  bins.add(Math.floor(((angle+180)%180)/15))
  quadrants.add((target.x>500?2:0)+(target.y>250?1:0))
  const cross=([a,b,c])=>(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y)
  assert.ok(cross(stars)*cross(image)<0)
  for(let j=0;j<stars.length;j++){
   const a=stars[j],b=image[j]
   for(const p of [a,b])assert.ok(p.x>22&&p.x<978&&p.y>22&&p.y<478)
   assert.ok(dist(reflect(b,mirror),a)<1e-8)
   assert.ok(Math.abs((a.x+b.x-2*o.x)*n.x+(a.y+b.y-2*o.y)*n.y)<1e-8)
   assert.ok(Math.abs((a.x-b.x)*n.y-(a.y-b.y)*n.x)<1e-8)
   assert.ok(dist(a,b)>100)
  }
  // Independent construction via a tangent and any point along the mirror.
  const t=at(-n.y,n.x),u=at(o.x+127*t.x,o.y+127*t.y)
  const d=(source.x-u.x)*t.x+(source.y-u.y)*t.y
  const x=u.x+d*t.x,y=u.y+d*t.y
  assert.deepEqual(pos(2*x-source.x,2*y-source.y),target)
  for(const [name,move] of Object.entries({
   center:at(500,250),start,half:at(source.x<500?750:250,250),
   vertical:at(1000-source.x,source.y),foot:pos(x,y),
   approximate:pos(2*x-source.x+20,2*y-source.y-15),
   fine:pos(Math.round(target.x/5)*5,Math.round(target.y/5)*5)
  })){
   const raw=score(seed,move)
   assert.ok(Number.isInteger(raw)&&raw>=0&&raw<=100)
   const s=stats[name]??={sum:0,clear:0}
   const v=skillPoints(raw)
   s.sum+=v
   s.clear+=Number(v>=42)
  }
 }
 assert.equal(quadrants.size,4)
 assert.equal(bins.size,12)
 for(const [key,v] of Object.entries(stats)){
  console.log(key,'mean',v.sum/N,'at least 42',v.clear,'/',N)
  if(key==='fine')assert.equal(v.sum/N,100)
  else if(key==='approximate')assert.ok(v.sum/N>75)
  else assert.ok(v.sum/N<25&&v.clear<N*.25,key)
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
const js=ts.transpileModule(readFileSync(new URL('../src/ReflectionTrial.tsx',import.meta.url),'utf8'),{
  fileName:'ReflectionTrial.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

function mount(t,os='web'){
  const modules={
    react:React,'../packages/game-core/reflectionTrial':reflection,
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
  function render(seed,move,locale='en'){
    renderer.updateContainerSync(React.createElement(out.ReflectionTrial,{
      seed,move,locale,calm:true,submit:v=>submitted.push(v)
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




test('scaled web input, interruption and repeat submit',t=>{
 const {render,get,flush,layout,page,submitted}=mount(t)
 render(42)
 layout(320,522)
 const event=(name,x,y,id=1)=>{
  get('instinct-board')[name]({nativeEvent:{pointerId:id,button:0,clientX:10+x/5,clientY:22+y/5},
   currentTarget:{getBoundingClientRect:()=>({left:10,top:22,width:200,height:100})}})
  flush()
 }
 event('onPointerDown',100,100)
 event('onPointerMove',200,130)
 assert.ok(get('instinct-submit').disabled)
 get('instinct-submit').onPress()
 event('onPointerUp',310,160)
 // Drag from a satellite without snapping the centre to that finger.
 event('onPointerDown',345,170)
 event('onPointerMove',400,260)
 event('onPointerUp',405,280)
 for(const reason of ['onPointerCancel','blur','multi','rotate']){
  event('onPointerDown',700,250)
  if(reason==='blur')page.dispatchEvent(new Event('blur'))
  else if(reason==='multi')event('onPointerDown',350,120,2)
  else if(reason==='rotate')layout(568,204)
  else event(reason,200,300)
  flush()
  event('onPointerUp',200,300)
 }
 get('reflection-fine').onPress()
 flush()
 get('reflection-up').onPress()
 flush()
 const key=new Event('keydown',{cancelable:true})
 Object.defineProperty(key,'key',{value:'ArrowRight'})
 page.dispatchEvent(key)
 flush()
 assert.ok(key.defaultPrevented)
 const press=get('instinct-submit').onPress
 press();press()
 assert.deepEqual(submitted,[at(375,265)])
})
test('native tap, discarded drag and post-answer readout in both aspect ratios',t=>{
 const {render,get,flush,layout,submitted,find}=mount(t,'ios')
 for(const [i,l] of ['en','bs','hr','sr'].entries()){
  render(i,undefined,l)
  layout(320,522)
  const board=()=>get('instinct-board')
  const touch=(key,x,y,count=1)=>{
   const scale=board().style.width/1000
   board()[key]({nativeEvent:{identifier:2,locationX:x*scale,locationY:y*scale,touches:Array(count)}})
   flush()
  }
  assert.equal(board().style.width,304)
  assert.ok(find((p,type)=>type==='Path'))
  const {x,y}=answer(i)
  touch('onResponderGrant',x,y)
  touch('onResponderRelease',x,y,0)
  touch('onResponderGrant',20,20)
  touch('onResponderMove',30,40)
  touch('onResponderTerminate',30,40)
  touch('onResponderRelease',99,99,0)
  get('instinct-submit').onPress()
  assert.deepEqual(submitted[i],at(x,y))
  render(i,submitted[i],l)
  layout(568,150)
  assert.equal(get('instinct-submit'),undefined)
  assert.ok(get('reflection-review'))
  assert.equal(board().style.height,138)
  assert.equal(board().onResponderGrant,undefined)
 }
})
