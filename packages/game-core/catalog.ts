import {roles,type Role} from './progress.ts'
export type Product={id:string,title:string,about:string,price:string,art:string,hero?:Role,animation?:string}
export const products:Product[]=[
 ...roles.map((hero,i)=>({id:'divine-'+hero,hero,title:['Ivory Seraph','Star Keeper','Aurora Veil','Rose Sun'][i],price:'€9.99',art:'divine/'+hero,about:'Celestial '+hero+' · wings, weapon and halo',animation:'divine/'+hero+'-loop'})),
 ...['sun','moon'].map((name,i)=>({id:'capital-'+name,title:i?'Moon Sanctuary':'Sun Throne',price:'€14.99',art:'celestial/'+name,animation:'celestial/'+name+'-loop',about:'Animated capital · visible on your map'})),
 {id:'starter',title:'First flight',about:'Outfit, castle flag and capture effect · once',price:'€1.99',art:'wardrobe/rogue-1'},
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
// An item in the preview catalog is only sold when all stated benefits exist.
export function deliverable(id:string){
 return products.some(p=>p.id===id&&(!!p.animation||id==='season'||id==='plus-month'||id==='plus-year'))
}
// The provider must quote the exact billing interval advertised on the card.
export function matchesProduct(p:{identifier:string,priceString:string,subscriptionPeriod:string|null,productCategory:string|null}){
 if(!deliverable(p.identifier)||!p.priceString.trim())return false
 const period=p.identifier==='plus-month'?'P1M':p.identifier==='plus-year'?'P1Y':null
 return p.productCategory===(period?'SUBSCRIPTION':'NON_SUBSCRIPTION')&&p.subscriptionPeriod===period
}
export const tiers=Array.from({length:40},(_,i)=>({
 id:i+1,xp:(i+1)*60,free:(i+1)%4===0,
 title:['Banner','Tower','Trail','Companion','Crest'][i%5]+' of '+['Dawn','Ash','Frost','Tides','Blossom','Clockwork','Moonlight','Daybreak'][Math.floor(i/5)],
 art:'regalia/'+(i+1)
}))

export function restoreNotice(ids:string[]){
 return ids.some(deliverable)?'Purchases restored':'No active purchases found'
}
export function planStatus(ids:string[],selected:string){
 const m=ids.includes('plus-month'),y=ids.includes('plus-year')
 if(m&&y)return 'Monthly and annual plans active'
 if(m)return selected==='plus-month'?'Monthly plan active':'You have the monthly plan'
 if(y)return selected==='plus-year'?'Annual plan active':'You have the annual plan'
 return undefined
}
