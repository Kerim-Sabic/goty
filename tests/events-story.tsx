// Isolated Metro story entry for Events browser verification. Never imported by the app.
import React,{useState} from 'react'
import {View,Text,useWindowDimensions} from 'react-native'
import {registerRootComponent} from 'expo'
import {useFonts} from 'expo-font'
import {prepareRenderer} from '../src/prepareRenderer'
import {init,reward,consumeDaily,type Save} from '../packages/game-core/progress'
import {ids,type GameId,type Locale} from '../packages/game-core/common'
import type {EventRecord} from '../packages/game-core/events'
import {Screen} from '../src/ui'
import {Events} from '../src/Events'

const STORY_KEY='witlands.events.story'

function buildScenarioSave(scenario:string,locale:Locale,calm:boolean,large:boolean,persist:boolean):Save{
 let s=init(locale)
 s={...s,settings:{...s.settings,calm,large}}
 if(scenario==='earned'||scenario==='partial'){
  // Complete active weekly trial (2026-12-28..2027-01-04) and Dragonfall campaign (2026-12-31..2027-01-14).
  s=reward(s,{game:'scale',mode:'endless',score:76,day:'2026-12-31',seed:1,ms:2100})
  if(scenario==='earned'){
   s=reward(s,{game:'scale',mode:'endless',score:84,day:'2027-01-01',seed:2,ms:2200})
   s=reward(s,{game:'lockpick',mode:'endless',score:100,day:'2027-01-01',seed:3,ms:2600})
   s=reward(s,{game:'top',mode:'endless',score:78,day:'2027-01-02',seed:4,ms:2400})
   s=reward(s,{game:'lockpick',mode:'endless',score:68,day:'2027-01-02',seed:5,ms:2400})
   s=consumeDaily(s,'touchdown','2027-01-02')
   s=reward(s,{game:'touchdown',mode:'daily',score:72,day:'2027-01-02',seed:6,ms:3000})
  }
 }else if(scenario==='postcap'){
  // 48 * 70 XP = 3,360 XP across all 8 games inside season-2026-12-17.
  for(let i=0;i<48;i++){
   const game=ids[i%ids.length]
   const day=i<16?'2026-12-29':i<32?'2026-12-30':'2026-12-31'
   s=reward(s,{game,mode:'endless',score:100,day,seed:100+i,ms:1800})
  }
 }
 if(persist&&typeof localStorage!=='undefined'){
  try{
   const raw=localStorage.getItem(STORY_KEY)
   if(raw){
    const saved=JSON.parse(raw) as EventRecord
    s={...s,events:saved} as Save
   }
  }catch{/* Ignore corrupt story cache */}
 }
 return s
}

function Story(){
 const {width:w,height:h}=useWindowDimensions()
 const q=new URLSearchParams(window.location.search)
 const locale=(['en','bs','hr','sr'].includes(q.get('locale')??'')?q.get('locale'):'en') as Locale
 const scenario=q.get('scenario')??'fresh'
 const large=q.has('large')
 const calm=q.has('calm')
 const reduced=q.has('reduced')
 const persist=q.has('persist')
 const nowStr=q.get('now')
 const fixedNow=nowStr
  ?Date.parse(nowStr)
  :scenario==='earned'
   ?Date.parse('2027-01-02T14:00:00Z')
   :scenario==='beyond'
    ?Date.parse('2032-01-05T12:00:00Z')
    :Date.parse('2026-12-31T12:00:00Z')

 const [save,update]=useState<Save>(()=>buildScenarioSave(scenario,locale,calm,large,persist))
 const [lastPlay,setLastPlay]=useState('')
 const [lastGo,setLastGo]=useState('')
 const [ready]=useFonts({
  Bricolage:require('../assets/fonts/Bricolage.ttf'),
  Onest:require('../assets/fonts/Onest.ttf'),
  Black:require('../assets/fonts/Black.ttf')
 })
 if(!ready)return null

 const set=(patch:Partial<Save>)=>{
  update(prev=>{
   const next={...prev,...patch}
   if(persist&&typeof localStorage!=='undefined'&&'events' in patch){
    try{localStorage.setItem(STORY_KEY,JSON.stringify((next as Save&{events?:EventRecord}).events))}catch{/* ignore */}
   }
   return next
  })
 }
 const play=(game:GameId)=>{setLastPlay(game);(window as unknown as Record<string,unknown>).__eventsLastPlay=game}
 const go=(where:string)=>{setLastGo(where);(window as unknown as Record<string,unknown>).__eventsLastGo=where}

 return <Screen.Provider value={{w,h,locale,navigationLocale:locale,reduced,calm,large,tap:()=>{}}}>
  <View style={{flex:1}}>
   <Events save={save} set={set} go={go} play={play} now={fixedNow}/>
   {(lastPlay!==''||lastGo!=='')&&<View style={{position:'absolute',bottom:0,left:0,right:0,backgroundColor:'#000000CC',padding:4,flexDirection:'row',justifyContent:'space-around'}}>
    {lastPlay!==''&&<Text testID="story-last-play" style={{color:'#7BFFDC',fontSize:12}}>play:{lastPlay}</Text>}
    {lastGo!==''&&<Text testID="story-last-go" style={{color:'#FFC21A',fontSize:12}}>go:{lastGo}</Text>}
   </View>}
  </View>
 </Screen.Provider>
}

prepareRenderer(()=>registerRootComponent(Story))
