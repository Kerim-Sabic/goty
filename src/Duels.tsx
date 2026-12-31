import React,{useEffect,useRef,useState} from 'react'
import {View,ScrollView,TextInput,Share,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Duel,Ticket,Ask} from '../server/contract'
import type {GameId} from '../packages/game-core/common'
import {ids} from '../packages/game-core/common'
import {type Connection,RuleError} from './service'
import {type Hub,Titlebar,Option} from './Lodge'
import {T,Pic,CTA,white,ink,gold,spread,center,row,fill} from './ui'
import {SkyWorld} from './Realms'
import {navy} from './Chrome'
import {translate} from './words'
import {titles} from './Arcade'

type Props=Hub&{net:Connection,game:GameId,duel?:Duel,select:(d?:Duel)=>void,start:(t:Ticket)=>void,code?:string}
export function Duels({net,game,duel:d,select,start,save,go,code}:Props){
 const [entry,write]=useState(code??''),[message,say]=useState(''),[busy,pause]=useState(false)
 const [recent,list]=useState<Duel[]>([])
 const mounted=useRef(true),pending=useRef(false)
 const requests=useRef(0)
 const active=d?.game??game
 const send=async (ask:Extract<Ask,{op:'duel.create'|'duel.join'|'duel.ready'|'duel.start'}>)=>{
   if(pending.current)return
   pending.current=true
   const version=++requests.current
   pause(true);say('')
   try{
     const result=await net.request(ask)
     if(!mounted.current||requests.current!==version)return
     select(result.duel)
     if('ticket' in result)start(result.ticket)
   }catch(e){
     if(!(e instanceof RuleError&&e.fault==='wait'))say((e as Error).message)
   }finally{pending.current=false;pause(false)}
 }
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[])
 useEffect(()=>{
   if(d||!net.hello?.duels.length)return
   let active=true
   void Promise.allSettled(net.hello.duels.slice(-6).map(duel=>net.request({op:'duel.state',duel}))).then(items=>{
     if(active)list(items.flatMap(r=>r.status==='fulfilled'?[r.value.duel]:[]))
   })
   return ()=>{active=false}
 },[d?.id,net.hello?.duels.join()])
 useEffect(()=>{
   if(!d||d.state==='done')return
   let live=true,running=false
   async function poll(){
     if(running||pending.current||!live)return
     const version=requests.current
     running=true
     try{
       const next=await net.request({op:'duel.state',duel:d!.id})
       if(!live||pending.current||version!==requests.current)return
       select(next.duel)
       const room=next.duel
       if(room.sync&&room.me.ready&&!room.me.done&&room.rival?.ready&&room.startAt!=null&&next.now>=room.startAt)
        await send({op:'duel.start',duel:room.id,locale:save.locale})
     }catch(e){if(live)say((e as Error).message)}
     finally{running=false}
   }
   const timer=setInterval(poll,650);void poll()
   return ()=>{live=false;clearInterval(timer)}
 },[d?.id,d?.state==='done'])
 async function share(){
   if(!d)return
   const root=Platform.OS==='web'?location.origin+location.pathname:process.env.EXPO_PUBLIC_WEB_URL||'witlands://play'
   const url=root+'?duel='+encodeURIComponent(d.code)
   try{
    if(Platform.OS!=='web')await Share.share({message:'Witlands · '+translate(save.locale,titles[d.game])+' '+url})
    else if(navigator.share)await navigator.share({title:'Witlands',url})
    else {await navigator.clipboard.writeText(url);say('Link copied')}
   }catch(e){if((e as Error).name!=='AbortError')say('Use the room code')}
 }
 function back(){
   if(d){requests.current++;select();write('');say('');void net.bootstrap()}
   else go('Play')
 }
 const done=d?.state==='done'
 const heading=done?(d.winner==='draw'?'Draw':d.winner===d.seat?'Victory':'Rival wins'):d?.me.done?'Round complete':d?.sync?'Live race':d?'Play later':'Duel'
 return <View testID="duels" style={{flex:1,backgroundColor:navy}}>
   <SkyWorld world={save.world} flight={false}/><LinearGradient colors={['#071B3560','#0D203B66',navy,navy]} locations={[0,.14,.45,1]} style={fill}/>
   <Titlebar label={heading} back={back}/>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,gap:13,paddingHorizontal:21,paddingBottom:18}}>
    <View style={center}>
      <Pic name={'realm/'+ids.indexOf(active)} size={181}/>
      <T color={white} title size={28}>{titles[active]}</T>
      <T color={gold} size={15}>{net.hostedTest?'Local multiplayer':'Online'}</T>
    </View>
    {!d?<><CTA label="Race live" testID="duel-live" disabled={busy} onPress={()=>send({op:'duel.create',game,locale:save.locale,sync:true})}/>
     <Option label="Play later" tid="duel-later" action={()=>send({op:'duel.create',game,locale:save.locale,sync:false})} icon="icons/play"/>
     <View style={{...row,gap:8}}>
       <TextInput accessibilityLabel={translate(save.locale,'Room code')} testID="duel-entry" style={{backgroundColor:white,padding:13,fontSize:18,fontFamily:'Onest',borderRadius:12,color:ink,flex:1,width:0,minWidth:0}} value={entry} onChangeText={write} maxLength={32} placeholder="ABC123" autoCapitalize="characters" autoCorrect={false}/>
       <CTA label="Join" testID="duel-join" disabled={!entry.trim()||busy} onPress={()=>send({op:'duel.join',code:entry.trim()})}/>
     </View>
     {recent.map(r=><Option key={r.id} label={titles[r.game]} note={r.code+' · '+r.state} action={()=>select(r)}/>)}
    </>:<>
     <View style={{...spread,gap:8}}>
      {[d.me,d.rival].map((s,i)=><View key={i} style={{...center,flex:1}}>
       <T title size={20} color={white}>{i?'Rival':'You'}</T>
       <T title size={32} color={gold} testID={i?'duel-rival':'duel-me'}>{s?.score??(s?.ready?'Ready':'–')}</T>
      </View>)}
     </View>
     {!done&&<>
       <T color="#CBE3F2">{d.rival?'Both players joined':'Room code'}</T>
       <T title size={32} color={white} verbatim testID="duel-code">{d.code}</T>
       {d.sync&&!d.me.done?(d.me.ready?<T color={gold}>Waiting for both players</T>:
       <CTA label="Ready" testID="duel-ready" disabled={busy} onPress={()=>send({op:'duel.ready',duel:d.id})}/>):
       !d.me.done?<CTA label="Start round" testID="duel-start" disabled={busy} onPress={()=>send({op:'duel.start',duel:d.id,locale:save.locale})}/>:<T color={gold}>Waiting for your rival</T>}
       <Option label="Share room" tid="duel-share" action={share} icon="icons/banner"/>
     </>}
     {done&&<CTA label="Play again" testID="duel-again" onPress={back}/>}
    </>}
    {!!message&&<T color={gold}>{message}</T>}
   </ScrollView>
 </View>
}
