import {deliverable,bundledRights,compareDominion,dominionParts,inventoryItem,matchesProduct,planStatus,products,seasonSku} from '../packages/game-core/catalog'
import {Platform} from 'react-native'
import {backend,configured,userId} from './cloud'

const key=Platform.OS==='ios'?process.env.EXPO_PUBLIC_REVENUECAT_IOS:Platform.OS==='android'?process.env.EXPO_PUBLIC_REVENUECAT_ANDROID:process.env.EXPO_PUBLIC_REVENUECAT_WEB
export const canBuy=configured&&!!key?.trim()
const unavailable='Preview only · store connection unavailable'
const pending='Store verification pending. Restore to check again.'
const changed='Store price changed. Reopen the shop to review it.'
const account='Account changed'
const manage='Manage billing in your original store.'
class StoreError extends Error{}
// This is a local stop on repeat payments, never proof of access. Keep one
// marker per account and SKU. Both Plus periods share one purchase decision.
const logical=(id:string)=>id.startsWith('season-')?'season':id
const pendingKey=(owner:string,id:string)=>'witlands.purchase.1.'+encodeURIComponent(owner)+'.'+(id.startsWith('plus-')?'plus':logical(id))
const fallback=new Map<string,string>()
let sheet:{owner:string,deleted:boolean}|undefined
function awaiting(owner:string,id:string){
 const key=pendingKey(owner,id)
 if(fallback.has(key))return fallback.get(key)
 try{return localStorage.getItem(key)}catch{return undefined}
}
export function purchasePending(owner:string|undefined,id:string){
 if(owner&&id==='dominion'&&dominionParts.some(piece=>awaiting(owner,piece)))return true
 if(owner&&dominionParts.includes(id)&&awaiting(owner,'dominion'))return true
 const pending=owner&&awaiting(owner,id)
 return !!pending&&(id!=='season'||pending===seasonSku())
}
function mark(owner:string,id:string){
 const key=pendingKey(owner,id)
 try{localStorage.setItem(key,id)}catch{fallback.set(key,id)}
}
function forget(owner:string,id:string){
 const key=pendingKey(owner,id)
 fallback.delete(key)
 try{localStorage.removeItem(key)}catch{/* Keep a failed removal conservative on reload. */}
}
// Only confirmed account deletion may discard unresolved purchases. Sign-out
// and empty server snapshots must leave them intact, including after restart.
export function clearPendingPurchases(owner:string){
 if(passQuote?.owner===owner)passQuote=undefined
 if(sheet?.owner===owner)sheet.deleted=true
 for(const {id} of products)if(deliverable(id))forget(owner,id)
}
// Provider errors can contain personal information. Only show known copy.
export function storeMessage(error:unknown){
 return error instanceof StoreError?error.message:unavailable
}
async function sameUser(owner:string){
 const {data,error}=await backend().auth.getSession()
 if(error||owner!==data.session?.user.id)throw new StoreError(account)
}
async function reconcile(owner:string,restore:boolean,claimMonth?:number):Promise<string[]>{
 try{
  await sameUser(owner)
  const {data,error}=await backend().functions.invoke('purchases',{body:{restore,claimMonth}})
  await sameUser(owner)
  if(error||!Array.isArray(data?.owned)||!data.owned.every((id:unknown)=>typeof id==='string'))throw new StoreError(pending)
  const owned=bundledRights([...new Set<string>(data.owned.filter(inventoryItem))])
  for(const id of owned)if(awaiting(owner,id)===id)forget(owner,id)
  return owned
 }catch(error){
  if(error instanceof StoreError)throw error
  throw new StoreError(pending)
 }
}
export async function refreshRights(user?:string):Promise<string[]>{
 if(!user||!configured)return []
 return reconcile(user,false)
}
export async function claimMonthly(owner:string,month:number){
 if(!owner||!configured||month!==new Date().getUTCMonth())throw new StoreError(unavailable)
 return reconcile(owner,false,month)
}

type Client=typeof import('react-native-purchases').default
// The SDK has one current identity. Keep login, quote, native sheet and
// reconciliation in one queue. Never queue a second transaction on double tap.
let tail:Promise<void>=Promise.resolve()
let transacting=false
async function withStore<T>(owner:string,run:(rc:Client,check:()=>Promise<void>)=>Promise<T>):Promise<T>{
 if(!canBuy||!key||!owner)throw new StoreError(unavailable)
 const work=tail.then(async()=>{
  if(await userId()!==owner)throw new StoreError(account)
  const {default:rc}=await import('react-native-purchases')
  const ready=await rc.isConfigured()
  await sameUser(owner)
  if(!ready)rc.configure({apiKey:key,appUserID:owner})
  else if(await rc.getAppUserID()!==owner){
   await sameUser(owner)
   await rc.logIn(owner)
  }
  async function check(){
   if(await rc.getAppUserID()!==owner)throw new StoreError(account)
   await sameUser(owner)
  }
  await check()
  const result=await run(rc,check)
  await check()
  return result
 })
 tail=work.then(()=>{},()=>{})
 return work
}

export async function billingPortal(owner:string){
 return withStore(owner,async rc=>{
  const link=(await rc.getCustomerInfo()).managementURL
  if(!link||!link.startsWith('https://'))throw new StoreError(manage)
  return link
 })
}

// A price string by itself cannot distinguish two equally priced seasons.
let passQuote:{owner:string,sku:string,price:string}|undefined
async function offers(rc:Client){
 const list=(await rc.getOfferings()).current?.availablePackages??[]
 return list.filter(({product:p})=>typeof p?.priceString==='string'&&matchesProduct(p))
}
export async function prices(owner:string):Promise<Record<string,string>>{
 if(!canBuy||!owner)return {}
 return withStore(owner,async rc=>{
   const list=await offers(rc)
   const pass=list.find(o=>o.product.identifier===seasonSku())?.product
   passQuote=pass?{owner,sku:pass.identifier,price:pass.priceString}:undefined
   return Object.fromEntries(list.map(p=>[logical(p.product.identifier),p.product.priceString]))
 })
}

export async function dominionQuote(owner:string,locale:string){
 if(!canBuy||!owner)return {}
 return withStore(owner,async rc=>compareDominion((await offers(rc)).map(o=>o.product),locale))
}

export async function checkout(owner:string,id?:string,price?:string,reviewing=()=>true):Promise<string[]>{
 if(transacting)throw new StoreError('Store verification pending')
 transacting=true
 try{
  if(id&&purchasePending(owner,id))return await reconcile(owner,false)
  const sku=id==='season'?seasonSku():id
  if(id!==undefined&&(!deliverable(id)||logical(id)!==id||id==='season'&&(!passQuote||passQuote.owner!==owner)))throw new StoreError('Preview only · purchases unavailable')
  function reviewQuote(){
   if(id==='season'&&(sku!==seasonSku()||passQuote?.owner!==owner||passQuote?.sku!==sku||passQuote?.price!==price))throw new StoreError(changed)
  }
  reviewQuote()
  return await withStore(owner,async(rc,check)=>{
   const restore=id===undefined
   if(!reviewing())throw new StoreError('Cancelled')
   if(restore||sku===undefined)await rc.restorePurchases()
   else{
    if(!price?.trim())throw new StoreError(changed)
    // A previous interrupted sale may have settled since this view opened.
    const owned=await reconcile(owner,false)
    if(owned.includes(sku)||id.startsWith('plus-')&&planStatus(owned,id))return owned
    if(sku==='dominion'&&dominionParts.some(piece=>owned.includes(piece)))throw new StoreError('You already have part of this set.')
    const offer=(await offers(rc)).find(o=>o.product.identifier===sku&&o.product.priceString===price)
    if(!offer)throw new StoreError(changed)
    await check()
    if(!reviewing())throw new StoreError('Cancelled')
    if(purchasePending(owner,id))return reconcile(owner,false)
    reviewQuote()
    sheet={owner,deleted:false}
    try{
     // Retain a hold if the app is killed in a native approval sheet. A
     // provider-reported cancellation releases it. A deferred payment or
     // already-owned product must go through reconciliation instead.
     mark(owner,sku)
     try{await rc.purchasePackage(offer)}
     catch(error){
      const reason=error as {userCancelled?:boolean,code?:string}
      if(reason?.userCancelled||!['6','20'].includes(String(reason?.code)))forget(owner,sku)
      throw error
     }
    }finally{sheet=undefined}
   }
   await check()
   return reconcile(owner,restore)
  })
 }catch(error){
  if(error instanceof StoreError)throw error
  if((error as {userCancelled?:boolean})?.userCancelled===true)throw new StoreError('Cancelled')
  throw new StoreError(pending)
 }finally{transacting=false}
}
