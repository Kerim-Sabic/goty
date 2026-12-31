import React from 'react'
import {View,type ViewStyle} from 'react-native'
import {kinds,kit,type Kind} from '../packages/game-core/achievements'
import {prestige} from '../packages/game-core/mastery'
import type {Save} from '../packages/game-core/progress'
import {Pic,fill,gold} from './ui'

export function pinArt(id:number){
 if(id<0)return 'icons/crown'
 return 'regalia/'+id
}
// Each kind has its own place around the square portrait, so one of each is worn
// together. The figure fills the middle half; the pieces hang in the clear quarters
// beside it. The upper right is left free for the event crest.
const places:Record<Kind,ViewStyle>={
 banner:{top:0,left:'-5%'},
 trail:{top:'34%',left:'-5%'},
 companion:{bottom:1,left:'-5%'},
 tower:{top:'34%',right:'-5%'},
 crest:{bottom:1,right:'-5%'}
}
/** The best prestige rank of any season. Like everything earned, it stays. */
export function bestRank(save:Save){
 const marks=save.keepsakes?.marks
 if(!marks||typeof marks!=='object')return 0
 return Math.max(0,...Object.values(marks).map(list=>Array.isArray(list)?prestige(list.length).rank:0))
}
/**
 * The worn pieces around a portrait. Lay it over a square box of the portrait's size.
 * `focus` rings one place and `ghost` shows its piece as a try-on that is not worn.
 */
export function Kit({items,size,rank=0,focus,ghost=false}:{items:Partial<Record<Kind,number>>,size:number,rank?:number,focus?:Kind,ghost?:boolean}){
 const dot=Math.max(4,Math.round(size*.13))
 return <View pointerEvents="none" style={fill}>
  {kinds.map(kind=>{
   const id=items[kind],lit=focus===kind
   if(id==null&&!lit)return null
   return <View key={kind} testID={lit&&ghost?'kit-try':'kit-'+kind} style={{position:'absolute',width:size,height:size,...places[kind]}}>
    {lit&&<View style={{...fill,borderRadius:size/2,borderWidth:2,borderColor:gold,borderStyle:ghost?'dashed':'solid',backgroundColor:'#FFC21A26'}}/>}
    {kind==='crest'&&rank>0&&id!=null&&!lit&&<View style={{...fill,margin:size*.06,borderRadius:size/2,backgroundColor:'#FFC21A33'}}/>}
    {id!=null&&<Pic name={pinArt(id)} size={size} style={ghost&&lit?{opacity:.6}:undefined}/>}
    {kind==='crest'&&rank>0&&id!=null&&<View style={{position:'absolute',left:0,right:0,bottom:-dot*.35,flexDirection:'row',justifyContent:'center',gap:dot*.7}}>
     {Array.from({length:rank},(_,i)=><View key={i} style={{width:dot,height:dot,backgroundColor:gold,borderWidth:1,borderColor:'#D99400',transform:[{rotate:'45deg'}]}}/>)}
    </View>}
   </View>
  })}
 </View>
}
export function Pin({save,size=62}:{save:Save,size?:number}){
 const items=kit(save)
 return Object.keys(items).length?<Kit items={items} size={size} rank={bestRank(save)}/>:null
}
