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
// RevenueCat supplies ISO dates. Avoid Date.parse coercing numbers or malformed
// calendar days into a different, apparently valid grant.
function timestamp(value:unknown) {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}(?:T.+(?:Z|[+-]\d\d:\d\d))?$/.test(value))return NaN
 const day=value.slice(0,10),midnight=Date.parse(day)
 return Number.isFinite(midnight)&&new Date(midnight).toISOString().slice(0,10)===day?Date.parse(value):NaN
}
// Input comes solely from an authenticated RevenueCat v1 subscriber lookup.
// Neither an entitlement alone nor a transaction alone establishes ownership.
export function rights(s:Subscriber,now:number,allowTest=false):string[]{
 if(!Number.isFinite(now)||!s?.entitlements||typeof s.entitlements!=='object'||Array.isArray(s.entitlements))throw Error('Invalid store snapshot')
 const found=new Set<string>()
 for(const e of Object.values(s.entitlements)){
  const id=e?.product_identifier
  if(!id||!known.has(id))continue
  const plan=id==='plus-month'||id==='plus-year'
  const exp=e.expires_date===null&&!plan?Infinity:timestamp(e.expires_date)
  const grace=plan&&exp<=now&&timestamp(e.grace_period_expires_date)>now
  if(!(exp>now||grace))continue
  const sub=s.subscriptions?.[id]
  if(plan!==!!sub)continue
  const items=sub?[sub]:s.non_subscriptions?.[id]
  if(!Array.isArray(items))continue
  const paid=items.some(i=>{
   if(!i||i.refunded_at!=null||!(i.is_sandbox===false||allowTest&&i.is_sandbox===true))return false
   const start=timestamp(i.purchase_date)
   if(!(start<=now&&start<exp))return false
   // Some providers omit the transaction expiry. When present it must
   // independently be active, or match the term receiving verified grace.
   if(i.expires_date===undefined||!plan&&i.expires_date===null)return true
   const end=timestamp(i.expires_date)
   return end>now||grace&&end===exp
  })
  if(paid)found.add(id)
 }
 return [...found].sort()
}
export function mirrorRights<T extends {skin:number,role:string,landmark?:string,owned:string[]}>(profile:T,owned:string[],now=Date.now()){
 const allowed=[...new Set(owned.filter(id=>known.has(id)))]
 const month=new Date(now).getUTCMonth()
 const subscription=allowed.some(k=>k==='plus-month'||k==='plus-year')
 const monthly=subscription&&profile.skin===5+month&&profile.role===roles[month%4]
 const divine=profile.skin===4&&allowed.includes('divine-'+profile.role)
 const regular=Number.isInteger(profile.skin)&&profile.skin>=0&&profile.skin<4
 return {...profile,owned:allowed,skin:regular||monthly||divine?profile.skin:0,
   landmark:profile.landmark&&allowed.includes('capital-'+profile.landmark)?profile.landmark:undefined}
}
