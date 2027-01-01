// In-memory React host. No real store SDK, storage, credentials or network.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setImmediate as turn} from 'node:timers/promises'
import {createRequire} from 'node:module'
import React from 'react'
import reconciler from 'react-reconciler'
import ts from 'typescript'
import {init} from '../packages/game-core/progress.ts'
import {mirrorRights} from '../packages/game-core/receipts.ts'
import {heldPlans,planStatus} from '../packages/game-core/catalog.ts'
import {seasonSku} from '../packages/game-core/seasons.ts'
import {translate} from '../src/words.ts'
import {actionSound} from '../src/actionFeedback.ts'

const require=createRequire(import.meta.url)
const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
const noop=()=>{}
const fatal=e=>{throw e}
const month='plus-month',year='plus-year'
const locales=['en','bs','hr','sr']
const renewal={[month]:'Optional. Renews monthly until you cancel in the store.',[year]:'Optional. Renews yearly until you cancel in the store.'}
const term={[month]:'Monthly plan',[year]:'Annual plan'}
let priority=0
const host={}
const renderer=reconciler({
  supportsMutation:true,isPrimaryRenderer:true,
  getRootHostContext:()=>host,getChildHostContext:()=>host,getPublicInstance:i=>i,
  createInstance:()=>({scrollTo:noop}),createTextInstance:String,
  appendInitialChild:noop,appendChild:noop,appendChildToContainer:noop,commitUpdate:noop,commitTextUpdate:noop,
  clearContainer:noop,removeChild:noop,removeChildFromContainer:noop,insertBefore:noop,insertInContainerBefore:noop,
  finalizeInitialChildren:()=>false,prepareForCommit:()=>null,resetAfterCommit:noop,detachDeletedInstance:noop,
  shouldSetTextContent:()=>false,maySuspendCommit:()=>false,
  scheduleTimeout:setTimeout,cancelTimeout:clearTimeout,noTimeout:-1,
  getCurrentUpdatePriority:()=>priority,setCurrentUpdatePriority:v=>{priority=v},resolveUpdatePriority:()=>2,
})
const compiled=Object.fromEntries(['checkout.ts','ui.tsx','StorefrontCopy.tsx','StorefrontStage.tsx','Storefront.tsx'].map(name=>
  [name,ts.transpileModule(source(name),{fileName:name,compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText]))

async function mount(t,{focus,owned=[],locale='en'}){
  const state={rights:[...owned],calls:[],pages:[]}
  const disk=new Map()
  const storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)}
  const sdk={
    isConfigured:async()=>true,getAppUserID:async()=>'A',
    getOfferings:async()=>({current:{availablePackages:['starter','dominion',month,year,seasonSku()].map(identifier=>{
      const subscriptionPeriod=identifier===month?'P1M':identifier===year?'P1Y':null
      return {product:{identifier,priceString:'fixture',subscriptionPeriod,productCategory:subscriptionPeriod?'SUBSCRIPTION':'NON_SUBSCRIPTION'}}
    })}}),
    purchasePackage:async({product})=>{state.calls.push(product.identifier);state.rights.push(product.identifier)},
    restorePurchases:async()=>{state.calls.push('restore')},
  }
  const backend=()=>({
    auth:{getSession:async()=>({data:{session:{user:{id:'A'}}}})},
    functions:{invoke:async()=>({data:{owned:[...state.rights]}})},
  })
  const native={Platform:{OS:'web'},AppState:{addEventListener:()=>({remove:noop})},Linking:{openURL:async()=>{}},
    Animated:{Value:class {interpolate(){return 0}},View:'View'},StyleSheet:{absoluteFill:{}},
    Text:'Text',Pressable:'Pressable',View:'View',ScrollView:'ScrollView'}
  const modules={
    react:React,'react-native':native,'react-native-purchases':sdk,
    './cloud':{configured:true,backend,userId:async()=>'A'},
    './Lodge':{cap:x=>x,heroPic:()=>1},'./Chrome':{Back:()=>null},
    './art':{art:new Proxy({},{get:()=>1})},'./Mark':{},'expo-asset':{},
    'expo-linear-gradient':{LinearGradient:'View'},'./Motion':{},'./Realms':{},'./FirstFlight':{},
    './Gifts':{localGifts:false},'./GiftsCopy':{},'./words':{translate},'./actionFeedback':{actionSound},
    './analytics':{track:noop},
  }
  function load(key){
    if(Object.hasOwn(modules,key))return modules[key]
    if(/^\.\.\/packages\/game-core\/[a-z]+$/i.test(key))return require(key+'.ts')
    throw Error('Unmocked import '+key)
  }
  for(const [name,code] of Object.entries(compiled)){
    const out={}
    Function('require','exports','process','localStorage','fetch',code)(load,out,
      {env:{EXPO_PUBLIC_REVENUECAT_WEB:'test-only'}},storage,()=>assert.fail('unexpected fetch'))
    modules['./'+name.split('.')[0]]=out
  }
  modules['./StorefrontStage'].Stage=()=>null
  modules['./StorefrontStage'].cover=()=>0
  modules['./ui'].Pic=()=>null
  const {Screen}=modules['./ui'],{Store}=modules['./Storefront']
  const root=renderer.createContainer({},1,null,false,null,'',fatal,fatal,fatal,noop)
  state.save=mirrorRights({...init(),locale},owned)
  function render(){
    const props={save:state.save,set:patch=>{state.save={...state.save,...patch};render()},go:page=>state.pages.push(page),
      verified:rights=>{state.save=mirrorRights(state.save,rights);render()},accountId:'A',focus}
    renderer.updateContainerSync(React.createElement(Screen.Provider,{value:{w:390,h:844,reduced:true,calm:false,tap:noop}},
      React.createElement(Store,props)),root,null)
    renderer.flushSyncWork()
  }
  t.after(()=>{renderer.updateContainerSync(null,root,null);renderer.flushSyncWork();renderer.flushPassiveEffects()})
  async function flush(){
    for(let i=0;i<3;i++){renderer.flushSyncWork();renderer.flushPassiveEffects();await turn()}
  }
  function walk(n,seen){
    for(;n;n=n.sibling){seen(n);walk(n.child,seen)}
  }
  function get(id){
    let found
    walk(root.current,n=>{if(!found&&n.type==='Pressable'&&n.memoizedProps.testID===id)found=n})
    return found
  }
  // Every visible string plus every accessible name and description.
  function texts(from=root.current){
    const out=[]
    walk(from===root.current?from:from.child,n=>{
      if(n.tag===6)out.push(String(n.memoizedProps))
      const p=n.memoizedProps
      if(n.type==='Pressable'||n.type==='Text'||n.type==='View')for(const k of ['accessibilityLabel','accessibilityHint','aria-label'])
        if(typeof p?.[k]==='string')out.push(p[k])
    })
    return out
  }
  function status(){
    let found
    walk(root.current,n=>{if(!found&&n.type==='Text'&&n.memoizedProps.testID==='shop-status')found=n})
    return found?texts(found).join(''):''
  }
  const hit=async id=>{const b=get(id);assert.ok(b,'missing '+id);b.memoizedProps.onPress();await flush()}
  render();await flush()
  return Object.assign(state,{get,texts,status,hit,flush})
}
const card=(s,id)=>{
  const b=s.get('product-'+id)
  assert.ok(b,'missing card '+id)
  return {label:b.memoizedProps.accessibilityLabel,hint:b.memoizedProps.accessibilityHint,shown:s.texts(b)}
}

test('the held plans are listed in a fixed order',()=>{
  assert.deepEqual(heldPlans([]),[])
  assert.deepEqual(heldPlans(['starter',year]),[year])
  assert.deepEqual(heldPlans([year,month]),[month,year])
})

for(const locale of locales)for(const owned of [[month],[year],[month,year]])for(const focus of [month,year]){
  test(`${locale}: holding ${owned.join('+')} while viewing ${focus}`,async t=>{
    const s=await mount(t,{focus,owned,locale})
    const tr=v=>translate(locale,v)
    const all=s.texts()
    const collection=tr('In your collection')
    // List status, visible and accessible, on both Plus cards.
    for(const id of [month,year]){
      const c=card(s,id),expected=tr(planStatus(owned,id))
      assert.equal(c.label,tr(term[id]))
      assert.equal(c.hint,expected,'no price and no renewal in the hint')
      assert.ok(c.shown.includes(expected),id+' shows '+expected)
      assert.ok(!c.shown.includes(collection)&&c.hint!==collection)
      assert.ok(!c.shown.some(v=>v.includes('fixture')),'an active membership quotes no plan price')
      for(const line of Object.values(renewal))assert.ok(!c.shown.includes(tr(line)))
    }
    assert.ok(!all.includes(collection))
    // Detail: only the held plan's terms, each named by its own plan.
    for(const id of [month,year]){
      const line=tr(term[id])+' · '+tr(renewal[id])
      assert.equal(all.filter(v=>v===line).length,owned.includes(id)?1:0,line)
      assert.ok(!all.includes(tr(renewal[id])),'no unnamed renewal sentence')
      if(!owned.includes(id))assert.ok(!all.some(v=>v.includes(tr(renewal[id]))),'the other interval is never promised')
    }
    // Title stays the product family. The line under it never presents the
    // other plan as the one that is held.
    assert.ok(all.includes(tr('Witlands Plus')))
    const exact=owned.length===1&&owned[0]===focus
    const under=exact?tr(term[focus]):tr(planStatus(owned,focus))
    assert.ok(all.includes(under))
    if(!exact)assert.equal(all.filter(v=>v===tr(term[focus])).length,
      card(s,focus).shown.filter(v=>v===tr(term[focus])).length+1,'the unowned plan is named only on its own card and in that card’s accessible name')
    // Receipt and action.
    assert.equal(s.status(),tr(planStatus(owned,focus)))
    const action=s.get('shop-action')
    assert.equal(action.memoizedProps.accessibilityLabel,tr('View Plus'))
    assert.ok(s.get('shop-manage'))
    assert.equal(s.get('shop-confirm'),undefined)
    await s.hit('shop-action')
    assert.deepEqual(s.pages,['Plus'])
    assert.deepEqual(s.calls,[])
    assert.equal(s.get('shop-confirm'),undefined)
  })
}

for(const locale of locales)for(const focus of [month,year]){
  test(`${locale}: without a plan ${focus} keeps its own offer terms`,async t=>{
    const s=await mount(t,{focus,locale})
    const tr=v=>translate(locale,v)
    const all=s.texts()
    for(const id of [month,year]){
      const c=card(s,id)
      assert.equal(c.hint,tr(renewal[id])+' · fixture')
      assert.ok(c.shown.includes(tr(renewal[id])))
    }
    const other=focus===month?year:month
    assert.equal(all.filter(v=>v===tr(renewal[focus])).length,2,'once in the detail, once on its card')
    assert.equal(all.filter(v=>v===tr(renewal[other])).length,1,'only on the other card')
    assert.ok(all.includes(tr(term[focus])))
    assert.equal(s.status(),'')
    assert.ok(s.get('shop-action').memoizedProps.accessibilityLabel.endsWith(' · fixture'))
  })
}

test('a verified monthly purchase reports the monthly plan on both cards',async t=>{
  const s=await mount(t,{focus:month})
  await s.hit('shop-action')
  assert.ok(s.texts().includes(renewal[month]),'review states the selected renewal')
  assert.ok(!s.texts().some(v=>v.includes(renewal[year])))
  await s.hit('shop-confirm')
  assert.deepEqual(s.calls,[month])
  assert.deepEqual(s.save.owned,[month])
  assert.equal(s.status(),'Monthly plan active')
  assert.equal(card(s,month).hint,'Monthly plan active')
  assert.equal(card(s,year).hint,'You have the monthly plan')
  await s.hit('product-'+year)
  const all=s.texts()
  assert.equal(s.status(),'You have the monthly plan')
  assert.ok(all.includes('Monthly plan · '+renewal[month]))
  assert.ok(!all.some(v=>v.includes(renewal[year])))
  assert.equal(s.get('shop-action').memoizedProps.accessibilityLabel,'View Plus')
})
