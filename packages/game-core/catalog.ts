import {roles,type Role} from './roles.ts'
import {seasonDates,seasonSku} from './seasons.ts'
export {seasonSku}
export type Product={id:string,title:string,about:string,price:string,art:string,hero?:Role,animation?:string}
export const dominionParts=[...roles.map(role=>'divine-'+role),'capital-sun','capital-moon']
export const hasDominion=(owned:string[])=>owned.includes('dominion')||dominionParts.every(id=>owned.includes(id))
export const bundledRights=(owned:string[])=>owned.includes('dominion')?[...new Set([...owned,...dominionParts])]:owned
export type StoreRate={identifier:string,priceString:string,price?:number,currencyCode?:string}
// A comparison is valid only when the same offering lists all six individual
// prices in the same currency. Never use fallback catalog prices to claim a saving.
export function compareDominion(rows:StoreRate[],locale?:string){
 const rates=['dominion',...dominionParts].map(id=>rows.find(r=>r.identifier===id))
 const quote=rates[0],currency=quote?.currencyCode
 if(!quote?.priceString?.trim())return {}
 const single={price:quote.priceString}
 if(!currency||!/^[A-Z]{3}$/.test(currency)||!rates.every(r=>r&&r.priceString?.trim()&&r.currencyCode===currency&&
   typeof r.price==='number'&&Number.isFinite(r.price)&&r.price>0))return single
 try{
  const format=new Intl.NumberFormat(locale,{style:'currency',currency})
  const scale=10**(format.resolvedOptions().maximumFractionDigits??2)
  const [price,...pieces]=rates.map(item=>Math.round(item!.price!*scale))
  const total=pieces.reduce((a,b)=>a+b,0)
  if(!(Number.isSafeInteger(total)&&price>0&&total>price))return single
  return {...single,total:format.format(total/scale),saving:format.format((total-price)/scale)}
 }catch{return single}
}
export const products:Product[]=[
 ...roles.map((hero,i)=>({id:'divine-'+hero,hero,title:['Ivory Seraph','Star Keeper','Aurora Veil','Rose Sun'][i],price:'€9.99',art:'divine/'+hero,about:'Celestial '+hero+' · wings, weapon and halo',animation:'divine/'+hero+'-loop'})),
 ...['sun','moon'].map((name,i)=>({id:'capital-'+name,title:i?'Moon Sanctuary':'Sun Throne',price:'€14.99',art:'celestial/'+name,animation:'celestial/'+name+'-loop',about:'Animated capital · visible on your map'})),
 {id:'dominion',title:'Celestial Dominion',about:'Four celestial heroes and both animated capitals',price:'€34.99',art:'divine/knight'},
 {id:'starter',title:'First Flight',about:'Four outfits, flag, capture effect, profile frame and victory pose',price:'€1.99',art:'first-flight/knight'},
 {id:'season',title:'Season Pass',about:'Forty tiers of cosmetics. Preview every tier.',price:'€5.99',art:'realm/57'},
 {id:'deluxe',title:'Season Pass Deluxe',about:'Pass, landmark skin and a crew gift',price:'€12.99',art:'realm/49'},
 {id:'plus-month',title:'Witlands Plus',about:'Daily archive, detailed stats, larger private rooms, custom emblem and a monthly look',price:'€4.99 / month',art:'icons/crown'},
 {id:'plus-year',title:'Witlands Plus',about:'Daily archive, detailed stats, larger private rooms, custom emblem and a monthly look',price:'€29.99 / year',art:'icons/crown'},
 {id:'festival',title:'Crew festival',about:'Matching apparel for the crew and your name on the banner',price:'€9.99',art:'realm/56'},
 {id:'comet',title:'Comet trail',about:'Starlight on the lasso, catapult and capture',price:'€2.99',art:'siege/projectile'},
 {id:'monument',title:'Your monument',about:'A named statue on this season’s map',price:'€24.99',art:'realm/44'},
 {id:'castle-hills',title:'Hilltop keep',about:'Meadow capital skin',price:'€4.99',art:'realm/0'},
 {id:'falcon',title:'Sky ranger',about:'Outfit, bow, bird and victory move',price:'€3.99',art:'wardrobe/rogue-0'}
]
// A receipt names the exact season, including when restored on a later date.
export function passWindow(id:string){
 if(!/^season-\d{4}-\d{2}-\d{2}$/.test(id))return
 const start=Date.parse(id.slice(7))
 if(Number.isFinite(start)&&seasonSku(start)===id)return seasonDates(start)
}
// A legacy pass can still appear in purchase history but can never be quoted.
export function deliverable(id:string){
 return !!passWindow(id)||products.some(p=>p.id===id&&(!!p.animation||id==='starter'||id==='dominion'||id==='season'||id==='plus-month'||id==='plus-year'))
}
// Claims are collected looks. They have no storefront product or price.
export function inventoryItem(id:string){
 return typeof id==='string'&&(deliverable(id)||/^monthly-(?:[0-9]|1[01])$/.test(id))
}
// The provider must quote the exact billing interval advertised on the card.
export function matchesProduct(p:{identifier:string,priceString:string,subscriptionPeriod:string|null,productCategory:string|null},now=Date.now()){
 if(!deliverable(p.identifier)||!p.priceString?.trim()||p.identifier==='season'||p.identifier.startsWith('season-')&&p.identifier!==seasonSku(now))return false
 const period=p.identifier==='plus-month'?'P1M':p.identifier==='plus-year'?'P1Y':null
 return p.productCategory===(period?'SUBSCRIPTION':'NON_SUBSCRIPTION')&&p.subscriptionPeriod===period
}
export const tiers=Array.from({length:40},(_,i)=>({
 id:i+1,xp:(i+1)*60,free:(i+1)%4===0,
 title:['Banner','Tower','Trail','Companion','Crest'][i%5]+' of '+['Dawn','Ash','Frost','Tides','Blossom','Clockwork','Moonlight','Daybreak'][Math.floor(i/5)],
 art:'regalia/'+(i+1)
}))

export function restoreNotice(ids:string[]){
 return ids.some(inventoryItem)?'Purchases restored':'No active purchases found'
}
// Renewal terms belong to the plans actually held, never to the card in view.
export const heldPlans=(ids:string[])=>['plus-month','plus-year'].filter(id=>ids.includes(id))
export function planStatus(ids:string[],selected:string){
 const m=ids.includes('plus-month'),y=ids.includes('plus-year')
 if(m&&y)return 'Monthly and annual plans active'
 if(m)return selected==='plus-month'?'Monthly plan active':'You have the monthly plan'
 if(y)return selected==='plus-year'?'Annual plan active':'You have the annual plan'
 return undefined
}
