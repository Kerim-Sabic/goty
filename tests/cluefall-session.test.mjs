import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import * as core from '../packages/game-core/cluefall.ts'
import * as quiz from '../packages/game-core/clueKnowledge.ts'
import * as scale from '../packages/game-core/scale.ts'
import * as words from '../src/words.ts'

// In-memory host following the AngleTrial tests. No browser, assets or timers.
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
const js=ts.transpileModule(readFileSync(new URL('../src/Cluefall.tsx',import.meta.url),'utf8'),{
 fileName:'Cluefall.tsx',compilerOptions:{target:ts.ScriptTarget.ES2022,
 module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText

function mount(t,locale,w,h){
 const page=new EventTarget(),out={},screen={w,h,large:true,tap:noop}
 let exits=0,now=1000
 const modules={
  react:React,'react-native':{Image:'Image',View:'View',Modal:'Modal',ScrollView:'ScrollView',Platform:{OS:'web'}},
  'expo-linear-gradient':{LinearGradient:'Gradient'},
  '../packages/game-core/cluefall':core,'../packages/game-core/clueKnowledge':quiz,
  '../packages/game-core/scale':scale,'./words':words,'./Chrome':{Back:'Back'},
  './Realms':{horizonSource:()=>null},'./ui':{Tap:'Tap',T:'T',Pic:'Pic',useScreen:()=>screen}
 }
 Function('require','exports','window','Element','Date',js)(k=>modules[k]??assert.fail(k),out,page,class {},{now:()=>now})
 const root=renderer.createContainer({},1,null,false,null,'',fail,fail,fail,noop)
 function flush(){renderer.flushSyncWork();renderer.flushPassiveEffects()}
 function visit(node,id){
  if(!node)return
  if(typeof node.type==='string'&&node.memoizedProps.testID===id)return node.memoizedProps
  return visit(node.child,id)??visit(node.sibling,id)
 }
 function render(initialDeck,seed=19){
  renderer.updateContainerSync(React.createElement(out.Cluefall,{seed,locale,initialDeck,onExit:()=>exits++}),root,null)
  flush()
 }
 t.after(()=>{renderer.updateContainerSync(null,root,null);flush()})
 const get=id=>visit(root.current,'clue-'+id)
 function press(id){
  const b=get(id)
  assert.ok(b&&!b.disabled,id)
  b.onPress()
  flush()
 }
 function key(key,repeat=false){
  page.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key,repeat}))
  flush()
 }
 return {get,render,press,key,flush,tick:ms=>now+=ms,exits:()=>exits}
}

for(const [locale,w,h] of [['en',320,568],['sr',320,568],['bs',568,234],['hr',640,320]]){
 test('Cluefall '+locale+' preserves both sessions and rejects stale input',t=>{
  const {get,render,press,key,flush,tick,exits}=mount(t,locale,w,h)
  render()
  assert.ok(get('pictures').selected)
  const old=get('option-0').onPress
  key('h')
  const previous=get('line').children.props.children
  press('history')
  assert.equal(get('note-1').children,previous)
  assert.equal(get('note-2'),undefined)
  key('h')
  key('1')
  assert.equal(get('why'),undefined)
  press('close')
  press('knowledge')
  old()
  flush()
  assert.equal(get('why'),undefined)
  const first=core.dealClue(19,0,0,'knowledge')
  assert.equal(get('line').children.props.children,first.card.lines[locale][0])
  press('more')
  press('more')
  assert.equal(get('line').children.props.children,first.card.lines[locale][1])
  press('pictures')
  assert.equal(get('line').children.props.children,previous)
  press('knowledge')
  assert.equal(get('line').children.props.children,first.card.lines[locale][1])
  render('knowledge')
  let total=0
  for(let i=0;i<quiz.knowledgeQuestions.length;i++){
   const turn=core.dealClue(19,i,total,'knowledge')
   const {card,options}=turn
   assert.equal(get('why'),undefined)
   assert.equal(get('line').children.props.children,card.lines[locale][0])
   for(const [j,id] of options.entries()){
    const b=get('option-'+j)
    assert.equal(b.label,(j+1)+' · '+quiz.knowledgeLabel(id,locale))
    assert.ok(!b.disabled&&b.style.width>=44&&b.style.height>=44)
   }
   for(let j=0;j<i%3;j++){
    key('h')
    key('h',true)
    assert.equal(get('line').children.props.children,card.lines[locale][j+1])
   }
   const correct=options.indexOf(card.answer),wrong=i%4===3,idx=wrong?(correct+1)%4:correct
   const stale=get('option-'+idx).onPress
   if(i%2)press('option-'+idx)
   else key(String(idx+1))
   stale()
   key('1')
   flush()
   assert.equal(get('why').children,card.why[locale])
   press('history')
   assert.equal(get('note-2').children,card.lines[locale][2])
   assert.ok(get('sources').children.includes(new URL(quiz.knowledgeSources(card.answer)[0]).hostname.replace(/^www\./,'')))
   key('Enter')
   press('close')
   const points=wrong?0:core.CLUE_VALUES[i%3]
   total+=points
   assert.equal(get('value').children[0],points)
   assert.equal(get('total').children[0],total)
   assert.ok(options.every((_,j)=>get('option-'+j).disabled))
   key('Enter',true)
   assert.ok(get('next'))
   const oldNext=get('next').onPress
   press('next')
   oldNext()
   stale()
   flush()
   press('more')
   tick(241)
   if(i%3===2)total=0
   assert.equal(get('value').children[0],100)
   assert.equal(get('total').children[0],total)
  }
  key('Escape')
  assert.equal(exits(),1)
 })
}


test('practice bookmarks a partial set and advances a reviewed answer once per profile',()=>{
 const book=core.clueBook()
 const initial=book.read('bs',19,'knowledge')
 const partial=core.playClue(initial.knowledge,{type:'more'})
 const answered=core.playClue(initial.pictures,{type:'answer',id:initial.pictures.card.answer})
 book.keep('bs',{...initial,knowledge:partial,pictures:answered})
 const restored=book.read('bs',993,'knowledge')
 assert.equal(restored.active,'knowledge')
 assert.deepEqual(restored.knowledge,partial)
 assert.deepEqual(restored.pictures,core.playClue(answered,{type:'next'}))
 assert.deepEqual(book.read('bs',982,'knowledge'),restored)
 assert.deepEqual(book.read('hr',982,'knowledge'),core.beginClueSession(982,'knowledge'))
 assert.deepEqual(core.clueBook().read('bs',982,'knowledge'),core.beginClueSession(982,'knowledge'))
})
test('twenty complete knowledge sets across distinct visits cannot repeat an answer',()=>{
 for(const locale of ['en','bs','hr','sr']){
  const book=core.clueBook(), seen=new Set()
  for(let i=0;i<60;i++){
   const session=book.read(locale,i+13,'knowledge')
   const turn=session.knowledge
   assert.equal(turn.index,i)
   assert.equal(turn.total,100*(i%3))
   assert(!seen.has(turn.card.answer))
   seen.add(turn.card.answer)
   book.keep(locale,{...session,knowledge:core.playClue(turn,{type:'answer',id:turn.card.answer})})
  }
 }
})
