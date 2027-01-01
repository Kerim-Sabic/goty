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
import {seasonSku} from '../packages/game-core/seasons.ts'
import {translate} from '../src/words.ts'
import {actionSound} from '../src/actionFeedback.ts'

const require=createRequire(import.meta.url)
const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
const noop=()=>{}
const mage='divine-mage',knight='divine-knight'
const fatal=e=>{throw e}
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

// Use the actual Game shop element including its key and verified callback.
const game=ts.createSourceFile('Game.tsx',source('Game.tsx'),ts.ScriptTarget.Latest,true)
const shops=[]
function visit(n){
  if(ts.isJsxSelfClosingElement(n)&&n.tagName.getText(game)==='Store')shops.push(n.getText(game))
  ts.forEachChild(n,visit)
}
visit(game)
assert.equal(shops.length,1)
function compile(name,code=source(name)){
  return ts.transpileModule(code,{fileName:name,compilerOptions:{target:ts.ScriptTarget.ES2022,
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText
}
const compiled=Object.fromEntries(['checkout.ts','ui.tsx','StorefrontCopy.tsx','StorefrontStage.tsx','Storefront.tsx'].map(n=>[n,compile(n)]))
const gameShop=compile('Game.tsx','return ('+shops[0]+')')
const mountShop=Function('React','Store','net','hub','page','saveJourney','mirrorRights','inventoryRequest',
  'verifiedAt','priorChoice','connectShop','leaveShop','go',gameShop)

async function mount(t,{focus=mage,owned=[],user='A',configured=true}={}){
  const state={user,focus,rights:[...owned],calls:[],events:[],verifications:[],price:'fixture',signed:user}
  const disk=new Map()
  const storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)}
  const sdk={
    isConfigured:async()=>true,getAppUserID:async()=>state.user,
    getOfferings:async()=>({current:{availablePackages:[mage,knight,'starter','dominion','plus-month','plus-year',seasonSku()].map(identifier=>{
      const subscriptionPeriod=identifier==='plus-month'?'P1M':identifier==='plus-year'?'P1Y':null
      return {product:{identifier,priceString:state.price,subscriptionPeriod,productCategory:subscriptionPeriod?'SUBSCRIPTION':'NON_SUBSCRIPTION'}}
    })}}),
    purchasePackage:async({product})=>{
      state.calls.push(product.identifier)
      if(state.purchase)return state.purchase(product.identifier)
      state.rights.push(product.identifier)
    },
    restorePurchases:async()=>{state.calls.push('restore')},
  }
  const backend=()=>({
    auth:{getSession:async()=>({data:{session:{user:{id:state.user}}}})},
    functions:{invoke:async(name,{body})=>{
      assert.equal(name,'purchases')
      state.verifications.push(body.restore)
      await state.verify?.()
      return {data:{owned:[...state.rights]},error:state.error}
    }},
  })
  const native={Platform:{OS:'web'},AppState:{addEventListener:()=>({remove:noop})},
    Animated:{Value:class {interpolate(){return 0}},View:'View'},StyleSheet:{absoluteFill:{}},
    Text:'Text',Pressable:'Pressable',View:'View',ScrollView:'ScrollView'}
  const modules={
    react:React,'react-native':native,'react-native-purchases':sdk,
    './cloud':{configured,backend,userId:async()=>state.user},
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
  const inventory={current:0},verifiedAt={current:0},priorChoice={current:undefined}
  state.save=mirrorRights(init(),owned)
  function render(){
    const hub={save:state.save,set:patch=>{state.save={...state.save,...patch};render()},go:noop}
    const saveJourney=update=>{
      state.save=update({save:state.save}).save
      state.events.push('verified')
      render()
    }
    const element=mountShop(React,Store,{user:state.signed},hub,'Shop/'+state.focus,saveJourney,
      mirrorRights,inventory,verifiedAt,priorChoice,noop,noop,noop)
    renderer.updateContainerSync(React.createElement(Screen.Provider,{value:{
      w:390,h:844,reduced:true,calm:false,tap:key=>state.events.push(key)
    }},element),root,null)
    renderer.flushSyncWork()
  }
  t.after(()=>{renderer.updateContainerSync(null,root,null);renderer.flushSyncWork();renderer.flushPassiveEffects()})
  async function flush(){
    for(let i=0;i<3;i++){renderer.flushSyncWork();renderer.flushPassiveEffects();await turn()}
  }
  function get(id){
    function find(n){
      if(!n)return
      if(n.type==='Pressable'&&n.memoizedProps.testID===id)return n.memoizedProps
      return find(n.child)??find(n.sibling)
    }
    return find(root.current)
  }
  const press=id=>{const p=get(id);assert.ok(p,'missing '+id);p.onPress()}
  const hit=async id=>{press(id);await flush()}
  const update=async()=>{render();await flush()}
  const levels=()=>state.events.filter(k=>k==='level-up').length
  await update()
  return Object.assign(state,{get,hit,press,flush,update,levels,inventory})
}

test('review and initiation are quiet until confirmed rights, duplicate press enters SDK once',async t=>{
 const s=await mount(t,{owned:['starter']})
 await s.hit('shop-action')
 assert.deepEqual(s.calls,[])
 const gate=Promise.withResolvers()
 s.purchase=async sku=>{await gate.promise;s.rights.push(sku)}
 s.press('shop-confirm');s.press('shop-confirm')
 await s.flush()
 assert.deepEqual(s.calls,[mage])
 assert.equal(s.levels(),0)
 gate.resolve()
 await s.flush()
 assert.equal(s.levels(),1)
 assert.deepEqual(s.save.owned,['starter',mage])
 assert.equal(s.inventory.current,1)
 assert.deepEqual(s.events.slice(-2),['verified','level-up'])
})
test('already owned and restore never announce ownership',async t=>{
 const s=await mount(t,{owned:[mage]})
 await s.hit('shop-action')
 assert.deepEqual(s.calls,[])
 assert.equal(s.levels(),0)
 s.rights.push('starter')
 await s.hit('restore')
 assert.deepEqual(s.calls,['restore'])
 assert.deepEqual(s.save.owned,[mage,'starter'])
 assert.equal(s.levels(),0)
})

for(const cause of ['cancel','failure','pending','empty','verification error']){
 test('no entitlement cue on '+cause,async t=>{
   const s=await mount(t)
   s.purchase=async()=>{
     if(cause==='empty')return
     if(cause==='verification error'){s.error=true;return}
     throw {code:{cancel:'1',failure:'3',pending:'2'}[cause]}
   }
   await s.hit('shop-action')
   await s.hit('shop-confirm')
   assert.deepEqual(s.calls,[mage])
   assert.deepEqual(s.save.owned,[])
   assert.equal(s.levels(),0)
 })
}

test('Check after a pending purchase. Only a newly verified selected item gets a cue',async t=>{
 const s=await mount(t,{owned:['starter']})
 s.purchase=async()=>{throw {code:'2'}}
 await s.hit('shop-action')
 await s.hit('shop-confirm')
 s.rights.push(knight)
 await s.hit('shop-action')
 assert.deepEqual(s.save.owned,['starter',knight])
 assert.equal(s.levels(),0)
 const gate=Promise.withResolvers()
 s.verify=()=>gate.promise
 s.press('shop-action')
 await s.flush()
 assert.equal(s.get('shop-action').disabled,true)
 const events=[...s.events]
 await s.hit('shop-action')
 await s.hit('restore')
 assert.deepEqual(s.events,events)
 assert.equal(s.levels(),0)
 s.rights.push(mage)
 gate.resolve()
 await s.flush()
 assert.equal(s.levels(),1)
 await s.hit('shop-action')
 assert.equal(s.levels(),1)
 assert.deepEqual(s.calls,[mage])
 assert.deepEqual(s.save.owned,['starter',knight,mage])
})

test('review cancellation, switch SKU, stale price and retry with new quote',async t=>{
 const s=await mount(t)
 await s.hit('shop-action')
 await s.hit('shop-cancel')
 assert.equal(s.get('shop-confirm'),undefined)
 await s.hit('product-'+knight)
 await s.hit('shop-action')
 s.price='different fixture'
 await s.hit('shop-confirm')
 assert.equal(s.levels(),0)
 assert.deepEqual(s.calls,[])
 await s.hit('shop-refresh')
 await s.hit('shop-action')
 await s.hit('shop-confirm')
 assert.deepEqual(s.calls,[knight])
 assert.deepEqual(s.save.owned,[knight])
 assert.equal(s.levels(),1)
})

for(const change of ['account','route','provider']){
 test('a late callback after '+change+' change cannot award',async t=>{
   const s=await mount(t)
   await s.hit('shop-action')
   const gate=Promise.withResolvers()
   s.purchase=async()=>{await gate.promise;s.rights.push(mage)}
   await s.hit('shop-confirm')
   assert.deepEqual(s.calls,[mage])
   if(change==='account')s.signed='B'
   if(change==='route')s.focus=knight
   if(change==='provider')s.user='B'
   await s.update()
   gate.resolve()
   await s.flush()
   assert.equal(s.levels(),0)
   assert.equal(s.inventory.current,0)
   assert.deepEqual(s.save.owned,[])
 })
}

test('rights arriving during review remove the old confirmation',async t=>{
 const s=await mount(t)
 await s.hit('shop-action')
 assert.ok(s.get('shop-confirm'))
 s.save=mirrorRights(s.save,[mage])
 await s.update()
 assert.equal(s.get('shop-confirm'),undefined)
 await s.hit('shop-action')
 assert.deepEqual(s.calls,[])
 assert.equal(s.levels(),0)
})

test('background verification before callback makes the selected item already owned',async t=>{
 const s=await mount(t)
 await s.hit('shop-action')
 const gate=Promise.withResolvers()
 s.purchase=()=>gate.promise
 await s.hit('shop-confirm')
 s.rights.push(mage)
 s.save=mirrorRights(s.save,s.rights)
 await s.update()
 gate.resolve()
 await s.flush()
 assert.equal(s.levels(),0)
})

test('a monthly plan cannot acknowledge a selected annual SKU',async t=>{
 const s=await mount(t,{focus:'plus-year'})
 await s.hit('shop-action')
 s.rights.push('plus-month')
 await s.hit('shop-confirm')
 assert.deepEqual(s.calls,[])
 assert.deepEqual(s.save.owned,['plus-month'])
 assert.equal(s.levels(),0)
})
for(const focus of ['starter','plus-month','plus-year','season','dominion']){
 test('confirmed '+focus+' acknowledges once, keeping unrelated rights',async t=>{
   const retained='monthly-2'
   const s=await mount(t,{focus,owned:[retained]})
   const sku=focus==='season'?seasonSku():focus
   await s.hit('shop-action')
   assert.equal(s.levels(),0)
   await s.hit('shop-confirm')
   assert.deepEqual(s.calls,[sku])
   assert.ok(s.save.owned.includes(sku)&&s.save.owned.includes(retained))
   assert.equal(s.levels(),1)
   await s.hit('restore')
   assert.equal(s.levels(),1)
 })
}
test('same displayed price after UTC season rollover cannot buy the next pass',async t=>{
 const now=Date.UTC(2027,0,1)
 t.mock.timers.enable({apis:['Date'],now})
 const s=await mount(t,{focus:'season'})
 await s.hit('shop-action')
 assert.ok(s.get('shop-confirm'))
 t.mock.timers.setTime(now+28*86400000)
 await s.hit('shop-confirm')
 assert.deepEqual(s.calls,[])
 assert.equal(s.levels(),0)
})
test('partial set and preview-only state have no available checkout',async t=>{
 const s=await mount(t,{focus:'dominion',owned:[mage],configured:false})
 assert.equal(s.get('shop-confirm'),undefined)
 assert.equal(s.get('shop-action'),undefined)
 await s.hit('restore')
 assert.deepEqual(s.calls,[])
 assert.equal(s.inventory.current,0)
 assert.equal(s.levels(),0)
})
test('a delayed check cannot transfer rights or sound to the next account',async t=>{
 const s=await mount(t)
 s.purchase=async()=>{throw {code:'2'}}
 await s.hit('shop-action')
 await s.hit('shop-confirm')
 const gate=Promise.withResolvers()
 s.verify=()=>gate.promise
 await s.hit('shop-action')
 s.signed=s.user='B'
 await s.update()
 s.rights=[mage]
 gate.resolve()
 await s.flush()
 assert.equal(s.levels(),0)
 assert.deepEqual(s.save.owned,[])
 assert.equal(s.inventory.current,0)
})
test('preflight discovers an unmirrored exact SKU once without invoking the mock sheet',async t=>{
 const s=await mount(t)
 await s.hit('shop-action')
 s.rights=[mage,mage]
 await s.hit('shop-confirm')
 assert.deepEqual(s.calls,[])
 assert.deepEqual(s.save.owned,[mage])
 assert.equal(s.levels(),1)
 await s.hit('shop-action')
 assert.equal(s.levels(),1)
})

test('changing the preview while a check is outstanding cannot redirect the cue',async t=>{
 const s=await mount(t)
 s.purchase=async()=>{throw {code:'2'}}
 await s.hit('shop-action')
 await s.hit('shop-confirm')
 const gate=Promise.withResolvers()
 s.verify=()=>gate.promise
 await s.hit('shop-action')
 const before=[...s.events]
 assert.ok(s.get('product-'+knight).disabled)
 await s.hit('product-'+knight)
 assert.deepEqual(s.events,before)
 s.rights=[knight]
 gate.resolve()
 await s.flush()
 assert.deepEqual(s.save.owned,[knight])
 assert.equal(s.levels(),0)
 assert.equal(s.get('product-'+mage).accessibilityState.selected,true)
})
