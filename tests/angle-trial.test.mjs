import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as angles from '../packages/game-core/angleTrial.ts'
const {
  angleKinds,angleTitle,angleRound,angleAt,angleCorrection,turn,isAngle,parseAngleEstimate,
  evaluateAngleTrial:score,
}=angles

test('Instinct angles use a stable move in degrees, including zero',()=>{
  assert.deepEqual(angleKinds,['create','read','copy','mirror'])
  for(const lang of ['en','bs','hr','sr']){
    const titles=angleKinds.map(kind=>angleTitle(kind,lang))
    assert.equal(new Set(titles).size,4)
    for(const t of titles)assert.match(t,lang==='sr'?/^[\p{Script=Cyrillic} ]+$/u:/\S/)
  }
  assert.deepEqual(angleKinds.map(k=>angleRound(k,137).target),[137,252,151.1,30.5])
  assert.equal(score('create',137,137),100)
  assert.equal(score('create',0,0),100)
  assert.equal(score('create',0,359.9),99)
  assert.equal(score('create',-1,359),100)
  assert.equal(score('create',360,180),0)
})

test('polar input, reflex sweeps and tenths stay continuous at a rotated seam',()=>{
  for(const [size,base] of [[114,0],[170,37],[246,90],[300,359.9]]){
    const c=size/2
    assert.equal(angleAt(c,c,size,base),null)
    assert.equal(angleAt(c+size*.09,c,size,base),null)
    for(let t=0;t<3600;t++){
      const a=t/10,r=(a+base)*Math.PI/180
      const x=c+size*.35*Math.sin(r),y=c-size*.35*Math.cos(r)
      assert.equal(angleAt(x,y,size,base),a)
      assert.equal(turn(a+.1),(t+1)%3600/10)
      assert.equal(turn(a-.1),(t+3599)%3600/10)
    }
  }
  assert.equal(angleAt(NaN,5,120,0),null)
  assert.equal(angleAt(8,4,0,0),null)
  assert.equal(angleCorrection(359.9,.1),.2)
  assert.equal(angleCorrection(.1,359.9),-.2)
  assert.equal(angleCorrection(190,10),180)
  assert.equal(angleCorrection(12.5,12.5),0)
})

test('correction takes the shortest path and the score never grows with a miss',()=>{
  for(const k of angleKinds){
    const {target}=angleRound(k,137)
    let prev=100
    for(let t=0;t<=1800;t++){
      const a=turn(target-t/10),b=turn(target+t/10),points=score(k,137,a)
      assert.equal(points,score(k,137,b))
      assert.ok(Number.isInteger(points)&&points>=0&&points<=prev)
      assert.equal(points===100,t===0)
      assert.equal(angleCorrection(a,target),t/10)
      assert.equal(turn(b+angleCorrection(b,target)),target)
      prev=points
    }
    assert.equal(prev,0)
  }
})

test('10,000 seeds per challenge replay, rotate or reflect the actual geometry',()=>{
  const rad=a=>a*Math.PI/180
  for(const kind of angleKinds){
    const bearings=new Set(),axes=new Set()
    let reflex=0
    for(let seed=0;seed<10000;seed++){
      const q=angleRound(kind,seed)
      const {base,target,start,reference,axis,source}=q
      assert.ok(isAngle(target)&&isAngle(start))
      assert.equal(start,angleRound(kind,seed).start)
      assert.equal(score(kind,seed,JSON.parse(JSON.stringify(target))),100)
      if(seed<100)assert.deepEqual(angleRound(kind,seed),q)
      if(kind==='create')assert.equal(target,seed%360)
      if(kind==='copy'){
        assert.ok(Math.abs(angleCorrection(base,reference))>=60)
        assert.equal(turn(turn(reference+target)-reference),turn(turn(base+target)-base))
      }
      if(kind==='mirror'){
        // Same projection along the mirror, opposite signed distance across it.
        const a=rad(source-axis),b=rad(target-axis)
        assert.ok(Math.abs(Math.cos(a)-Math.cos(b))<1e-10)
        assert.ok(Math.abs(Math.sin(a)+Math.sin(b))<1e-10)
        assert.ok(Math.abs(Math.sin(a))>.30)
        axes.add(axis)
      }
      bearings.add(base)
      if(target>180)reflex++
    }
    assert.ok(reflex>4000&&reflex<6000)
    if(kind==='mirror')assert.equal(axes.size,8)
    else assert.equal(bearings.size,360)
  }
})

test('read accepts a decimal comma or point without rounding, truncating or wrapping invalid input',()=>{
  for(const [text,value] of [['0',0],['359,9',359.9],['.1',.1],[',7',.7],[' 25.5 ',25.5],['90',90]]){
    assert.equal(parseAngleEstimate(text),value)
  }
  for(const text of ['',' ','.',',','30,','5..1','1.23','1,00','1e2','0x2a','25°','+1','-1','360','359.99','0052']){
    assert.equal(parseAngleEstimate(text),null)
  }
})

test('reject bad seeds, moves and kinds without coercion or property access',()=>{
  const revocable=Proxy.revocable({},{})
  revocable.revoke()
  let calls=0
  const hostile={get angle(){calls++;throw Error()},[Symbol.toPrimitive](){calls++;throw Error()}}
  for(const k of angleKinds){
    for(const bad of [null,undefined,true,'137',[137],{angle:137},137n,Symbol(),hostile,revocable.proxy,
      NaN,Infinity,-Infinity,-.1,360,361,.15,42.01,.8999999999999999,1.0000000000000002,Number.MIN_VALUE]){
      assert.equal(score(k,137,bad),null)
    }
    for(const seed of [null,undefined,NaN,Infinity,1.01,'1',-1e20,hostile])assert.equal(score(k,seed,1),null)
    for(const seed of [-1,4294967295,Number.MAX_SAFE_INTEGER]){
      assert.equal(score(k,seed,angleRound(k,seed).target),100)
    }
  }
  for(const kind of ['angle','toString',null,{},revocable.proxy])assert.equal(score(kind,0,0),null)
  assert.equal(calls,0)
})

// In-memory React host. This exercises the component handlers, not device hit
// testing, font layout or rasterization. No app, store or network is loaded.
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
const js=ts.transpileModule(readFileSync(new URL('../src/AngleTrial.tsx',import.meta.url),'utf8'),{
  fileName:'AngleTrial.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

function mount(t,os='web'){
  const modules={
    react:React,'../packages/game-core/angleTrial':angles,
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
  function render(kind,seed,move,locale='en'){
    renderer.updateContainerSync(React.createElement(out.AngleTrial,{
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

test('web dial takes a captured drag through zero, cancels cleanly and locks just once',t=>{
  const {render,layout,get,flush,submitted,page}=mount(t)
  render('create',137)
  layout(320,500)
  const pad=()=>get('instinct-board')
  assert.equal(get('angle-request').children,'137°')
  assert.equal(get('angle-result'),undefined)
  assert.equal(pad().accessibilityValue.now,undefined)
  assert.doesNotMatch(pad()['aria-valuetext'],/\d/)
  const {base}=angles.angleRound('create',137)
  const hit=(event,span,id=5)=>{
    const r=(base+span)*Math.PI/180
    const currentTarget={setPointerCapture:noop,focus:noop,
      getBoundingClientRect:()=>({left:20,top:130,width:240,height:240})}
    pad()[event]({currentTarget,nativeEvent:{button:0,pointerId:id,
      clientX:140+70*Math.sin(r),clientY:250-70*Math.cos(r)}})
    flush()
  }
  hit('onPointerDown',330)
  hit('onPointerMove',358)
  hit('onPointerMove',1)
  hit('onPointerUp',.1)
  hit('onPointerDown',127)
  assert.ok(get('instinct-submit').disabled)
  hit('onPointerUp',35,8)
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[])
  hit('onPointerCancel',55)
  hit('onPointerDown',95)
  page.dispatchEvent(new Event('blur'))
  flush()
  assert.equal(get('instinct-submit').disabled,false)
  get('angle-left-fine').onPress()
  get('angle-left').onPress()
  pad().onKeyDownCapture({key:'ArrowRight',preventDefault:noop,stopPropagation:noop})
  const lock=get('instinct-submit').onPress
  lock();lock()
  assert.deepEqual(submitted,[0])
  render('create',137,submitted[0])
  layout(568,124)
  assert.equal(get('angle-choice').children,'0°')
  assert.equal(get('angle-target').children,'137°')
  assert.equal(get('angle-error').children,'Turn right 137°')
  assert.equal(get('instinct-submit'),undefined)
  assert.equal(pad().onPointerDown,undefined)
})

test('Read keeps decimal input private until commit and preserves a reflex estimate',t=>{
  const {render,layout,get,flush,submitted}=mount(t)
  render('read',137,undefined,'sr')
  layout(568,180)
  const input=()=>get('angle-input')
  const lock=()=>get('instinct-submit')
  assert.equal(lock().disabled,true)
  assert.equal(get('angle-target'),undefined)
  assert.equal(get('instinct-board').onPointerDown,undefined)
  input().onChangeText('360')
  flush()
  assert.equal(lock().disabled,true)
  assert.equal(input()['aria-invalid'],true)
  input().onChangeText('252')
  flush()
  assert.equal(lock().disabled,false)
  input().onChangeText('359,9')
  input().onSubmitEditing()
  lock().onPress()
  assert.deepEqual(submitted,[359.9])
  render('read',137,submitted[0],'sr')
  assert.equal(get('angle-choice').children,'359,9°')
  assert.equal(get('angle-target').children,'252°')
  assert.equal(get('angle-error').children,'Улево 107,9°')
  assert.equal(get('angle-input'),undefined)
})

test('native responders, assistive steps and replay retain only a committed choice',t=>{
  const {render,layout,get,flush,submitted}=mount(t,'ios')
  const board=()=>get('instinct-board')
  render('copy',137)
  layout(568,180)
  assert.ok(get('angle-reference'))
  const p={identifier:1,locationX:board().style.width/2,locationY:8,touches:[{}]}
  const event={nativeEvent:p}
  board().onResponderGrant(event)
  board().onResponderMove(event)
  board().onResponderTerminate()
  flush()
  get('angle-right-fine').onPress()
  board().onAccessibilityAction({nativeEvent:{actionName:'decrement'}})
  get('instinct-submit').onPress()
  assert.equal(submitted[0],angles.turn(angles.angleRound('copy',137).start-.9))
  render('mirror',137)
  assert.equal(get('angle-reference'),undefined)
  board().onResponderGrant(event)
  board().onResponderRelease(event)
  flush()
  get('angle-right').onPress()
  get('instinct-submit').onPress()
  assert.equal(submitted[1],1)
  render('mirror',137,submitted[1])
  assert.equal(get('angle-choice').children,'1°')
  assert.equal(get('angle-target').children,'30.5°')
})

test('all four boards switch between portrait and short landscape without exposing a live answer',t=>{
  const {render,layout,get,find}=mount(t)
  for(const kind of angleKinds)for(const lang of ['en','bs','hr','sr']){
    render(kind,359,undefined,lang)
    const langNumber=lang==='en'?'359.9°':'359,9°'
    for(const [w,h] of [[320,500],[568,180]]){
      layout(w,h)
      const board=get('instinct-board')
      assert.ok(board.style.height<=h&&board.style.height>=150)
      assert.equal(board.style.width,board.style.height)
      assert.equal(get('angle-target'),undefined)
      assert.equal(get('angle-choice'),undefined)
      assert.equal(!!get('angle-reference'),kind==='copy')
      assert.equal(!!get('angle-input'),kind==='read')
      assert.equal(!!get('angle-request'),kind==='create')
      assert.equal(find((p,type)=>type==='T'&&/\d/.test(p.children)&&p.testID!=='angle-request'),undefined)
      assert.ok(get('instinct-submit').style.height>=44)
    }
    render(kind,359,359.9,lang)
    layout(568,124)
    assert.ok(get('instinct-board').style.height<=124)
    assert.equal(get('angle-choice').children,langNumber)
    assert.equal(get('angle-left'),undefined)
    assert.equal(get('instinct-submit'),undefined)
    assert.equal(get('angle-input'),undefined)
  }
})
