import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as half from '../packages/game-core/halfTrial.ts'
import {seedFor,clamp} from '../packages/game-core/common.ts'
import {skillPoints} from '../packages/game-core/instinct.ts'
const {halfRound,halfCut,halfAnswer,halfTitle,paneArea,evaluateHalfTrial:score}=half

test('areas at vertices, sloping diagonals and across disconnected fragments',()=>{
  function proof(points,slope,value,a,b){
    const pane=points.map(([x,y])=>({x,y}))
    for(const path of [pane,pane.slice().reverse()]){
      const cut=halfCut({pane:path,slope,start:0},value)
      assert.equal(cut.a,a)
      assert.equal(cut.b,b)
      assert.equal(cut.share,a/(a+b))
    }
  }
  const square=[[0,230],[100,230],[100,330],[0,330]]
  proof(square,0,25,2500,7500)
  proof(square,0,0,0,10000)
  proof(square,0,100,10000,0)
  for(const slope of [1,-1])proof(square,slope,50,5000,5000)
  proof([[0,0],[100,0],[0,100]],0,50,3750,1250)
  proof([[0,0],[100,0],[100,20],[20,20],[20,80],[100,80],[100,100],[0,100]],0,60,3600,1600)
})

test('all integer cuts conserve area and the solver minimizes imbalance',()=>{
  assert.deepEqual([0,1,2,3,42].map(s=>halfAnswer(s).value),[478,452,737,294,233])
  assert.equal(new Set(['en','bs','hr','sr'].map(halfTitle)).size,3)
  assert.doesNotMatch(halfTitle('sr'),/[a-z]/i)
  const slopes=new Set()
  for(let i=0;i<128;i++){
    const seed=seedFor('area',i),b=halfRound(seed),total=paneArea(b.pane)
    assert.deepEqual(halfRound(seed),b)
    slopes.add(b.slope)
    for(const p of b.pane)assert(p.x>=40&&p.y>=32&&p.x<=960&&p.y<=528)
    let last=0,best=1
    for(let v=0;v<=1000;v++){
      const {a,b:right,share}=halfCut(b,v)
      assert(Math.abs(a+right-total)<1e-7)
      assert(share>=last-1e-12)
      last=share
      best=Math.min(best,Math.abs(share-.5))
    }
    const answer=halfAnswer(seed)
    assert.equal(Math.abs(halfCut(b,answer.value).share-.5),best)
    assert.equal(score(seed,answer),100)
  }
  assert.equal(slopes.size,19)
})

test('only a bounded JSON move is scored',()=>{
  let calls=0
  for(const m of [null,[],1,{}, {value:'500'},{value:-1},{value:1001},{value:5.5},{value:NaN},
    {value:Infinity},{value:500,y:0},Object.create({value:1}),{get value(){calls++;return 500}},
    new Proxy({},{ownKeys(){throw Error()}})])assert.equal(score(0,m),null)
  assert.equal(calls,0)
  for(const s of [undefined,{},1.2,NaN,Infinity])assert.equal(score(s,{value:500}),null)
})

test('train fixed positions independently from the held-out sample',()=>{
  const trials=(key,n)=>Array.from({length:n},(_,i)=>seedFor(key,i))
  const train=trials('pane-fit',384),held=trials('pane-check',3000)
  function measure(seeds,guess){
    let sum=0,clear=0,perfect=0
    for(const s of seeds){
      const points=skillPoints(score(s,{value:guess(s)}))
      sum+=points
      clear+=Number(points>=42)
      perfect+=Number(points===100)
    }
    return {mean:sum/seeds.length,clear,perfect}
  }
  const ranked=Array.from({length:1001},(_,v)=>({v,...measure(train,()=>v)}))
  const best=ranked.sort((a,b)=>b.mean-a.mean)[0].v
  const most=ranked.sort((a,b)=>b.clear-a.clear)[0].v
  const stats=[...new Set([500,best,most])].map(v=>({v,...measure(held,()=>v)}))
  for(const sample of stats)assert(sample.mean<25&&sample.clear<750&&sample.perfect<90)
  const start=measure(held,s=>halfRound(s).start)
  const box=measure(held,s=>{
    const xs=halfRound(s).pane.map(p=>p.x)
    return Math.round((Math.min(...xs)+Math.max(...xs))/2)
  })
  const answers=held.map(s=>halfAnswer(s).value)
  assert(answers.every((value,i)=>score(held[i],{value})===100))
  assert(Math.min(...answers)<200&&Math.max(...answers)>800)
  assert(start.mean<20&&box.mean<42)
  console.log({best,most,stats,start,box,range:[Math.min(...answers),Math.max(...answers)]})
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
const js=ts.transpileModule(readFileSync(new URL('../src/HalfTrial.tsx',import.meta.url),'utf8'),{
  fileName:'HalfTrial.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

function mount(t,os='web'){
  const modules={
    react:React,'../packages/game-core/halfTrial':half,'../packages/game-core/common':{clamp},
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
    renderer.updateContainerSync(React.createElement(out.HalfTrial,{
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



test('web release projects the last sample and cancellation restores the committed cut',t=>{
  const {render,layout,get,flush,page,submitted}=mount(t)
  render(42)
  layout(320,500)
  const event=(key,x,y=280,id=1)=>{
    get('instinct-board')[key]({nativeEvent:{button:0,clientX:12+x*.2,clientY:9+y*.2,pointerId:id},
      currentTarget:{getBoundingClientRect:()=>({left:12,top:9,width:200,height:112})}})
    flush()
  }
  assert.equal(get('half-proof'),undefined)
  assert(get('instinct-submit').disabled)
  event('onPointerDown',125)
  event('onPointerMove',215)
  get('instinct-submit').onPress()
  assert.equal(submitted.length,0)
  event('onPointerUp',303,380)
  event('onPointerDown',800)
  event('onPointerCancel',850)
  event('onPointerUp',900)
  event('onPointerDown',510)
  page.dispatchEvent(new Event('blur'))
  flush()
  event('onPointerUp',600)
  event('onPointerDown',510)
  event('onPointerDown',900,280,2)
  event('onPointerUp',700)
  get('instinct-submit').onPress()
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[{value:233}])
  render(42,submitted[0])
  layout(320,444)
  assert(get('half-proof'))
  assert.equal(get('instinct-submit'),undefined)
  assert.equal(get('instinct-board').onPointerDown,undefined)
})

test('native termination, rotation and both step sizes preserve precise control',t=>{
  const {render,layout,get,flush,submitted}=mount(t,'ios')
  render(42,undefined,'sr')
  layout(568,180)
  const hit=(key,x)=>{
    const board=get('instinct-board')
    const {width,height}=board.style
    board[key]({nativeEvent:{identifier:1,locationX:x*width/1000,locationY:height/2,touches:[{}]}})
    flush()
  }
  hit('onResponderGrant',60)
  hit('onResponderRelease',195)
  hit('onResponderGrant',980)
  hit('onResponderTerminate',990)
  hit('onResponderGrant',600)
  layout(320,500)
  hit('onResponderRelease',605)
  for(const id of ['half-forward','half-minus','instinct-submit']){
    const action=get(id)
    assert.doesNotMatch(action.label,/[a-z0-9]/i)
    action.onPress()
    flush()
  }
  assert.deepEqual(submitted,[{value:233}])
  render(42,{value:100},'sr')
  layout(568,124)
  assert(get('instinct-board').style.height<=124)
  const labels=get('half-proof').children[0].props.children
  const left=Math.round(1000*halfCut(halfRound(42),100).share)
  for(const n of [left,1000-left])assert(labels.includes((n/10).toFixed(1).replace('.',',')+'%'))
})
