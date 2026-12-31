import React,{useState,useEffect,useRef} from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {ids,utcDate,type Mode,type GameId} from '../packages/game-core/common'
import {gameRank,heroLevel} from '../packages/game-core/progress'
import {T,Tap,CTA,Pic,white,ink,gold,colors,row,center,spread,fill,useScreen} from './ui'
import {Frame,useTimeline} from './Motion'
import {Pin} from './Pin'
import {Tabs,navy} from './Chrome'
import {SkyWorld} from './Realms'
import {Tally} from './Motion'
import {Character,Titlebar,cap,type Hub} from './Lodge'
import {games,titles,type Finished} from './Arcade'
function LivingIsland({index,size}:{index:number,size:number}){
 const {reduced,calm}=useScreen()
 const t=useTimeline(1800,!reduced&&!calm,true,10)
 return reduced||calm?<Pic name={'realm/'+index} size={size}/>:<Frame name={'realm/motion/'+index} size={size} index={Math.min(11,Math.floor(t*12))}/>
}
export type Launch=(game:GameId,mode:Mode,variant?:string)=>void
const rule:Record<GameId,string>={
  scale:'Resize the object on the right to match the one beside it.',
  nobody:'Name an answer that hardly anyone else would think of.',
  perfect:'Three quick tests of your eye and timing.',
  lockpick:'Crack a five-letter lock in six turns.',
  lasso:'Loop a rope around four words that belong together.',
  line:'Fill every square through the numbers in order.',
  touchdown:'Steer your parachute to the right place.',
  top:'Keep the winner. Get ten decisions right.'
}
const modes=['endless','daily','duel','war'] as const
export function Play({save,go,launch,initial,live,status,friends}:Hub&{friends?:(id:GameId)=>void,status?:import('../server/contract').Answers['daily.status'],launch:Launch,initial:GameId,live?:boolean}){
 const [chosen,pick]=useState(initial)
 const [mode,select]=useState<Mode>('endless')
 const [alt,choose]=useState(false)
 const {w,h}=useScreen(),short=h<740
 const list=ids.filter(id=>!!games[id])
 const index=ids.indexOf(chosen)
 const strip=useRef<React.ComponentRef<typeof ScrollView>>(null)
 const itemWidth=short?61:71
 useEffect(()=>{strip.current?.scrollTo({x:Math.max(0,(list.indexOf(chosen)+.5)*itemWidth-(w-32)/2),animated:false})},[chosen,w,itemWidth])
 const navigate=(delta:number)=>{pick(list[(list.indexOf(chosen)+delta+list.length)%list.length]);choose(false)}
 const today=status?.games[chosen]
 const used=status?(today?.state==='done'?today.score??-1:undefined):save.daily[utcDate()+'/'+chosen]
 const done=mode==='daily'&&used!==undefined
 const label=done?'Play endless':mode==='war'?'Find a hex':mode==='duel'?live?'Duel room':'Set a challenge':mode==='daily'?today?.state==='started'?'Resume daily':'Play today’s round':'Play endless'
 const edge=(d:number)=><Tap label={d<0?'Previous game':'Next game'} onPress={()=>navigate(d)} style={center}><Pic name="icons/back" size={37} style={{transform:[{rotate:d===1?'180deg':'0deg'}]}}/></Tap>
 return <View style={{flex:1,backgroundColor:navy}}>
   <SkyWorld world={save.world} flight={false}/>
   <LinearGradient colors={['#1025473A','#091D390B',navy,navy]} locations={[0,.26,.51,1]} style={fill}/>
   <Titlebar label="Play" back={()=>go('Map')} tail={<Tap label="Settings" onPress={()=>go('Settings')} style={center}><Pic name="icons/gear" size={40}/></Tap>}/>
   <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',paddingHorizontal:16,gap:short?4:live?6:10,paddingBottom:live?6:12}}>
     <View style={spread}>{edge(-1)}<LivingIsland key={index} index={index} size={Math.min(w*.66,h*(short?.26:.30))-(live?25:0)}/>{edge(1)}</View>
     <View style={{...center,gap:5,marginTop:-16}}>
      <T title size={chosen==='nobody'?Math.min(34,w*.081):36} color={white} style={{textShadowColor:navy,textShadowRadius:6}}>{titles[chosen]}</T>
      <T title size={15} color={gold}>{gameRank(save.stats[chosen]?.xp??0)}   ·   Best {save.stats[chosen]?.best??'–'}</T>
      <T color={white} size={16} style={{paddingHorizontal:14}}>{rule[chosen]}</T>
     </View>
     <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{...row,flexGrow:1,gap:5}}>
       {list.map(id=><Tap label={titles[id]} testID={'pick-'+id} key={id} onPress={()=>{pick(id);choose(false)}}>
         <View style={{...center,borderBottomWidth:3,borderColor:id===chosen?colors[index]:'transparent',opacity:id===chosen?1:.76}}>
          <Pic name={'realm/'+(ids.indexOf(id)+8)} size={short?56:66}/>
         </View>
       </Tap>)}
     </ScrollView>
     <View style={{...row,justifyContent:'space-around',backgroundColor:'#071831',borderRadius:12,padding:4}}>
      {modes.map(k=><Tap key={k} label={cap(k)} testID={'mode-'+k} style={{...center,flex:k==='endless'?1.3:1,backgroundColor:mode===k?'#2B4F73':'transparent',borderRadius:9}} onPress={()=>select(k)}><T color={mode===k?gold:white} title size={15}>{cap(k)}</T></Tap>)}
     </View>
     {mode==='endless'&&(chosen==='nobody'||chosen==='lockpick')?<Tap label="Switch variant" onPress={()=>choose(!alt)} style={center}>
       <T color={gold} title size={17}>{chosen==='nobody'?(alt?'Day stadium':'Night stadium'):(alt?'Four locks':'Single lock')}  ·  Switch</T>
     </Tap>:<T color="#B6D6EA" size={15}>{done?(used<0?today?.state==='done'?'Daily ended':'Daily started today':'Daily score  '+used+' / 100'):mode==='endless'?'Unlimited rounds':mode==='daily'?'One play today · same round for everyone':mode==='duel'?live?'Race live or send a round.':'Give a friend the same round to beat.':'Play for territory on the map.'}</T>}
     <CTA label={label} testID="launch" onPress={()=>launch(chosen,done?'endless':mode,mode==='endless'&&alt?(chosen==='nobody'?'day':'four'):undefined)}/>
     {live&&friends&&<Tap label="Play with friends" testID="play-room" onPress={()=>friends(chosen)} style={{...row,gap:8,justifyContent:'center',minHeight:46}}>
       <Pic name="icons/crew" size={30}/><T title color={gold} size={17}>Play with friends</T>
     </Tap>}
   </ScrollView>
   <Tabs current="Play" go={go}/>
 </View>
}
export function Results({save,go,result,again,share}:Hub&{result:Finished,again:()=>void,share:()=>void}){
 const {h,w}=useScreen(),{ticket,score}=result
 const record=save.stats[ticket.id]
 return <View style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={save.world} flight={false}/>
  <LinearGradient colors={['#0D203B44','#071B3330',navy,navy]} locations={[0,.3,.66,1]} style={fill}/>
  <Titlebar label={titles[ticket.id]} back={()=>go('Play')}/>
  <ScrollView contentContainerStyle={{flexGrow:1,paddingHorizontal:19,paddingBottom:21,gap:9,justifyContent:'space-between'}}>
   <View style={center}>
    <T color={white} title size={19} style={{textShadowColor:ink,textShadowRadius:5}}>{ticket.archive?ticket.day:ticket.target!=null?(score>ticket.target?'Beat '+ticket.target:'Target '+ticket.target):ticket.challenge?'Challenge':cap(ticket.mode)}   ·   {score===100?'Perfect':score>=80?'Great round':score>0?'Round complete':'The wind changed'}</T>
    <View><Character role={save.role} skin={save.skin} width={Math.min(w*.76,h*.34)} cheer={score>=70}/><Pin save={save}/></View>
    <View style={{...row,gap:8,paddingHorizontal:18,paddingVertical:1,borderRadius:18,backgroundColor:ink}}>
     <Tally end={score} size={58}/><T color={white} size={19}>/ 100</T>
    </View>
   </View>
   <View style={{gap:7}}>
     <T size={22} title color={white}>{gameRank(record?.xp??0)} · Best {record?.best??score}</T>
     {ticket.archive?<T size={16} color={gold}>Archive</T>:<T size={16} color={gold}>Level {heroLevel(save.xp)}   +{10+Math.ceil(score*.6)} XP   ·   +1 scout</T>}
   </View>
   <View style={{gap:6}}>
     <Tap label="Share" testID="share" onPress={share} style={center}>
       <T title size={20} color={white}>{ticket.mode==='duel'?'Challenge a friend':'Share this round'}</T>
     </Tap>
     <CTA testID="retry" label={ticket.archive?'Witlands Plus':ticket.mode==='daily'?'Play endless':'Play again'} onPress={again}/>
     <Tap label={ticket.id==='lockpick'&&!save.chosen?'Pick a hero':'Back to map'} onPress={()=>go(ticket.id==='lockpick'&&!save.chosen?'Pick':'Map')} style={center}><T color={white}>{ticket.id==='lockpick'&&!save.chosen?'Pick a hero':'Back to map'}</T></Tap>
   </View>
  </ScrollView>
 </View>
}
