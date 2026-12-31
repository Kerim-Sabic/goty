import React,{useEffect,useRef,useState} from 'react'
import {View,ScrollView,TextInput,Share,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Duel,Ticket,Ask} from '../server/contract'
import type {GameId} from '../packages/game-core/common'
import {ids} from '../packages/game-core/common'
import {type Connection,RuleError} from './service'
import {Frame,useTimeline} from './Motion'
import {fx} from './sound'
import {type Hub,Titlebar,Option,Character} from './Lodge'
import {T,Pic,CTA,white,ink,gold,spread,center,row,fill,useScreen,Tap} from './ui'
import {SkyWorld} from './Realms'
import {navy} from './Chrome'
import {translate} from './words'
import {titles} from './Arcade'
import {useInviteAttempt} from './inviteAttempt'
import {fallbackLook,lookOf} from '../packages/game-core/publicLook'
import {Face,useLookSheet} from './PublicLook'

type Props=Hub&{net:Connection,game:GameId,duel?:Duel,select:(d?:Duel)=>void,start:(t:Ticket)=>void,code?:string,resume?:()=>void}
export function Duels({net,game,duel:d,select,start,save,go,code,resume}:Props){
 const [entry,write]=useState(code??''),[message,say]=useState(''),[busy,pause]=useState(false)
 const [recent,list]=useState<Duel[]>([])
 const mounted=useRef(true),pending=useRef(false)
 const requests=useRef(0)
 const attempts=useInviteAttempt()
 const active=d?.game??game
 const send=async (ask:Extract<Ask,{op:'duel.create'|'duel.join'|'duel.ready'|'duel.start'}>)=>{
   if(pending.current)return
   pending.current=true
   const version=++requests.current
   pause(true);say('')
   try{
     const result=await net.request(ask.op==='duel.create'?{...ask,attempt:attempts.id(ask)}:ask)
     if(ask.op==='duel.create')attempts.clear(ask)
     if(!mounted.current||requests.current!==version)return
     select(result.duel)
     if('ticket' in result)start(result.ticket)
   }catch(e){
     if(!(e instanceof RuleError&&e.fault==='wait'))say((e as Error).message)
   }finally{pending.current=false;pause(false)}
 }
 useEffect(()=>{if(code)write(code)},[code])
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
       if(!resume&&room.sync&&room.me.ready&&!room.me.done&&room.rival?.ready&&room.startAt!=null&&next.now>=room.startAt)
        await send({op:'duel.start',duel:room.id,locale:save.locale})
     }catch(e){if(live)say((e as Error).message)}
     finally{running=false}
   }
   const timer=setInterval(poll,650);void poll()
   return ()=>{live=false;clearInterval(timer)}
 },[d?.id,d?.state==='done',!!resume])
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
 const {w,h,large,reduced}=useScreen(),compact=h<715
 const primary=compact?{size:20,style:{minHeight:56}}:{}
 // Recent matches arrive after the room code. Adding a row must leave
 // the Join control under the same finger, even on a short screen.
 const lobbyGap=compact?7:Math.max(14,Math.min(32,Math.round((h-600)/10)))
 const join=()=>{if(!busy&&entry.trim())void send({op:'duel.join',code:entry.trim()})}
 const inline=compact&&done
 const size=Math.min(w*.325,h*(inline?.112:.177))
 const [pose,raise]=useState(0)
 const celebration=useTimeline(1000,!!done,false,12)
 const won=done&&d?.winner===d?.seat
 useEffect(()=>{if(done&&won)fx('great-hit')},[done,won])
 const heading=done?(d.winner==='draw'?'Draw':d.winner===d.seat?'Victory':'Rival wins'):d?.me.done?'Round complete':d?.sync?'Live race':d?'Play later':'Duel'
 // Both players as the server shows them to each other. Without a look from the server (an older server, or a
 // rival who never chose) the player sees the hero of this device and the rival the hero of their seat.
 const {sheet,inspect}=useLookSheet(save.locale,go)
 const mine=d?.me.look??lookOf(save),theirs=d?.rival?d.rival.look??fallbackLook(1-d.seat):undefined
 const face=compact?46:54
 return <View testID="duels" style={{flex:1,backgroundColor:navy}}>
   <SkyWorld world={save.world} flight={false}/><LinearGradient colors={['#071B3560',inline?'#0D203BC2':'#0D203B66',navy,navy]} locations={[0,.14,.45,1]} style={fill}/>
   <Titlebar label={heading} back={back}/>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,justifyContent:d?'space-evenly':'flex-start',gap:d?(compact?6:13):lobbyGap,paddingTop:d?0:compact?5:18,paddingHorizontal:compact?15:21,paddingBottom:compact?8:18}}>
    <View style={inline?{...row,gap:26,paddingHorizontal:9,paddingBottom:size*.22}:center}>
      {done?<View style={center}>
        <Pic name="icons/dais" size={size*1.8} style={{height:size*.88,position:'absolute',bottom:-size*.2}}/>
        <Tap label="Celebrate" onPress={()=>raise(pose+1)}>
         <Character key={pose} role={mine.role} skin={mine.skin} width={size*1.52} cheer={!!won||pose>0}/>
        </Tap>
        <View style={{position:'absolute',right:-size*(inline?.28:.41),top:0,transform:[{rotate:'10deg'}]}} pointerEvents="none">
         <Frame name={'divine/'+(won?'bravo':'respect')} size={size*.68} index={reduced?5:Math.min(11,Math.floor(celebration*12))}/>
        </View>
       </View>:<Pic name={'realm/'+ids.indexOf(active)} size={Math.min(w*.63,h*(compact?(large?.155:.19):.255))}/>}
      {done&&!inline&&<View style={{height:size*.22}}/>}
      <View style={inline?{flex:1}:undefined}>
       <T color={white} title size={inline?20:compact?23:28}>{titles[active]}</T>
       <T color={gold} size={15}>{net.hostedTest?'Local multiplayer':'Online'}</T>
      </View>
    </View>
    {!d?<><CTA {...primary} label="Race live" testID="duel-live" disabled={busy} onPress={()=>send({op:'duel.create',game,locale:save.locale,sync:true})}/>
     <Option label="Play later" tid="duel-later" tone="blue" disabled={busy} action={()=>send({op:'duel.create',game,locale:save.locale,sync:false})} icon="icons/play"/>
     <View style={{...row,gap:8}}>
       <TextInput accessibilityLabel={translate(save.locale,'Room code')} testID="duel-entry" style={{backgroundColor:white,height:50,paddingHorizontal:13,fontSize:18,fontFamily:'Onest',borderRadius:12,color:ink,flex:1,width:0,minWidth:0}} value={entry} onChangeText={write} onSubmitEditing={join} maxLength={32} placeholder="ABC123" placeholderTextColor="#546479" autoCapitalize="characters" autoCorrect={false}/>
       <Tap face="blue" label="Join" testID="duel-join" disabled={!entry.trim()||busy} onPress={join} style={{minHeight:50,minWidth:86,paddingHorizontal:14}}>
        <T title size={18} color={white}>Join</T>
       </Tap>
     </View>
     <Option tid="friends" label="Play with friends" icon="icons/crew" action={()=>go('Rooms')}/>
     {recent.map(r=><Option key={r.id} label={titles[r.game]} note={r.code+' · '+r.state} action={()=>select(r)}/>)}
    </>:<>
     <View style={{...spread,gap:12,paddingTop:face*.5-6+(done?20:0)}}>
      {[d.me,d.rival].map((s,i)=>{
       const win=done&&d.winner===(i===0?d.seat:1-d.seat)
       const look=i?theirs:mine,who=translate(save.locale,i?'Rival':'You')
       return <LinearGradient key={i} colors={i?['#2A72BE','#193F76']:['#B8464E','#802745']} style={{...center,flex:1,paddingTop:face*.5+4,paddingBottom:12,borderRadius:18,borderWidth:2,borderBottomWidth:5,borderColor:win?'#FFE99A':i?'#4188C6':'#CD6671',borderBottomColor:win?'#D08D15':i?'#0C2A57':'#541735'}}>
         {win&&<Pic name="icons/crown" size={30} style={{position:'absolute',top:-face*.5-21}}/>}
         <View style={{position:'absolute',top:-face*.5}}>
          {look?<Face look={look} size={face} who={who} locale={save.locale} active={!!win} id={i?'duel-face-rival':'duel-face-me'} press={()=>inspect(look,who,!!i)}/>:
           <Pic name="icons/crew" size={36} style={{marginTop:face*.5-23}}/>}
         </View>
         <T title size={19} color={white}>{i?'Rival':'You'}</T>
         <T title size={inline?36:done?44:large?21:26} color={win?'#FFF59B':white} testID={i?'duel-rival':'duel-me'}>{s?.score??(s?.ready?'Ready':'–')}</T>
         {s?.ms!=null&&<T size={17} color="#EFF8FF" verbatim>{(s.ms/1000).toFixed(3).replace('.',save.locale==='en'?'.':',')}{save.locale==='sr'?' с':' s'}</T>}
        </LinearGradient>
       })}
     </View>
     {done&&d.me.score===d.rival?.score&&d.me.ms!==d.rival?.ms&&<T title color={gold}>{({en:'Faster time wins the tie',bs:'Kod istog rezultata pobjeđuje brži',hr:'Kod izjednačenja pobjeđuje brži',sr:'Код изједначења побеђује бржи'})[save.locale]}</T>}
     {resume&&<CTA {...primary} label="Check last round" testID="duel-resume" onPress={resume}/>}
     {!done&&<>
       <T color="#CBE3F2">{d.rival?'Both players joined':'Room code'}</T>
       <T title size={32} color={white} verbatim testID="duel-code">{d.code}</T>
       {resume?null:d.sync&&!d.me.done?(d.me.ready?<T color={gold}>Waiting for both players</T>:
       <CTA {...primary} label="Ready" testID="duel-ready" disabled={busy} onPress={()=>send({op:'duel.ready',duel:d.id})}/>):
       !d.me.done?<CTA {...primary} label="Start round" testID="duel-start" disabled={busy} onPress={()=>send({op:'duel.start',duel:d.id,locale:save.locale})}/>:<T color={gold}>Waiting for your rival</T>}
       <Option label="Share room" tid="duel-share" tone="blue" action={share} icon="icons/banner"/>
     </>}
     {done&&<><CTA {...primary} label="Play again" testID="duel-again" onPress={back}/><Tap face="slate" label="Back to map" style={{minHeight:50,paddingHorizontal:12}} onPress={()=>go('Map')}><T color={white} title>Back to map</T></Tap></>}
    </>}
    {!!message&&<T testID="duel-message" color={gold}>{message}</T>}
   </ScrollView>
   {sheet}
 </View>
}
