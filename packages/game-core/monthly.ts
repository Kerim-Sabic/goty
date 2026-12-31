import {roles,type Role,type Save} from './progress.ts'
import {hasPlus} from './achievements.ts'

export const monthlyNames=['Polar Regent','Heartspell','Clover Scout','Rainbreaker','Blossom Guard','Honeywitch','Reef Runner','Sunmane','Ink Knight','Pumpkin Hex','Acorn Thief','Yule Stag']
export function monthlyOutfit(month=new Date().getUTCMonth()){
 if(!Number.isInteger(month)||!monthlyNames[month])throw Error('Invalid outfit month')
 return {month,skin:5+month,title:monthlyNames[month],role:roles[month%4],art:'monthly/'+month}
}
export function activeMonthly(s:Save,role:Role,month=new Date().getUTCMonth()){
 const look=monthlyOutfit(month)
 return hasPlus(s)&&role===look.role?look:undefined
}
export function outfitAsset(role:Role,skin:number){
 if(skin>=5&&monthlyNames[skin-5]&&monthlyOutfit(skin-5).role===role)return 'monthly/'+(skin-5)
 return skin===4?'divine/'+role:'wardrobe/'+role+'-'+(skin>=0&&skin<4?skin:0)
}
export function chooseMonthly(s:Save,month:number,at:number){
 if(!Number.isSafeInteger(at)||month!==new Date(at).getUTCMonth())return
 const look=monthlyOutfit(month)
 if(!hasPlus(s))return
 return {role:look.role,skin:look.skin,chosen:true}
}
