import {roles} from './progress.ts'
import {products,deliverable} from './catalog.ts'
const known=new Set(products.map(p=>p.id).filter(deliverable))
type StoreTransaction={is_sandbox?:boolean,refunded_at?:string|null,purchase_date?:string,expires_date?:string|null}
type Entitlement={product_identifier?:string,expires_date?:string|null,grace_period_expires_date?:string|null}
export type Subscriber={
 entitlements?: Record<string,Entitlement>
 subscriptions?:Record<string,StoreTransaction>
 non_subscriptions?:Record<string,StoreTransaction[]>
}
// Input comes solely from an authenticated RevenueCat v1 subscriber lookup.
// Entitlement removal is authoritative even for a non-expiring product.
export function rights(s:Subscriber,now:number,allowTest=false):string[]{
 if(!Number.isFinite(now)||!s?.entitlements||typeof s.entitlements!=='object')throw Error('Invalid store snapshot')
 const found=new Set<string>()
 for(const e of Object.values(s.entitlements)){
  const id=e?.product_identifier
  if(!id||!known.has(id)||e.expires_date===undefined)continue
  const exp=e.expires_date===null?Infinity:Date.parse(e.expires_date)
  if(!(exp>now||Date.parse(e.grace_period_expires_date??'')>now))continue
  const subscription=s.subscriptions?.[id]
  const isPlan=id==='plus-month'||id==='plus-year'
  if(isPlan!==!!subscription||isPlan&&e.expires_date===null)continue
  const items=subscription?[subscription]:s.non_subscriptions?.[id]??[]
  const paid=items.some(i=>i&&i.refunded_at==null&&(i.is_sandbox===false||allowTest&&i.is_sandbox===true)
      &&!!i.purchase_date&&Date.parse(i.purchase_date)<=now)
  if(paid)found.add(id)
 }
 return [...found].sort()
}
export function mirrorRights<T extends {skin:number,role:string,landmark?:string,owned:string[]}>(profile:T,owned:string[]){
 const allowed=owned.filter(id=>known.has(id))
 const month=new Date().getUTCMonth()
 const subscription=allowed.some(k=>k==='plus-month'||k==='plus-year')
 const monthly=subscription&&profile.skin===5+month&&profile.role===roles[month%4]
 const divine=profile.skin===4&&allowed.includes('divine-'+profile.role)
 const regular=Number.isInteger(profile.skin)&&profile.skin>=0&&profile.skin<4
 return {...profile,owned:allowed,skin:regular||monthly||divine?profile.skin:0,
   landmark:profile.landmark&&allowed.includes('capital-'+profile.landmark)?profile.landmark:undefined}
}
