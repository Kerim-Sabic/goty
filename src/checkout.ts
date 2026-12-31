import {deliverable,matchesProduct} from '../packages/game-core/catalog'
import {Platform} from 'react-native'
import {backend,configured,userId} from './cloud'
const key=Platform.OS==='ios'?process.env.EXPO_PUBLIC_REVENUECAT_IOS:Platform.OS==='android'?process.env.EXPO_PUBLIC_REVENUECAT_ANDROID:process.env.EXPO_PUBLIC_REVENUECAT_WEB
export const canBuy=configured&&!!key
let active:string|undefined
export async function refreshRights(user?:string):Promise<string[]>{
 if(!user||!configured)return []
 const {data,error}=await backend().functions.invoke('purchases',{body:{restore:false}})
 if(error||!Array.isArray(data?.owned)||user!==(await backend().auth.getSession()).data.session?.user.id)throw Error('Store verification pending')
 return data.owned
}
export async function billingPortal(){
 const rc=await store()
 const link=(await rc.getCustomerInfo()).managementURL
 if(!link||!link.startsWith('https://'))throw Error('Manage billing in your original store.')
 return link
}
async function store(){
 if(!key||!configured)throw Error('Preview only · store connection unavailable')
 const id=await userId()
 const {default:RC}=await import('react-native-purchases')
 if(active===undefined)RC.configure({apiKey:key,appUserID:id})
 else if(active!==id)await RC.logIn(id)
 active=id
 return RC
}
async function list(){
 const rc=await store()
 return (await rc.getOfferings()).current?.availablePackages??[]
}
export async function prices(){
 if(!canBuy)return {}
 return Object.fromEntries((await list()).filter(p=>matchesProduct(p.product)).map(p=>[p.product.identifier,p.product.priceString]))
}
async function userIdIfConfigured(){
 if(!canBuy)throw Error('Preview only · store connection unavailable')
 return userId()
}
export async function checkout(id?:string,price?:string):Promise<string[]>{
 const player=await userIdIfConfigured()
 const rc=await store()
 if(player!==active)throw Error('Account changed')
 if(!id)await rc.restorePurchases()
 else{
  if(!deliverable(id))throw Error('Preview only · purchases unavailable')
  const offer=(await list()).find(o=>o.product.identifier===id)
  if(!offer||!matchesProduct(offer.product)||offer.product.priceString!==price)throw Error('Store price changed. Reopen the shop to review it.')
  if(player!==active||player!==await userId())throw Error('Account changed')
  await rc.purchasePackage(offer)
 }
 const {data,error}=await backend().functions.invoke('purchases',{body:{restore:!id}})
 if(error||!Array.isArray(data?.owned)||player!==await userId())throw Error('Store verification pending. Restore to check again.')
 return data.owned
}
