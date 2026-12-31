import React,{useEffect} from 'react'
import {View} from 'react-native'
import {replay,canAttack,type World} from '../packages/game-core/world'
import {ids} from '../packages/game-core/common'
import {crewNames,local} from './campaign'
import {T,Tap,Pic,CTA,white,ink,fill,center,gold,useScreen} from './ui'
import {useTimeline} from './Motion'
import {titles} from './Arcade'
export function Recent({w,since,close,choose}:{w:World,since:number,close:()=>void,choose:(id:number)=>void}){
 const {calm,reduced,w:width}=useScreen()
 const me=w.players[local],mine=w.crews[me.crew]
 const all=replay(w,since).filter(e=>e.to!==me.crew)
 const active=all.filter(e=>mine.visible.includes(e.id)).slice(-4)
 const loss=active.findLast(e=>e.from===me.crew&&canAttack(w,local,e.id))
 const t=useTimeline(5000,!calm&&!reduced)
 useEffect(()=>{if(!all.length||(!calm&&!reduced&&t>=1&&!loss))close()},[t>=1])
 if(!all.length)return null
 const e=active[Math.min(active.length-1,Math.floor(t*active.length))]??all.at(-1)!
 const tile=w.tiles[e.id]
 const known=mine.visible.includes(e.id)
 const index=ids.indexOf(tile.game)
 return <View style={{...fill,...center,backgroundColor:'#061932F2',padding:20}}>
  <T color={gold} title size={17}>WHILE YOU WERE AWAY</T>
  <T title size={32} color={white}>{all.length===1?'One capture':all.length+' captures'}</T>
  <Pic name={known?'realm/'+index:'icons/cloud1'} size={width*.65}/>
  <T color={white} title size={22}>{crewNames[e.to]} · Bot</T>
  <T color={gold} size={18}>{known?'Took '+titles[tile.game]+' with '+e.score:'Captured land under cloud'}</T>
  {loss&&<CTA testID="revenge" label={'Take back hex '+loss.id} onPress={()=>choose(loss.id)} style={{alignSelf:'stretch',marginTop:20}}/>}
  <Tap label="Close replay" style={{...center,marginTop:18}} onPress={close}><T color={white} title size={20}>Back to map</T></Tap>
 </View>
}
