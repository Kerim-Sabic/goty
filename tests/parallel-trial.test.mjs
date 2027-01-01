import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import {seedFor} from '../packages/game-core/common.ts'
import {trialScore} from '../packages/game-core/instinct.ts'
import * as core from '../packages/game-core/parallelTrial.ts'
const {
  parallelTitle,parallelRound,parallelAnswer,parallelLayout,parallelAt,
  parallelCorrection,parallelTurn,evaluateParallelTrial:accuracy,
}=core
const points=(seed,move)=>trialScore({kind:'parallel',seed},move)
const tip=({x,y,radius},a,r=radius)=>[x+r*Math.cos(a*Math.PI/180),y+r*Math.sin(a*Math.PI/180)]

test('orientation is a half turn, exact to a tenth, with reproducible deals',()=>{
  for(const [seed,target,start] of [[0,33,21.2],[137,91.5,.7],[370,0,94.7],[1531,90,80.1],
    [30,179.9,27.8],[2386,.1,177.9],[-1,149.1,101.5],[4294967295,78,117.1]]){
    const round=parallelRound(seed)
    assert.deepEqual(round,parallelRound(seed))
    assert.equal(round.target,target)
    assert.equal(round.start,start)
    assert.equal(parallelAnswer(seed),target)
    assert.equal(accuracy(seed,target),100)
    assert.equal(points(seed,target),100)
    let last=100
    for(let i=0;i<=900;i++){
      const left=parallelTurn(target-i/10),right=parallelTurn(target+i/10)
      const score=accuracy(seed,left)
      assert.equal(accuracy(seed,right),score)
      assert.equal(parallelCorrection(left,target),i/10)
      assert.equal(Math.abs(parallelCorrection(right,target)),i/10)
      assert(Number.isInteger(score)&&score>=0&&score<=last)
      assert.equal(score===100,i===0)
      last=score
    }
    assert.equal(last,0)
  }
  assert.equal(parallelCorrection(179.9,.1),.2)
  assert.equal(parallelCorrection(.1,179.9),-.2)
  assert.equal(parallelTurn(-.1),179.9)
  assert.equal(parallelTurn(180),0)
  assert.deepEqual([0,.1,1,5,10,90].map(a=>points(370,a)),[100,99,96,68,39,0])
})

test('only finite numeric tenths in [0,180) are moves, without coercion',()=>{
  const hostile={valueOf(){throw new Error('coerced')},toString(){throw new Error('stringified')}}
  const revoked=Proxy.revocable({},{})
  revoked.revoke()
  for(const bad of [null,undefined,true,false,'0','10.1',{},[],[10],{angle:0},hostile,revoked.proxy,
    Symbol(),1n,NaN,Infinity,-Infinity,-.1,180,360,.001,1.0000000000000002,Number.MIN_VALUE,179.91]){
    assert.equal(accuracy(137,bad),null)
  }
  for(const seed of [null,NaN,1.5,1e20,'1',hostile,revoked.proxy])assert.equal(accuracy(seed,0),null)
  for(const seed of [0,Number.MIN_SAFE_INTEGER,Number.MAX_SAFE_INTEGER])assert.equal(accuracy(seed,parallelAnswer(seed)),100)
})

test('both grips agree for all 1800 orientations, including beyond the board and across the pivot',()=>{
  const axis={x:85,y:130,radius:55}
  assert.equal(parallelAt(axis,axis.x,axis.y),null)
  assert.equal(parallelAt(axis,axis.x+2,axis.y-4),null)
  assert.equal(parallelAt(axis,NaN,42),null)
  for(let i=0;i<1800;i++){
    for(const r of [55,-55,300,-300])assert.equal(parallelAt(axis,...tip(axis,i/10,r)),i/10)
  }
})

test('mounts leave room through every turn, swap sides and vary independently of tilt',()=>{
  const seen=new Set(),corners=new Set(),lengths=new Set()
  for(let seed=0;seed<15000;seed++){
    const deal=parallelRound(seed)
    seen.add(deal.target)
    corners.add([deal.player.first,deal.player.across<.5,deal.player.length>.65].join())
    lengths.add(Math.round(deal.reference.length*100))
    assert.notEqual(deal.player.first,deal.reference.first)
    assert(Math.abs(deal.reference.length-deal.player.length)>.049)
    for(const [w,h,side] of [[300,324,false],[370,540,false],[293,192,true],[293,112,true]]){
      const {unit,reference:a,player:b}=parallelLayout(deal,w,h,side)
      const space=(line)=>Math.min(line.x,w-line.x,line.y,h-line.y)-line.radius
      assert(space(a)>=.13*unit-1e-8&&space(b)>=.13*unit-1e-8)
      assert(Math.hypot(a.x-b.x,a.y-b.y)>=a.radius+b.radius+.26*unit-1e-8)
      assert.equal(parallelAt(a,...tip(a,deal.target)),deal.target)
      if(seed<64){
        assert.deepEqual(parallelLayout({...deal,target:90,start:0},w,h,side),{unit,reference:a,player:b})
      }
    }
  }
  assert.equal(seen.size,1800)
  assert.equal(corners.size,8)
  assert(lengths.size>=12)
})

// Fit on separate deals. A strong starting-pose or placement tell would let
// a fixed guess, a fixed turn, or a line through the two mounts score well.
test('held-out shortcuts stay well behind matching the visible slope',t=>{
  const training=new Set(Array.from({length:1024},(_,i)=>seedFor('parallel-fit',i)))
  const fit=[new Uint16Array(1800),new Uint16Array(1800)]
  for(const seed of training){
    const {target,start}=parallelRound(seed)
    fit[0][Math.round(target*10)]++
    fit[1][Math.round(parallelTurn(target-start)*10)]++
  }
  const score=Array.from({length:1800},(_,i)=>points(370,i/10)) // target 0
  const [fixed,turn]=fit.map(counts=>{
    let best=0,peak=-1
    for(let a=0;a<1800;a++){
      let total=0
      for(let j=0;j<1800;j++)total+=counts[j]*score[(a-j+1800)%1800]
      if(total>peak){best=a;peak=total}
    }
    return best/10
  })
  const stats={},n=4096
  for(let i=0;i<n;i++){
    const seed=seedFor('parallel-holdout',i)
    assert(!training.has(seed))
    const deal=parallelRound(seed)
    const {reference:a,player:b}=parallelLayout(deal,300,324,false)
    const moves={flat:0,upright:90,initial:deal.start,fixed,offset:parallelTurn(deal.start+turn),
      centres:parallelAt(b,a.x,a.y),close:parallelTurn(deal.target+3),perfect:deal.target}
    for(const [name,move] of Object.entries(moves)){
      const s=points(seed,move)
      assert(Number.isInteger(s))
      const v=stats[name]??={total:0,clears:0}
      v.total+=s
      v.clears+=Number(s>=42)
    }
  }
  for(const [name,v] of Object.entries(stats)){
    if(name==='perfect'||name==='close')assert.equal(v.total,(name==='perfect'?100:83)*n)
    else assert(v.total/n<18&&v.clears/n<.16,name)
  }
  t.diagnostic('Fit ° '+fixed+', turn ° '+turn+' | '+n+' held out, mean points / % at least 42: '+
    Object.entries(stats).map(([name,v])=>name+' '+(v.total/n).toFixed(2)+'/'+(100*v.clears/n).toFixed(2)).join(', '))
})

// Render the real component and drive its handlers. This small in-memory host
// does not measure fonts, platform hit testing, rasterization or wall time.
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
const source=ts.transpileModule(readFileSync(new URL('../src/ParallelTrial.tsx',import.meta.url),'utf8'),{
  fileName:'ParallelTrial.tsx',reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
})
assert.deepEqual(source.diagnostics,[])

function mount(t,os='web'){
  const page=new EventTarget(),out={},submitted=[],screen={large:true,reduced:false,calm:false}
  let app=noop
  const modules={
    react:React,'../packages/game-core/parallelTrial':core,
    'react-native':{Platform:{OS:os},View:'View',AppState:{addEventListener:(_,fn)=>{
      app=fn
      return {remove:()=>{app=noop}}
    }}},
    '@shopify/react-native-skia':{Canvas:'Canvas',Path:'Path'},
    'expo-linear-gradient':{LinearGradient:'Gradient'},
    './Motion':{useTimeline:(_,active)=>active ? .5 : 0},
    './ui':{Tap:'Tap',T:'T',useScreen:()=>screen,row:{flexDirection:'row'}},
  }
  Function('require','exports','window','document',source.outputText)(k=>modules[k]??assert.fail(k),out,page,page)
  const root=renderer.createContainer({},1,null,false,null,'',fail,fail,fail,noop)
  function flush(){renderer.flushSyncWork();renderer.flushPassiveEffects()}
  function find(predicate,node=root.current){
    if(!node)return
    if(typeof node.type==='string'&&predicate(node.memoizedProps,node.type))return node
    return find(predicate,node.child)??find(predicate,node.sibling)
  }
  const byId=id=>find(p=>p.testID===id)
  const get=id=>byId(id)?.memoizedProps
  const board=()=>get('instinct-board')
  function render(seed,move,locale='en',calm=true){
    renderer.updateContainerSync(React.createElement(out.ParallelTrial,{
      seed,move,locale,calm,submit:v=>submitted.push(v),
    }),root,null)
    flush()
  }
  function layout(width,height){
    find(p=>p.onLayout).memoizedProps.onLayout({nativeEvent:{layout:{width,height}}})
    flush()
  }
  function field(seed,side=false){
    const {width,height}=board().style
    return parallelLayout(parallelRound(seed),width,height,side)
  }
  function stroke(color){
    const d=find((p,k)=>k==='path'?p.stroke===color:k==='Path'&&p.style==='stroke'&&p.color===color)?.memoizedProps
    if(!d)return
    const [[x,y],[u,v]]=(d.d??d.path).slice(1).split(' L').map(pt=>pt.split(' ').map(Number))
    return {angle:parallelTurn(Math.atan2(v-y,u-x)*180/Math.PI),x:(x+u)/2,y:(y+v)/2}
  }
  function web(phase,[x,y],pointerId=5){
    const {width,height}=board().style
    const currentTarget={
      getBoundingClientRect:()=>({left:13,top:26,width:width*.75,height:height*.75}),
      setPointerCapture:id=>assert.equal(id,pointerId),focus:noop,
    }
    board()['onPointer'+phase]({currentTarget,nativeEvent:{pointerId,button:0,clientX:13+x*.75,clientY:26+y*.75}})
    flush()
  }
  function native(phase,[locationX,locationY],identifier=1,count=1){
    board()['onResponder'+phase]({nativeEvent:{identifier,locationX,locationY,touches:Array(count)}})
    flush()
  }
  function key(key,options={}){
    let stopped=false
    board().onKeyDownCapture({key,...options,preventDefault:noop,stopPropagation:()=>{stopped=true}})
    flush()
    return stopped
  }
  t.after(()=>{renderer.updateContainerSync(null,root,null);flush()})
  return {screen,render,layout,byId,get,board,find,field,stroke,web,native,key,flush,page,submitted,state:s=>{app(s);flush()}}
}
const brass='#FFD361',white='#FFF9EE',mint='#75F9DC'
const match=(line,centre,angle)=>{
  assert.equal(line.angle,angle)
  assert(Math.hypot(line.x-centre.x,line.y-centre.y)<1e-6)
}

test('both ends, exact near-grip taps, wrap, key precision and a single synchronous commitment',t=>{
  const {render,layout,field,web,key,board,stroke,submitted,get,flush}=mount(t)
  render(137)
  layout(320,522)
  const {player:p,reference:r}=field(137)
  const show=a=>match(stroke(brass),p,a)
  show(.7)
  match(stroke(white),r,91.5)
  assert(!stroke(mint))
  web('Down',tip(r,91.5))
  web('Up',tip(r,91.5))
  show(.7)
  web('Down',tip(p,.7+180))
  assert(get('instinct-submit').disabled)
  web('Move',tip(p,179.9))
  show(179.9)
  web('Move',[p.x,p.y])
  show(179.9)
  web('Move',tip(p,90),11)
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[])
  web('Up',tip(p,.1,340))
  show(.1)
  web('Down',tip(p,3.1))
  show(.1)
  web('Move',tip(p,39))
  show(36)
  web('Up',tip(p,42))
  show(39)
  web('Down',tip(p,39.2))
  web('Up',tip(p,39.2))
  show(39.2)
  web('Down',tip(p,179.9))
  web('Up',tip(p,179.9))
  show(179.9)
  assert(key('ArrowRight',{shiftKey:true}))
  show(0)
  assert(key('ArrowLeft',{shiftKey:true}))
  show(179.9)
  assert(!key('ArrowUp',{altKey:true}))
  key('PageUp')
  show(9.9)
  key('ArrowDown')
  show(8.9)
  const control=board()
  control.onAccessibilityAction({nativeEvent:{actionName:'increment'}})
  control.onAccessibilityAction({nativeEvent:{actionName:'decrement'}})
  get('parallel-right').onPress()
  get('parallel-left-fine').onPress()
  get('parallel-left').onPress()
  get('parallel-right-fine').onPress()
  flush()
  show(8.9)
  key('Enter',{repeat:true})
  assert.deepEqual(submitted,[])
  get('parallel-right-fine').onPress()
  key('Enter')
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[9])
})

test('interrupted web drags restore the released move, stale events cannot score',t=>{
  const {render,layout,field,web,key,get,stroke,byId,submitted,flush,page}=mount(t)
  render(30)
  layout(320,522)
  const {player:p}=field(30)
  web('Down',tip(p,51))
  web('Up',tip(p,51))
  for(const interrupt of [
    ()=>web('Cancel',tip(p,90)),
    ()=>key('Escape'),
    ()=>page.dispatchEvent(new Event('blur')),
    ()=>page.dispatchEvent(new Event('visibilitychange')),
    ()=>page.dispatchEvent(new Event('resize')),
    ()=>byId('instinct-board').stateNode.dispatchEvent(Object.assign(new Event('lostpointercapture'),{pointerId:5})),
    ()=>web('Down',tip(p,40),9),
    ()=>layout(568,204),
  ]){
    web('Down',tip(p,51))
    web('Move',tip(p,108))
    assert.equal(stroke(brass).angle,108)
    interrupt()
    flush()
    web('Up',tip(p,44))
    assert.equal(stroke(brass).angle,51)
    assert(!get('instinct-submit').disabled)
  }
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[51])
})

test('native resize, multitouch, app suspension and termination keep the previous choice',t=>{
  const {render,layout,field,native,get,stroke,state,submitted,board}=mount(t,'ios')
  render(370)
  layout(568,204)
  const {player:p}=field(370,true)
  assert(board().onStartShouldSetResponder({nativeEvent:{locationX:p.x,locationY:p.y}}))
  native('Grant',tip(p,179.9))
  native('Release',tip(p,179.9))
  for(const interrupt of [
    ()=>native('Start',tip(p,120),2,2),
    ()=>native('Move',tip(p,120),1,2),
    ()=>native('Terminate',tip(p,120)),
    ()=>native('Release',tip(p,120),2),
    ()=>state('inactive'),
    ()=>layout(320,522),
  ]){
    native('Grant',tip(p,179.9))
    native('Move',tip(p,94))
    assert.equal(stroke(brass).angle,94)
    interrupt()
    native('Release',tip(p,60))
    assert.equal(stroke(brass).angle,179.9)
  }
  const q=field(370).player
  native('Grant',[q.x,q.y])
  native('Move',tip(q,90))
  native('Release',tip(q,0))
  get('instinct-submit').onPress()
  assert.deepEqual(submitted,[0])
  render(370,0)
  layout(320,468) // Instinct mounts its 54 px score row on commit.
  match(stroke(mint),q,0)
  assert.equal(get('parallel-error').children,'Exactly parallel!')
  assert.equal(get('parallel-choice').children,'0°')
  assert(!get('instinct-submit'))
})

test('compact layout budgets, four languages, live tilt and the original choice under the reveal',t=>{
  const {render,layout,board,get,byId,field,stroke,find}=mount(t)
  const sizes=[[320,522,468],[568,204,150],[320,500,444],[568,180,124],[390,798,744],[844,344,290]]
  function bounds(w,h,side){
    const {width,height}=board().style
    const group=byId('instinct-board').return.memoizedProps
    const strip=side?group.children[1].props:group
    const [heading,,actions]=side?[strip.children[0],null,strip.children[1]]:strip.children
    const panel=actions.props.style.width
    const rows=heading.props.style.height+actions.props.style.height
    assert((side?width+panel+group.style.gap:Math.max(width,panel))<=w)
    assert((side?Math.max(height,rows+strip.style.gap):height+rows+2*group.style.gap)<=h)
    assert(width>=260&&height>=110)
    assert((panel-18)/4>=44)
  }
  for(const locale of ['en','bs','hr','sr']){
    assert(parallelTitle(locale))
    for(const [w,h,reveal] of sizes){
      const side=w>h
      render(30,undefined,locale)
      layout(w,h)
      bounds(w,h,side)
      assert.equal(board().accessibilityRole,'adjustable')
      assert(!/\d/.test(board().accessibilityLabel+board()['aria-valuetext']))
      assert(!get('parallel-target')&&!get('parallel-choice')&&!get('parallel-error')&&!stroke(mint))
      assert(!find((p,k)=>k==='T'&&/179[.,]9|27[.,]8/.test(p.children)))
      for(const id of ['instinct-submit','parallel-left','parallel-right','parallel-left-fine','parallel-right-fine']){
        const button=get(id)
        assert(button.style.height>=44&&button.label&&button.verbatim)
        if(locale==='sr')assert(!/[a-z]/i.test(button.label))
      }
      render(30,.1,locale)
      layout(w,reveal)
      bounds(w,reveal,side)
      const {player:p,reference:r}=field(30,side)
      match(stroke(white),r,179.9)
      match(stroke(brass),p,.1)
      match(stroke(mint),p,179.9)
      assert.equal(get('parallel-target').children,locale==='en'?'179.9°':'179,9°')
      assert.equal(get('parallel-choice').children,locale==='en'?'0.1°':'0,1°')
      assert(get('parallel-error').children.endsWith(locale==='en'?'0.2°':'0,2°'))
      assert(!board().onPointerDown&&!get('instinct-submit')&&!get('parallel-right'))
    }
  }
})

test('a moving copy keeps the true tilt, calm and reduced motion show the final position immediately',t=>{
  const {render,layout,field,stroke,screen,get,board}=mount(t)
  render(1531,136,'en',false)
  layout(320,468)
  const {player:p,reference:r}=field(1531)
  const ghost=stroke(mint)
  assert.equal(ghost.angle,90)
  assert(Math.abs(ghost.y-r.y-(p.y-r.y)*.875)<1e-6)
  match(stroke(brass),p,136)
  screen.reduced=true
  render(1531,136,'en',false)
  match(stroke(mint),p,90)
  screen.reduced=false
  render(1531,136,'en',true)
  match(stroke(mint),p,90)
  assert.equal(get('parallel-error').children,'Off by 46°')
  render(1531)
  assert.equal(stroke(brass).angle,80.1)
  render(30)
  assert.equal(stroke(brass).angle,27.8)
  render(30,'0')
  assert(!board()&&!get('instinct-submit'))
})
