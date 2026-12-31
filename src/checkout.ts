import {deliverable,matchesProduct,planStatus} from '../packages/game-core/catalog'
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
// Provider errors can contain personal information. Only show known copy.
export function storeMessage(error:unknown){
 return error instanceof StoreError?error.message:unavailable
}
async function sameUser(owner:string){
 const {data,error}=await backend().auth.getSession()
 if(error||owner!==data.session?.user.id)throw new StoreError(account)
}
async function reconcile(owner:string,restore:boolean):Promise<string[]>{
 try{
  await sameUser(owner)
  const {data,error}=await backend().functions.invoke('purchases',{body:{restore}})
  await sameUser(owner)
  if(error||!Array.isArray(data?.owned)||!data.owned.every((id:unknown)=>typeof id==='string'))throw new StoreError(pending)
  return [...new Set<string>(data.owned.filter(deliverable))]
 }catch(error){
  if(error instanceof StoreError)throw error
  throw new StoreError(pending)
 }
}
export async function refreshRights(user?:string):Promise<string[]>{
 if(!user||!configured)return []
 return reconcile(user,false)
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

async function offers(rc:Client){
 const list=(await rc.getOfferings()).current?.availablePackages??[]
 return list.filter(({product:p})=>typeof p?.priceString==='string'&&matchesProduct(p))
}
export async function prices(owner:string):Promise<Record<string,string>>{
 if(!canBuy||!owner)return {}
 return withStore(owner,async rc=>Object.fromEntries((await offers(rc)).map(p=>[p.product.identifier,p.product.priceString])))
}

export async function checkout(owner:string,id?:string,price?:string,reviewing=()=>true):Promise<string[]>{
 if(transacting)throw new StoreError('Store verification pending')
 if(id!==undefined&&!deliverable(id))throw new StoreError('Preview only · purchases unavailable')
 transacting=true
 try{
  return await withStore(owner,async(rc,check)=>{
   const restore=id===undefined
   if(!reviewing())throw new StoreError('Cancelled')
   if(restore)await rc.restorePurchases()
   else{
    if(!price?.trim())throw new StoreError(changed)
    // A previous interrupted sale may have settled since this view opened.
    const owned=await reconcile(owner,false)
    if(owned.includes(id)||id.startsWith('plus-')&&planStatus(owned,id))return owned
    const offer=(await offers(rc)).find(o=>o.product.identifier===id&&o.product.priceString===price)
    if(!offer)throw new StoreError(changed)
    await check()
    if(!reviewing())throw new StoreError('Cancelled')
    await rc.purchasePackage(offer)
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
