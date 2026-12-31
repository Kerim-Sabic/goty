import {roles,type Role,type Save} from './progress.ts'
import {hasPlus} from './achievements.ts'

// Some web and native Intl builds fall back to numeric labels such as M01.
// Use the same stand-alone month names in the wardrobe and Daily archive.
export const monthNames={
 en:'January February March April May June July August September October November December'.split(' '),
 bs:'Januar Februar Mart April Maj Juni Juli August Septembar Oktobar Novembar Decembar'.split(' '),
 hr:'Siječanj Veljača Ožujak Travanj Svibanj Lipanj Srpanj Kolovoz Rujan Listopad Studeni Prosinac'.split(' '),
 sr:'Јануар Фебруар Март Април Мај Јун Јул Август Септембар Октобар Новембар Децембар'.split(' ')
}
export const monthlyNames=['Polar Regent','Heartspell','Clover Scout','Rainbreaker','Blossom Guard','Honeywitch','Reef Runner','Sunmane','Ink Knight','Pumpkin Hex','Acorn Thief','Yule Stag']
export function monthlyOutfit(month=new Date().getUTCMonth()){
 if(!Number.isInteger(month)||!monthlyNames[month])throw Error('Invalid outfit month')
 return {month,skin:5+month,title:monthlyNames[month],role:roles[month%4],art:'monthly/'+month}
}
const validMonth=(month:number)=>Number.isInteger(month)&&month>=0&&month<monthlyNames.length
export function claimedMonths(s:Save):number[]{
 return monthlyNames.map((_,i)=>i).filter(i=>s.owned.includes('monthly-'+i))
}
// The host reconciles inventory. Browsing or wearing a look never adds a claim.
export function canClaimMonth(s:Save,month:number,at=Date.now()){
 return validMonth(month)&&month===new Date(at).getUTCMonth()&&hasPlus(s)&&!s.owned.includes('monthly-'+month)
}
export function wearableMonths(s:Save,role:Role,month=new Date().getUTCMonth()):number[]{
 const available=claimedMonths(s)
 if(hasPlus(s)&&validMonth(month)&&!available.includes(month))available.push(month)
 return available.filter(i=>roles[i%4]===role).sort((a,b)=>a-b).map(i=>i+5)
}
export function activeMonthly(s:Save,role:Role,month=new Date().getUTCMonth()){
 if(validMonth(month)&&wearableMonths(s,role,month).includes(month+5))return monthlyOutfit(month)
}
export function outfitAsset(role:Role,skin:number){
 if(skin===17)return 'first-flight/'+role
 if(skin>=5&&monthlyNames[skin-5]&&monthlyOutfit(skin-5).role===role)return 'monthly/'+(skin-5)
 return skin===4?'divine/'+role:'wardrobe/'+role+'-'+(Number.isInteger(skin)&&skin>=0&&skin<4?skin:0)
}
export function chooseMonthly(s:Save,month:number,at:number){
 if(!Number.isSafeInteger(at)||!validMonth(month))return
 const current=new Date(at).getUTCMonth()
 if(!validMonth(current))return
 const look=monthlyOutfit(month)
 if(!wearableMonths(s,look.role,current).includes(look.skin))return
 return {role:look.role,skin:look.skin,chosen:true}
}
