import {test,after,beforeEach} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {rights,mirrorRights} from '../packages/game-core/receipts.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {deliverable,dominionParts,compareDominion,products,tiers,seasonSku} from '../packages/game-core/catalog.ts'
import {activeEmblem,archiveRound,historyStats} from '../packages/game-core/plus.ts'
import {monthNames,monthlyOutfit,chooseMonthly,outfitAsset} from '../packages/game-core/monthly.ts'
import {mayWear,worn,settleSeason} from '../packages/game-core/achievements.ts'

// Run the actual checkout module with only its platform, cloud and native SDK
// boundaries replaced. Nothing connects to a service or opens a payment sheet.
const owner='player-a',other='player-b',sku='divine-mage',quote='€9.99'
const cosmetic={identifier:sku,priceString:quote,subscriptionPeriod:null,productCategory:'NON_SUBSCRIPTION'}
const monthly={identifier:'plus-month',priceString:'5,99 €',subscriptionPeriod:'P1M',productCategory:'SUBSCRIPTION'}
let state
const rc={
 isConfigured:async()=>!!state.active,
 configure:({appUserID})=>{state.active=appUserID},
 getAppUserID:async()=>state.active,
 logOut:async()=>{state.calls.push(['detach',state.active]);await state.detach?.();state.active='anonymous'},
 logIn:async user=>{state.active=user;await state.login?.()},
 getOfferings:async()=>{
  await state.list?.()
  return {current:{availablePackages:state.offers.map(product=>({product}))}}
 },
 purchasePackage:async({product})=>{
  state.calls.push(['buy',state.active,product.identifier])
  if(state.purchase)return state.purchase()
  state.owned=[...state.owned,product.identifier]
  return {customerInfo:{entitlements:{active:{deluxe:{}}}}}
 },
 restorePurchases:async()=>{
  state.calls.push(['restore',state.active])
  await state.restore?.()
  return {entitlements:{active:{deluxe:{}}}}
 },
 getCustomerInfo:async()=>{
  await state.manage?.()
  return {managementURL:state.link}
 }
}
const cloud={
 auth:{getSession:async()=>({data:{session:{user:{id:state.user}}}})},
 functions:{invoke:async(name,{body})=>{
  assert.equal(name,'purchases')
  state.verifications.push([state.user,body.restore])
  await state.verify?.()
  return {data:{owned:state.owned},error:state.error}
 }}
}
globalThis.__witlandsStore={rc,cloud,user:async forStore=>{if(forStore&&state.erasing)throw Error('pending');return state.user}}
const replacements=new Map([
 ['react-native',"export const Platform={OS:'web'}"],
 ['react-native-purchases','export default globalThis.__witlandsStore.rc'],
 ['./cloud','export const configured=true,backend=()=>globalThis.__witlandsStore.cloud,userId=globalThis.__witlandsStore.user']
])
const hooks=registerHooks({resolve(name,context,next){
 if(context.parentURL?.split('?')[0].endsWith('/src/checkout.ts')){
  if(replacements.has(name))return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(replacements.get(name))}
  if(name.endsWith('/catalog'))return next(name+'.ts',context)
 }
 return next(name,context)
}})
const env='EXPO_PUBLIC_REVENUECAT_WEB'
const original=process.env[env]
process.env[env]='local-fixture'
const {prices,checkout,refreshRights,billingPortal,storeMessage,purchasePending,clearPendingPurchases,detachForDeletion}=await import('../src/checkout.ts')
if(original===undefined)delete process.env[env]
else process.env[env]=original
after(()=>{hooks.deregister();delete globalThis.__witlandsStore})
beforeEach(t=>{
 const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),disk=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
   setItem:(k,v)=>disk.set(k,v),getItem:k=>disk.get(k)??null,removeItem:k=>disk.delete(k)
 }})
 t.after(()=>{if(prior)Object.defineProperty(globalThis,'localStorage',prior);else delete globalThis.localStorage})
 state={user:owner,offers:[cosmetic,monthly],calls:[],verifications:[],owned:[],link:'https://example.invalid/manage'}})

test('the founder set is eligible, no charge for unfinished previews or stale store terms',async()=>{
 assert.deepEqual(products.filter(p=>deliverable(p.id)).map(p=>p.id),[
  'divine-knight','divine-mage','divine-rogue','divine-barbarian','capital-sun','capital-moon','dominion','starter','season','plus-month','plus-year'
 ])
 for(const {id} of products.filter(p=>!deliverable(p.id))){
  state.offers.push({...cosmetic,identifier:id})
  await assert.rejects(checkout(owner,id,quote),/Preview only/)
 }
 assert.deepEqual(await prices(owner),{[sku]:quote,'plus-month':monthly.priceString})
 await assert.rejects(checkout(owner,sku,'$10'),/price changed/)
 await assert.rejects(checkout(owner,sku,''),/price changed/)
 state.offers=[{...monthly,subscriptionPeriod:'P1Y'},{...cosmetic,priceString:null}]
 assert.deepEqual(await prices(owner),{})
 await assert.rejects(checkout(owner,'plus-month',monthly.priceString),/price changed/)
 assert.deepEqual(state.calls,[])
})

test('complete collection requires actual prices and blocks overlapping or already-owned purchases',async()=>{
 const rows=['dominion',...dominionParts].map((identifier,i)=>({...cosmetic,identifier,currencyCode:'EUR',price:i?2:10,priceString:i?'€2':'€10'}))
 assert.deepEqual(compareDominion(rows,'en'),{price:'€10',total:'€12.00',saving:'€2.00'})
 assert.deepEqual(compareDominion(rows.slice(0,6)),{price:'€10'})
 assert.deepEqual(compareDominion(rows.map((p,i)=>i===3?{...p,currencyCode:'USD'}:p)),{price:'€10'})
 state.offers=rows
 state.owned=[sku]
 await assert.rejects(checkout(owner,'dominion','€10'),/part of this set/)
 assert.equal(state.calls.length,0)
 state.owned=[]
 state.purchase=async()=>({})
 await checkout(owner,'dominion','€10')
 assert.ok(purchasePending(owner,sku))
 await checkout(owner,sku,'€2')
 assert.equal(state.calls.length,1)
 state.owned=['dominion']
 const rights=await checkout(owner,sku,'€2')
 assert.ok(dominionParts.every(id=>rights.includes(id)))
 assert.equal(purchasePending(owner,sku),false)
 await checkout(owner,sku,'€2')
 assert.equal(state.calls.length,1)
 state.owned=[]
 await checkout(owner,sku,'€2')
 assert.equal(purchasePending(owner,'dominion'),true)
 await checkout(owner,'dominion','€10')
 assert.equal(state.calls.length,2)
 clearPendingPurchases(owner)
})

test('an undated quote cannot open pass sales, but a legacy receipt restores',async()=>{
 state.offers.push({...cosmetic,identifier:'season'})
 assert.equal((await prices(owner)).season,undefined)
 await assert.rejects(checkout(owner,'season',quote),/Preview only/)
 state.owned=['season']
 assert.deepEqual(await checkout(owner),['season'])
 assert.deepEqual(state.calls,[['restore',owner]])
})

test('pass quotes bind to this account and exact UTC period, even for the same price',async t=>{
 const now=Date.parse('2026-12-31T20:00Z')
 t.mock.method(Date,'now',()=>now)
 const previous=seasonSku(now-28*86400000),current=seasonSku(now)
 state.offers=[previous,current,'season'].map(identifier=>({...cosmetic,identifier}))
 state.owned=[previous,'season']
 assert.deepEqual(await prices(owner),{season:quote})
 await assert.rejects(checkout(other,'season',quote),/Preview only/)
 await assert.rejects(checkout(owner,current,quote),/Preview only/)
 assert.deepEqual(await checkout(owner,'season',quote),[previous,'season',current])
 assert.deepEqual(await checkout(owner,'season',quote),[previous,'season',current])
 Date.now.mock.mockImplementation(()=>now+28*86400000)
 state.offers.push({...cosmetic,identifier:seasonSku()})
 await assert.rejects(checkout(owner,'season',quote),/price changed/)
 assert.deepEqual(state.calls,[['buy',owner,current]])
})

test('one First Flight receipt covers every class and supports deferred approval, restore and refund',async()=>{
 const intro={...cosmetic,identifier:'starter',priceString:'1,99 €'}
 state.offers=[intro]
 const {starter}=await prices(owner)
 assert.equal(starter,intro.priceString)
 state.purchase=async()=>{throw {code:'20'}}
 await assert.rejects(checkout(owner,'starter',starter),/pending/)
 assert.equal(purchasePending(owner,'starter'),true)
 assert.deepEqual(await checkout(owner,'starter',starter),[])
 state.owned=['starter']
 const restored=await checkout(owner)
 assert.equal(purchasePending(owner,'starter'),false)
 assert.deepEqual(await checkout(owner,'starter',starter),['starter'])
 for(const role of ['knight','mage','rogue','barbarian']){
  const worn=mirrorRights({...init(),role,skin:17},restored)
  assert.equal(outfitAsset(role,worn.skin),'first-flight/'+role)
  assert.equal(mirrorRights(worn,[]).skin,0)
 }
 assert.deepEqual(state.calls,[['buy',owner,'starter'],['restore',owner]])
})

test('purchase only mirrors the server, double taps and retries never repurchase',async()=>{
 const first=checkout(owner,sku,quote)
 await assert.rejects(checkout(owner,sku,quote),/pending/)
 await assert.rejects(checkout(owner),/pending/)
 assert.deepEqual(await first,[sku])
 assert.deepEqual(await checkout(owner,sku,quote),[sku])
 state.owned=['plus-year']
 assert.deepEqual(await checkout(owner,'plus-month',monthly.priceString),['plus-year'])
 assert.deepEqual(state.calls,[['buy',owner,sku]])
 state.owned=[sku,'retired',sku]
 assert.deepEqual(await checkout(owner),[sku])
 assert.deepEqual(state.verifications.at(-1),[owner,true])
 state.owned=[]
 assert.deepEqual(await checkout(owner),[])
 assert.deepEqual(await refreshRights(owner),[])
 assert.deepEqual(await refreshRights(),[])
})

test('an interrupted sale reconciles on retry and cancellation does not reveal SDK details',async()=>{
 state.purchase=async()=>{state.owned=[sku];state.error=true}
 await assert.rejects(checkout(owner,sku,quote),/pending/)
 state.error=false
 assert.deepEqual(await checkout(owner,sku,quote),[sku])
 assert.equal(state.calls.length,1)
 state.owned=[]
 state.purchase=async()=>{throw {userCancelled:true,message:'provider details'}}
 await assert.rejects(checkout(owner,sku,quote),/Cancelled/)
 assert.equal(storeMessage(Error('provider details')),'Preview only · store connection unavailable')
 state.owned=[sku,{}]
 await assert.rejects(refreshRights(owner),/pending/)
})

test('a store problem can follow payment, and only verified proof releases the hold',async()=>{
 for(const code of ['2',2,'6',20]){
   state.calls=[];state.owned=[]
   state.purchase=async()=>{throw {code,message:'private provider details'}}
   await assert.rejects(checkout(owner,sku,quote),/pending/)
   assert.equal(purchasePending(owner,sku),true)
   assert.deepEqual(await checkout(owner,sku,quote),[])
   assert.equal(state.calls.length,1)
   state.owned=[sku]
   assert.deepEqual(await refreshRights(owner),[sku])
   assert.equal(purchasePending(owner,sku),false)
 }
})

test('ambiguous SDK errors keep one durable hold until the exact purchase is confirmed',async()=>{
 for(const error of [{code:10},{code:'0'},{code:12},{code:16},{code:20,userCancelled:true},
   {code:'2',userCancelled:true},new TypeError('Failed to fetch'),{},null]){
  state.calls=[];state.owned=[]
  state.purchase=async()=>{throw error}
  await assert.rejects(checkout(owner,sku,quote),/verification pending/)
  assert.equal(purchasePending(owner,sku),true)
  assert.deepEqual(await checkout(owner),[])
  assert.deepEqual(await checkout(owner,sku,quote),[])
  assert.equal(state.calls.filter(([action])=>action==='buy').length,1)
  assert.equal(purchasePending(owner,sku),true)
  state.owned=[sku]
  assert.deepEqual(await refreshRights(owner),[sku])
  assert.equal(purchasePending(owner,sku),false)
 }
})

test('blocked purchases and unavailable offers leave no phantom pending transaction',async()=>{
 for(const code of [3,'5',18]){
  state.purchase=async()=>{throw {code}}
  await assert.rejects(checkout(owner,sku,quote),/unavailable/)
  assert.equal(purchasePending(owner,sku),false)
 }
})

test('cancelled SDK code alone clears the hold and preserves a deliberate retry',async()=>{
 state.purchase=async()=>{throw {code:'1'}}
 await assert.rejects(checkout(owner,sku,quote),/Cancelled/)
 assert.equal(purchasePending(owner,sku),false)
 state.purchase=undefined
 assert.deepEqual(await checkout(owner,sku,quote),[sku])
})

test('an unwritable purchase marker blocks the sheet while restore remains available',async()=>{
 for(const write of [()=>{throw Error('quota')},()=>{}]){
   localStorage.setItem=write
   await assert.rejects(checkout(owner,sku,quote),/Allow storage/)
 }
 assert.equal(state.calls.length,0)
 assert.deepEqual(await checkout(owner),[])
 assert.deepEqual(state.calls,[['restore',owner]])
})

test('delayed positive proof never opens another payment sheet for either Plus period',async()=>{
 const annual={...monthly,identifier:'plus-year',priceString:'29,99 €',subscriptionPeriod:'P1Y'}
 state.offers.push(annual)
 state.purchase=async()=>({customerInfo:{activeSubscriptions:[monthly.identifier]}})
 assert.deepEqual(await checkout(owner,monthly.identifier,monthly.priceString),[])
 assert.deepEqual(await checkout(owner,annual.identifier,annual.priceString),[])
 assert.deepEqual(await checkout(owner,monthly.identifier,monthly.priceString),[])
 assert.deepEqual(await checkout(owner),[])
 assert.deepEqual(state.calls,[['buy',owner,'plus-month'],['restore',owner]])
 state.user=other
 state.purchase=undefined
 assert.deepEqual(await checkout(other,annual.identifier,annual.priceString),['plus-year'])
 state.user=owner
 state.owned=[]
 assert.deepEqual(await checkout(owner,annual.identifier,annual.priceString),[])
 state.owned=['plus-month']
 assert.deepEqual(await checkout(owner,annual.identifier,annual.priceString),['plus-month'])
 assert.deepEqual(state.calls.filter(x=>x[0]==='buy'),[['buy',owner,'plus-month'],['buy',other,'plus-year']])
})

test('a purchase confirmed during sign out stays with the buyer until verified',async()=>{
 state.purchase=async()=>{state.user=other;return {customerInfo:{}}}
 await assert.rejects(checkout(owner,sku,quote),/Account changed/)
 state.user=owner
 state.purchase=undefined
 assert.deepEqual(await checkout(owner,sku,quote),[])
 state.owned=[sku]
 assert.deepEqual(await refreshRights(owner),[sku])
 assert.equal(state.calls.length,1)
})

test('a cold restart retains only the unverified SKU and blocks both Plus terms until proof',async t=>{
 const disk=new Map()
 const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  setItem:(key,value)=>disk.set(key,value),getItem:key=>disk.get(key)??null,removeItem:key=>disk.delete(key)
 }})
 t.after(()=>{if(prior)Object.defineProperty(globalThis,'localStorage',prior);else delete globalThis.localStorage})
 state.purchase=async()=>({customerInfo:{}})
 assert.deepEqual(await checkout(owner,monthly.identifier,monthly.priceString),[])
 assert.deepEqual(await checkout(owner,sku,quote),[])
 assert.equal(purchasePending(owner,'plus-year'),true)
 assert.equal(purchasePending(other,'plus-month'),false)
 process.env[env]='local-fixture'
 const fresh=await import('../src/checkout.ts?restart').finally(()=>{
  if(original===undefined)delete process.env[env]
  else process.env[env]=original
 })
 assert.deepEqual(await fresh.checkout(owner,'plus-year','29,99 €'),[])
 assert.deepEqual(await fresh.checkout(owner,sku,quote),[])
 assert.deepEqual(await fresh.checkout(owner),[])
 assert.equal(fresh.purchasePending(owner,sku),true)
 assert.equal(fresh.purchasePending(owner,'plus-month'),true)
 assert.equal(fresh.purchasePending(owner,'season'),false)
 assert.equal(state.calls.filter(c=>c[0]==='buy').length,2)
 state.owned=[sku]
 await fresh.refreshRights(owner)
 assert.equal(fresh.purchasePending(owner,sku),false)
 assert.equal(fresh.purchasePending(owner,'plus-year'),true)
 state.user=other
 state.owned=[]
 await fresh.checkout(other,monthly.identifier,monthly.priceString)
 fresh.clearPendingPurchases(other)
 assert.equal(fresh.purchasePending(other,'plus-month'),false)
 assert.equal(fresh.purchasePending(owner,'plus-month'),true)
 state.user=owner
 state.owned=['plus-month']
 await fresh.refreshRights(owner)
 assert.equal(disk.size,0)
})

test('confirmed deletion cannot be undone by a late native success',async()=>{
 state.purchase=async()=>{clearPendingPurchases(owner);state.user=other;return {customerInfo:{}}}
 await assert.rejects(checkout(owner,sku,quote),/Account changed/)
 assert.equal(purchasePending(owner,sku),false)
})

test('a stale or absent owner cannot restore, see billing, buy or accept late proof',async()=>{
 state.user=other
 await assert.rejects(checkout(owner),/Account changed/)
 await assert.rejects(billingPortal(owner),/Account changed/)
 await assert.rejects(checkout(owner,sku,quote),/Account changed/)
 await assert.rejects(checkout(''),/unavailable/)
 state.user=owner
 state.list=()=>{state.user=other}
 await assert.rejects(checkout(owner,sku,quote),/Account changed/)
 assert.deepEqual(state.calls,[])
 state.user=owner
 state.manage=()=>{state.user=other}
 await assert.rejects(billingPortal(owner),/Account changed/)
 state.user=owner
 state.verify=()=>{state.user=other}
 await assert.rejects(refreshRights(owner),/Account changed/)
 state.user=owner
 state.active=other
 state.login=()=>{state.user=other}
 await assert.rejects(checkout(owner),/Account changed/)
 assert.deepEqual(state.calls,[])
})

test('leaving the review before the native prompt cancels a pending operation',async()=>{
 let reviewing=true
 state.list=()=>{reviewing=false}
 await assert.rejects(checkout(owner,sku,quote,()=>reviewing),/Cancelled/)
 await assert.rejects(checkout(owner,undefined,undefined,()=>reviewing),/Cancelled/)
 assert.deepEqual(state.calls,[])
})

test('store identity cannot switch inside an in-flight restore',async()=>{
 const entered=Promise.withResolvers(),finish=Promise.withResolvers()
 state.restore=async()=>{entered.resolve();await finish.promise}
 const restore=checkout(owner)
 await entered.promise
 state.user=other
 const next=prices(other)
 finish.resolve()
 await assert.rejects(restore,/Account changed/)
 assert.deepEqual(await next,{[sku]:quote,'plus-month':monthly.priceString})
 assert.deepEqual(state.calls,[['restore',owner]])
 assert.deepEqual(state.verifications,[])
 assert.equal(state.active,other)
 assert.equal(await billingPortal(other),state.link)
 state.link='http://example.invalid'
 await assert.rejects(billingPortal(other),/Manage billing/)
})

const jan=Date.UTC(2027,0,1)
test('refund, exact expiry, grace and malformed snapshots fail closed',()=>{
 const plan='plus-month',tx={is_sandbox:false,purchase_date:'2026-12-20T02:45:00Z',expires_date:'2027-01-01T00:00:00Z'}
 const term={product_identifier:plan,expires_date:tx.expires_date}
 const check=(delta={},receipt={},now=jan)=>rights({entitlements:{plus:{...term,...delta}},subscriptions:{[plan]:{...tx,...receipt}}},now)
 assert.deepEqual(check({}, {},jan-1),[plan])
 assert.deepEqual(check(),[])
 const grace={grace_period_expires_date:'2027-01-04'}
 assert.deepEqual(check(grace),[plan])
 assert.deepEqual(check(grace,{},jan+3*86400000),[])
 assert.deepEqual(check(grace,{refunded_at:'2026-12-29'}),[])
 assert.deepEqual(check(grace,{expires_date:'2026-12-30'}),[])
 assert.deepEqual(check({expires_date:'2027-01-05'}),[])
 for(const d of [null,'2026-12-32','junk',123,'2026-02-30',false]){
  assert.deepEqual(check({...grace,expires_date:d}),[])
  assert.deepEqual(check(grace,{purchase_date:d}),[])
 }
 assert.deepEqual(rights({entitlements:{skin:{product_identifier:sku,expires_date:null}},non_subscriptions:{[sku]:tx}},jan),[])
 assert.throws(()=>rights({entitlements:[]},jan))
})

test('all 40 pins require actual play, 10 remain free and paid access grants no score, scout or XP',()=>{
 const world={start:jan,awards:[]}
 const users=[[],[seasonSku(jan),'plus-year',sku,'capital-moon']].map(owned=>{
  const s={...init(),owned}
  return {...s,keepsakes:settleSeason(s,world,'local')}
 })
 const access=s=>tiers.filter(t=>mayWear(s,t.id)).length
 assert.deepEqual(users.map(access),[0,0])
 for(let i=0;i<40;i++){
  const entry={game:'scale',day:'2027-01-01',score:83,seed:i,mode:'endless',ms:2100}
  for(const [k,s] of users.entries()){
   const next=reward(s,entry)
   users[k]={...next,keepsakes:settleSeason(next,world,'local')}
  }
  assert.deepEqual({...users[1],owned:[]},users[0])
  assert.deepEqual(users.map(access),[Math.floor((i+1)/4),i+1])
 }
 const [free,paid]=users
 const shown={...paid,keepsakes:{...paid.keepsakes,pin:39},skin:4,role:'mage',landmark:'moon',emblem:{mark:3,ink:3}}
 assert.equal(worn(shown).id,39)
 const refunded=mirrorRights(shown,[])
 assert.equal(worn(refunded),undefined)
 assert.equal(activeEmblem(refunded),undefined)
 assert.equal(historyStats(refunded,'scale'),undefined)
 assert.equal(archiveRound(refunded,'scale','2027-01-01',jan+86400000),undefined)
 assert.equal(refunded.skin,0)
 assert.equal(refunded.landmark,undefined)
 assert.equal(refunded.xp,free.xp)
 assert.equal(access(refunded),10)
 const newSeason={...shown,keepsakes:settleSeason(shown,{start:jan+28*86400000,awards:[]},'local')}
 assert.equal(worn(newSeason).id,39)
 assert.equal(access(newSeason),40)
})

test('outfit access follows UTC month, role and active Plus while permanent skins survive',()=>{
 const owned=['plus-month'],s={...init(),owned}
 const dec=monthlyOutfit(11),look=chooseMonthly(s,11,jan-1)
 assert.equal(look.skin,dec.skin)
 const wearing={...s,...look}
 assert.equal(mirrorRights(wearing,owned,jan-1).skin,dec.skin)
 assert.equal(mirrorRights(wearing,owned,jan).skin,0)
 assert.equal(mirrorRights({...wearing,role:'knight'},owned,jan-1).skin,0)
 assert.equal(mirrorRights(wearing,[],jan-1).skin,0)
 assert.equal(mirrorRights({...wearing,skin:2},[],jan).skin,2)
 assert.equal(outfitAsset('mage',1.25),'wardrobe/mage-0')
 assert.deepEqual(mirrorRights(s,[sku,sku,'retired'],jan).owned,[sku])
})

test('archive and outfits have twelve named months in all four languages',()=>{
 assert.deepEqual(Object.keys(monthNames),['en','bs','hr','sr'])
 for(const names of Object.values(monthNames)){
  assert.equal(new Set(names).size,12)
  assert.ok(names.every(name=>/^\p{L}+$/u.test(name)))
 }
 assert.equal(monthNames.bs[0],'Januar')
 assert.equal(monthNames.hr[11],'Prosinac')
 assert.equal(monthNames.sr[11],'Децембар')
})

test('deletion releases only the matching store account, before the server request',async()=>{
 state.active=owner
 await detachForDeletion(owner,async()=>state.calls.push(['request',state.active]))
 assert.deepEqual(state.calls,[['detach',owner],['request','anonymous']])
 state.calls=[]
 state.active='another-player'
 await detachForDeletion(owner,async()=>state.calls.push(['request',state.active]))
 assert.deepEqual(state.calls,[['request','another-player']])
})

test('store operations cannot reattach an erasing identity or delete after a session switch',async()=>{
 state.active=owner
 state.detach=async()=>{state.user='another-player'}
 let attempts=0
 await assert.rejects(detachForDeletion(owner,async()=>{attempts++}))
 assert.equal(attempts,0)
 state.user=owner
 state.erasing=true
 await assert.rejects(billingPortal(owner))
 assert.equal(state.active,'anonymous')
})
