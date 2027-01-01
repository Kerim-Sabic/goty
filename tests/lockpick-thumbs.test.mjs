import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as core from '../packages/game-core/lockpick.ts'
import * as clues from '../packages/game-core/lockpickClues.ts'

// The two-point gap between C and B is narrower than combined hit slop.
const boxes={'key-a':[50,410],'key-b':[82,460],'key-c':[50,460]}
const noop=()=>{},fail=e=>{throw e},host={}
let priority=0
const renderer=reconciler({
  supportsMutation:true,isPrimaryRenderer:true,
  getRootHostContext:()=>host,getChildHostContext:()=>host,getPublicInstance:i=>i,
  createInstance:(_,p)=>Object.assign(new EventTarget(),{
    contains:target=>target===p.testID,
    measure:callback=>callback(0,0,30,46,...(boxes[p.testID]??[200,510])),
    getBoundingClientRect:()=>({left:0,right:50,top:0,bottom:50})
  }),createTextInstance:String,
  appendInitialChild:noop,appendChild:noop,appendChildToContainer:noop,commitUpdate:noop,commitTextUpdate:noop,
  clearContainer:noop,removeChild:noop,removeChildFromContainer:noop,insertBefore:noop,insertInContainerBefore:noop,
  finalizeInitialChildren:()=>false,prepareForCommit:()=>null,resetAfterCommit:noop,detachDeletedInstance:noop,
  shouldSetTextContent:()=>false,maySuspendCommit:()=>false,
  scheduleTimeout:setTimeout,cancelTimeout:clearTimeout,noTimeout:-1,
  getCurrentUpdatePriority:()=>priority,setCurrentUpdatePriority:v=>{priority=v},resolveUpdatePriority:()=>2,
})
// Load only this TSX module, in memory, with the same core as the checks above.
const js=ts.transpileModule(readFileSync(new URL('../src/Lockpick.tsx',import.meta.url),'utf8'),{
  fileName:'Lockpick.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

function mount(t,os='android'){
  const Animated={View:'View',Image:'Image',Text:'Text',spring:()=>({start:noop}),
    Value:class {setValue(){} interpolate(){return 0}}}
  const modules={
    react:React,'../packages/game-core/lockpick':core,'../packages/game-core/lockpickClues':clues,
    'react-native':{Platform:{OS:os},Animated,View:'View',Text:'Text',Image:'Image',TextInput:'TextInput',
      Pressable:'Pressable',Keyboard:{addListener:()=>({remove:noop})},AccessibilityInfo:{announceForAccessibility:noop}},
    'expo-linear-gradient':{LinearGradient:'Gradient'},'./sound':{fx:noop},'./art':{art:{}},
    './Chrome':{Back:'Back'},'./Mark':{Mark:'Mark'},'./PuzzleCount':{PuzzleCount:'PuzzleCount'},
    './ui':{...Object.fromEntries('CastingFace CTA Tap IconFace Pic Sky T'.split(' ').map(k=>[k,k])),
      useScreen:()=>({w:360,h:760,reduced:true,tap:noop})}
  }
  const page=new EventTarget(),out={}
  Function('require','exports','window','document',js)(k=>modules[k]??assert.fail(k),out,page,page)
  const root=renderer.createContainer({},1,null,false,null,'',fail,fail,fail,noop)
  function flush(){renderer.flushSyncWork();renderer.flushPassiveEffects()}
  function find(predicate,node=root.current){
    if(!node)return
    if(typeof node.type==='string'&&predicate(node.memoizedProps,node.type,node.stateNode))return node.memoizedProps
    return find(predicate,node.child)??find(predicate,node.sibling)
  }
  const get=id=>find(p=>p.testID===id)
  const round=core.lockpick.generate(7,'easy','en','endless')
  function render(){
    renderer.updateContainerSync(React.createElement(out.Lockpick,{round,locale:'en',mode:'endless',exit:noop,finish:noop}),root,null)
    flush()
  }
  render()
  t.after(()=>{renderer.updateContainerSync(null,root,null);flush()})
  const key=l=>get('key-'+l)
  const letters=()=>{
    flush()
    return Array.from({length:5},(_,i)=>get('dial-0-'+i).accessibilityLabel.match(/: ([A-Z])$/)?.[1]??'').join('')
  }
  function host(id){
    let element
    find((p,_,node)=>{if(p.testID===id){element=node;return true}})
    return element
  }
  function layout(spacing=32){
    const rows=[]
    find(p=>{if(p.pointerEvents==='box-none'&&p.onLayout)rows.push(p)})
    const place=(p,x,y,width=30)=>p.onLayout({nativeEvent:{layout:{x,y,width,height:46}}})
    place(rows[1],16,50,300)
    place(rows[2],32,100,280)
    place(key('a'),64,0)
    place(key('c'),48,0)
    place(key('b'),48+spacing,0)
  }
  if(os!=='web')layout()
  // Android bubbles each changed contact through the original key and grid.
  const grid=()=>find(p=>p.onTouchStart&&p.onTouchEnd&&!p.testID)
  function pad(first='a'){
    return {...grid(),onTouchStart(e){
      key(first).onTouchStart({...e,target:11,currentTarget:11})
      grid().onTouchStart({...e,target:11,currentTarget:22})
    }}
  }
  return {key,letters,host,grid,pad,erase:()=>get('lockpick-erase'),
    rotate(){modules['./ui'].useScreen=()=>({w:760,h:360,reduced:true,tap:noop});render();layout(64)}}
}

const a={identifier:0,pageX:55,pageY:430,locationX:5,locationY:20}
const b={identifier:9,pageX:95,pageY:475,locationX:45,locationY:65}
const touch=(changed,...touches)=>({nativeEvent:{...changed,changedTouches:[changed],touches,target:11}})
for(const fast of [false,true])test('deferred native measurements cannot '+(fast?'drop quick taps':'reverse overlapping letters'),t=>{
  const {host,pad,letters}=mount(t)
  const pending=[]
  for(const id of Object.keys(boxes)){
    const node=host(id),measure=node.measure
    node.measure=callback=>pending.push(()=>measure(callback))
  }
  pad().onTouchStart(touch(a,a))
  pad().onTouchStart(touch(b,a,b))
  if(fast){
    pad().onTouchEnd(touch(b,a))
    pad().onTouchEnd(touch(a))
  }
  for(const resolve of pending.reverse())resolve()
  assert.equal(letters(),'AB')
  assert.equal(pending.length,0)
})
test('Android routes the second down to A even when B is under that finger',t=>{
  const {pad,key,letters}=mount(t)
  key('a').onPressIn?.(touch(a,a))
  pad().onTouchStart(touch(a,a))
  pad().onTouchStart(touch(b,a,b))
  pad().onTouchStart(touch(b,a,b))
  assert.equal(letters(),'AB')
  pad().onTouchEnd(touch(a,b))
  key('a').onPress(touch(b))
  pad().onTouchEnd(touch(b))
  assert.equal(letters(),'AB')
})
test('rotation replaces the anchor and updates individual key layouts before the next gesture',t=>{
  const {pad,rotate,letters}=mount(t)
  pad().onTouchStart(touch(a,a))
  assert.equal(letters(),'A')
  rotate()
  const moved={...a,pageX:255,pageY:230},old={...b,pageX:295,pageY:275},next={...old,pageX:327}
  pad().onTouchStart(touch(moved,moved))
  pad().onTouchStart(touch(old,moved,old))
  pad().onTouchEnd(touch(old,moved))
  assert.equal(letters(),'AA')
  pad().onTouchStart(touch(next,{...moved,pageX:500},next))
  assert.equal(letters(),'AAB')
})
test('only a direct grid hit anchors a gesture that starts in a gap',t=>{
  const {grid,letters}=mount(t)
  const gap={...a,pageX:81,pageY:470,locationX:111,locationY:110}
  const board=e=>grid().onTouchStart({...e,target:22,currentTarget:22})
  grid().onTouchStart({...touch(a,a),target:33,currentTarget:22})
  board(touch(gap,gap))
  assert.equal(letters(),'')
  board(touch(b,gap,b))
  assert.equal(letters(),'B')
})
test('iOS delivers each contact to its own key and releases in reverse order',t=>{
  const {pad,letters}=mount(t,'ios')
  const second={...b,locationX:13,locationY:15}
  pad().onTouchStart(touch(a,a))
  pad('b').onTouchStart(touch(second,a,second))
  pad('b').onTouchEnd(touch(second,a))
  pad().onTouchEnd(touch(a))
  pad('b').onTouchStart(touch(second,second))
  assert.equal(letters(),'ABB')
})
test('empty gaps and outside touches never fall back to A, cancelled identifiers can return',t=>{
  const {pad,letters}=mount(t)
  pad().onTouchStart(touch(a,a))
  for(const miss of [{...b,pageX:81},{...b,pageY:456},{...b,pageY:800}]){
    pad().onTouchStart(touch(miss,a,miss))
    pad().onTouchEnd(touch(miss,a))
  }
  assert.equal(letters(),'A')
  pad().onTouchCancel(touch(a))
  const c={...a,pageY:470,locationY:10}
  pad('c').onTouchStart(touch(c,c))
  pad('c').onTouchStart(touch({...c,identifier:9},c,{...c,identifier:9}))
  assert.equal(letters(),'ACC')
})
for(const os of ['android','ios','web'])test(os+' re-entry after 900ms, cancellation and accessible activation',t=>{
  const {pad,key,letters}=mount(t,os)
  const k=key('a'),down=touch(a,a)
  t.mock.method(Date,'now',()=>5000)
  const surface=os==='web'?k:pad()
  surface.onTouchStart(down)
  k.onPressIn?.(down)
  k.onPressOut(down)
  Date.now.mock.mockImplementation(()=>7500)
  k.onPressIn?.(down)
  surface.onTouchCancel(touch(a))
  assert.equal(letters(),'A')
  k.onPress({nativeEvent:{detail:0}})
  assert.equal(letters(),'AA')
})
test('web second finger lands without a click, compatibility click does not repeat it',t=>{
  const {key,letters,host}=mount(t,'web')
  host('key-a').dispatchEvent(Object.assign(new Event('pointerdown'),{pointerType:'touch',button:0}))
  key('a').onTouchStart(touch(a,a))
  key('b').onTouchStart(touch(b,a,b))
  key('b').onTouchEnd(touch(b,a))
  key('a').onTouchEnd(touch(a))
  key('a').onPressIn?.({nativeEvent:{type:'mousedown'}})
  key('a').onPress({nativeEvent:{type:'click',detail:1}})
  assert.equal(letters(),'AB')
})
for(const os of ['android','web'])test(os+' batched changes belong to one key per identifier',t=>{
  const {key,pad,letters}=mount(t,os)
  const changedTouches=[{...a,target:'key-a'},{...b,target:'key-b'}]
  const e={nativeEvent:{changedTouches,touches:changedTouches}}
  const targets=os==='web'?[key('a'),key('b')]:[pad()]
  for(const target of targets)target.onTouchStart(e)
  assert.equal(letters(),'AB')
  for(const target of targets)target.onTouchCancel({nativeEvent:{changedTouches,touches:[]}})
  for(const target of targets)target.onTouchStart(e)
  assert.equal(letters(),'ABAB')
})
test('web overlapping erase commits on release inside, never on a cancel or slide away',t=>{
  const {key,host,letters}=mount(t,'web')
  key('a').onTouchStart(touch(a,a))
  assert.equal(letters(),'A')
  const erase=host('lockpick-erase')
  function send(type,x=10){
    const event=Object.assign(new Event(type,{cancelable:true}),{
      touches:type==='touchstart'?[a,b]:[a],changedTouches:[{...b,clientX:x,clientY:20}]
    })
    erase.dispatchEvent(event)
    return event.defaultPrevented
  }
  send('touchstart')
  send('touchcancel')
  send('touchstart')
  send('touchend',60)
  assert.equal(letters(),'A')
  send('touchstart')
  assert.ok(send('touchend'))
  assert.equal(letters(),'')
})
test('consecutive mouse presses, keyboard activation and one delete on long release',t=>{
  const {key,letters,erase,host}=mount(t,'web')
  for(const expected of ['A','AA']){
    const k=key('a')
    host('key-a').dispatchEvent(Object.assign(new Event('pointerdown'),{pointerType:'mouse',button:0}))
    k.onPressIn?.({nativeEvent:{type:'mousedown'}})
    assert.equal(letters(),expected)
    k.onPressOut()
    k.onPressIn?.({nativeEvent:{type:'mousemove'}})
    k.onPressOut()
    k.onPress({nativeEvent:{type:'click',detail:1}})
    assert.equal(letters(),expected)
  }
  key('b').onPress({nativeEvent:{type:'keyup'}})
  erase().onPressIn()
  assert.equal(letters(),'AAB')
  erase().onPressOut()
  erase().onPress()
  assert.equal(letters(),'AA')
})
