import {chain,meters} from '../packages/game-core/scale'
import type {Locale} from '../packages/game-core/common'
import household from '../art/benchmarks/sizes.json'
import additions from '../art/benchmarks/discovery/sizes.json'
import {art} from './art'
import {translate} from './words'

// This catalogue is independent of the ticket indexes used by every historic
// deal. Physical spans come from the render camera, including clear borders.
type Caption=Record<Locale,string>
type Piece={id:string,meters:number,axis:string,source:number,name:Caption,width:number,height:number,pxPerMeter:number}
type Bounds=Pick<Piece,'width'|'height'|'pxPerMeter'>
const anchors:Record<string,{pxWidth:number,pxHeight:number,real:{pxPerMeter:number}}>=require('../art/scale/anchors.json')
const calibrated:Record<string,Bounds>={
 ...Object.fromEntries(household.map(({id,width,height,pxPerMeter})=>[id,{width,height,pxPerMeter}])),
 ...Object.fromEntries(Object.entries(anchors).filter(([,v])=>v.real).map(([k,v])=>[k,{width:v.pxWidth,height:v.pxHeight,pxPerMeter:v.real.pxPerMeter}])),
 fridge:{width:338,height:687,pxPerMeter:357.358},
}
const label=(en:string,bs:string,hr:string,sr:string):Caption=>({en,bs,hr,sr})
const collection:Record<string,[number,Caption]>={
 pingpong:[require('../assets/discovery/pingpong.webp'),label('Table tennis ball','Loptica za stoni tenis','Stolnoteniska loptica','Лоптица за стони тенис')],
 puck:[require('../assets/discovery/puck.webp'),label('Hockey puck','Hokejaški pak','Hokejaški pak','Хокејашки пак')],
 tenpin:[require('../assets/discovery/tenpin.webp'),label('Bowling pin','Čunj za kuglanje','Čunj za kuglanje','Чуњ за куглање')],
 stumps:[require('../assets/discovery/stumps.webp'),label('Cricket stumps','Stubovi za kriket','Stupovi za kriket','Стубови за крикет')],
 shuttle:[require('../assets/discovery/shuttle.webp'),label('Shuttle stack','Šatl s raketama','Shuttle s raketama','Шатл са ракетама')],
 elizabeth:[require('../assets/discovery/elizabeth.webp'),label('Elizabeth Tower','Toranj Elizabeth','Toranj Elizabeth','Торањ Елизабета')],
}

export const discoveryIds=additions.map(p=>p.id)
export const discoveryShelf:readonly Piece[]=[
 ...chain.filter(p=>p.id!=='moon').map(p=>{
   const title=p.id==='cat'?'Pip':p.name
   return {...calibrated[p.id],id:p.id,meters:meters(p),axis:p.axis,source:art['scale/'+p.id],
     name:label(title,translate('bs',title),translate('hr',title),translate('sr',title))}
 }),
 ...additions.map(p=>{
   const [source,name]=collection[p.id]
   return {...p,source,name}
 }),
]
