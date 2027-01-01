import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as circle from '../packages/game-core/circleTrial.ts'
import {clamp} from '../packages/game-core/common.ts'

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
// Load only this TSX module, in memory, with the real scoring core.
const js=ts.transpileModule(readFileSync(new URL('../src/CircleTrial.tsx',import.meta.url),'utf8'),{
  fileName:'CircleTrial.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

function mount(t,os='web'){
  const modules={
    react:React,'../packages/game-core/circleTrial':circle,'../packages/game-core/common':{clamp},
    'react-native':{Platform:{OS:os},AppState:{addEventListener:()=>({remove:noop})},View:'View',TextInput:'TextInput'},
    '@shopify/react-native-skia':{Canvas:'Canvas',Group:'Group',Path:'Path'},
    'expo-linear-gradient':{LinearGradient:'Gradient'},
    './Motion':{useTimeline:()=>1},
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
    renderer.updateContainerSync(React.createElement(out.CircleTrial,{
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




function pointer({get,flush}){
  return (phase,x,y,id=1,extra={})=>{
    get('instinct-board')['onPointer'+phase]({
      nativeEvent:{button:0,clientX:12+x*.2,clientY:9+y*.2,pointerId:id,...extra},
      currentTarget:{getBoundingClientRect:()=>({left:12,top:9,width:200,height:200})},
    })
    flush()
  }
}
test('freehand keeps a complete loop across interrupted redraws and reveals only after Lock',t=>{
  const ui=mount(t)
  const {render,layout,get,flush,find,page,submitted}=ui
  const event=pointer(ui),seed=42
  render(seed)
  layout(320,500)
  assert(get('instinct-board').style.width>=300)
  assert(get('instinct-submit').disabled)
  const target=()=>find((p,type)=>type==='path'&&p.d.includes('A'))
  const {center,radius}=circle.circleRound(seed)
  const trace=Array.from({length:65},(_,i)=>({
    x:center.x+radius*Math.cos(i*Math.PI/32),y:center.y+radius*Math.sin(i*Math.PI/32)
  }))
  trace.forEach(({x,y},i)=>{
    event(i===0?'Down':i===64?'Up':'Move',x,y)
    if(i===63)get('instinct-submit').onPress()
  })
  assert.equal(submitted.length,0)
  assert(!target()&&!get('circle-proof'))
  assert(!get('instinct-submit').disabled)
  for(const stop of [
    ()=>event('Cancel',350,700),
    ()=>page.dispatchEvent(new Event('blur')),
    ()=>event('Down',400,200,2),
    ()=>layout(568,180),
  ]){
    event('Down',100,100)
    event('Move',100,400)
    assert(get('instinct-submit').disabled)
    stop()
    flush()
    event('Up',400,300)
  }
  get('instinct-submit').onPress()
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[circle.circleMove(trace)])
  assert.equal(circle.circleMetrics(seed,submitted[0]).accuracy,100)
  render(seed,submitted[0])
  layout(568,124)
  assert(target()&&get('circle-proof'))
  assert(!get('instinct-submit')&&!get('instinct-board').onPointerDown)
})

test('point placement mixes taps and keys without automatic closure, with undo and independent reset',t=>{
  const ui=mount(t)
  const {render,layout,get,flush,submitted}=ui
  const event=pointer(ui)
  render(12,undefined,'sr')
  layout(568,180)
  const press=id=>{get(id).onPress();flush()}
  const key=(key,shiftKey=false,repeat=false)=>{
    get('instinct-board').onKeyDownCapture({key,shiftKey,repeat,preventDefault:noop,stopPropagation:noop})
    flush()
  }
  press('circle-mode')
  assert.equal(get('instinct-board').tabIndex,0)
  event('Down',100,100)
  event('Up',130,150)
  key('ArrowDown',true)
  key('Enter')
  key('Enter',false,true)
  assert(get('instinct-submit').disabled)
  key('ArrowRight')
  press('circle-place')
  assert(!get('instinct-submit').disabled)
  press('circle-undo')
  assert(get('instinct-submit').disabled)
  key('ArrowUp')
  key(' ')
  press('circle-mode')
  assert(get('instinct-submit').disabled)
  press('circle-mode')
  press('instinct-submit')
  assert.deepEqual(submitted,[{path:[{x:130,y:150},{x:130,y:200},{x:140,y:190}]}])
  render(13,undefined,'hr')
  layout(320,500)
  assert(!get('circle-place'))
  event('Down',40,40)
  event('Move',100,100,1,{getCoalescedEvents:()=>[{clientX:22,clientY:21}]})
  event('Up',200,200)
  assert(!get('instinct-submit').disabled)
  press('circle-reset')
  assert(get('instinct-submit').disabled)
})
test('high-rate coalesced samples preserve the endpoint within the replay budget',t=>{
  const ui=mount(t)
  ui.render(55)
  ui.layout(320,500)
  const event=pointer(ui)
  event('Down',900,500)
  event('Move',899,490,1,{getCoalescedEvents:()=>Array.from({length:1800},(_,i)=>({
    clientX:112+80*Math.cos(i*Math.PI/900),clientY:109+80*Math.sin(i*Math.PI/900),
  }))})
  event('Up',903,497)
  ui.get('instinct-submit').onPress()
  const {path}=ui.submitted[0]
  assert.equal(path.length,128)
  assert.deepEqual(path.at(-1),{x:903,y:497})
})
test('native releases use the last sample and termination preserves saved ink',t=>{
  const {render,layout,get,flush,submitted,find}=mount(t,'ios')
  render(7,undefined,'bs')
  layout(320,500)
  const touch=(phase,x,y)=>{
    get('instinct-board')['onResponder'+phase]({nativeEvent:{
      locationX:x,locationY:y,identifier:1,touches:[{}]
    }})
    flush()
  }
  const w=get('instinct-board').style.width
  touch('Grant',0,0)
  touch('Move',w/2,w)
  touch('Release',w,0)
  touch('Grant',30,100)
  touch('Move',40,70)
  touch('Terminate',50,80)
  touch('Release',60,30)
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[{path:[{x:0,y:0},{x:500,y:1000},{x:1000,y:0}]}])
  render(7,submitted[0],'bs')
  layout(320,444)
  assert(find((p,type)=>type==='Path'&&p.path.includes('A')))
})
