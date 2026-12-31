import React,{useEffect,useRef,useState} from 'react'
import {AppState,View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {hasPlus} from '../packages/game-core/achievements'
import {monthlyOutfit,monthlyNames,monthNames,chooseMonthly,claimedMonths,canClaimMonth} from '../packages/game-core/monthly'
import {Titlebar,Character,cap,type Hub} from './Lodge'
import {navy} from './Chrome'
import {fx} from './sound'
import {SkyWorld} from './Realms'
import {translate} from './words'
import {Pic,T,Tap,CTA,white,ink,gold,fill,row,center,useScreen} from './ui'
// Re-evaluate the UTC month after suspension and on a day boundary. A full
// month timeout may exceed the native timer range.
export function useUtcDay(){
 const [day,update]=useState(()=>Math.floor(Date.now()/86400000))
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>
  const sync=()=>{
   clearTimeout(timer)
   const now=Date.now()
   update(Math.floor(now/86400000))
   timer=setTimeout(sync,86400000-now%86400000+100)
  }
  sync()
  const sub=AppState.addEventListener('change',state=>{if(state==='active')sync()})
  return ()=>{clearTimeout(timer);sub.remove()}
 },[])
 return day*86400000
}
export function useUtcMonth(){
 return new Date(useUtcDay()).getUTCMonth()
}
const wardrobeCopy={
 en:{
  preview:'Preview',try:'Try on',wear:'Wear this month',kept:'Claimed',current:'This month',keep:'Claim to keep',claiming:'Claiming…',
  included:'Claim this month at no extra cost. Keep it after Plus ends.',permanent:'Yours to wear even without Plus.',
  inactive:'Claim this month’s outfit with Plus and keep it after your plan ends.',signin:'Sign in to claim with Plus at no extra cost.',
  later:'Preview only. Claim this look during its month with Plus.',error:'Claim unconfirmed. Try again at no extra cost.',plans:'See Plus plans'
 },
 bs:{
  preview:'Pregled',try:'Isprobaj',wear:'Nosi ovaj mjesec',kept:'Preuzeto',current:'Ovaj mjesec',keep:'Preuzmi trajno',claiming:'Preuzimanje…',
  included:'Preuzmi uz Plus bez doplate. Ostaje ti i nakon isteka.',permanent:'Ovu odjeću možeš nositi i bez pretplate.',
  inactive:'Uz Plus preuzmi odjeću mjeseca i zadrži je nakon isteka pretplate.',signin:'Prijavi se za preuzimanje uz Plus bez doplate.',
  later:'Samo pregled. Preuzmi ovu odjeću uz Plus u njenom mjesecu.',error:'Preuzimanje nije potvrđeno. Pokušaj ponovo bez doplate.',plans:'Pogledaj Plus pakete'
 },
 hr:{
  preview:'Pregled',try:'Isprobaj',wear:'Nosi ovaj mjesec',kept:'Preuzeto',current:'Ovaj mjesec',keep:'Preuzmi trajno',claiming:'Preuzimanje…',
  included:'Preuzmi uz Plus bez nadoplate. Ostaje ti i nakon isteka.',permanent:'Ovu odjeću možeš nositi i bez pretplate.',
  inactive:'Uz Plus preuzmi odjeću mjeseca i zadrži je nakon isteka pretplate.',signin:'Prijavi se za preuzimanje uz Plus bez nadoplate.',
  later:'Samo pregled. Preuzmi ovu odjeću uz Plus u njezinu mjesecu.',error:'Preuzimanje nije potvrđeno. Pokušaj ponovno bez nadoplate.',plans:'Pogledaj Plus pakete'
 },
 sr:{
  preview:'Преглед',try:'Испробај',wear:'Носи овог месеца',kept:'Преузето',current:'Овај месец',keep:'Преузми трајно',claiming:'Преузимање…',
  included:'Уз Plus без доплате. Остаје ти и након истека претплате.',permanent:'Ову одећу можеш носити и без претплате.',
  inactive:'Уз Plus преузми одећу месеца и задржи је након истека претплате.',signin:'Пријави се за преузимање уз Plus без доплате.',
  later:'Само преглед. Преузми ову одећу уз Plus у њеном месецу.',error:'Преузимање није потврђено. Покушај поново без доплате.',plans:'Погледај Plus пакете'
 }
}
type MonthlyProps=Hub&{claim?:(month:number)=>Promise<string[]>}
export function Monthly({save,set,go,claim}:MonthlyProps){
 const {h,w,reduced,calm,large}=useScreen()
 const now=useUtcMonth(),copy=wardrobeCopy[save.locale]
 const kept=claimedMonths(save),active=hasPlus(save)
 const [preview,show]=useState<number>(),[pose,celebrate]=useState(0)
 const [pending,wait]=useState<number>(),[failed,fail]=useState<number>()
 const request=useRef(false)
 // A lapsed member enters directly on a permanent look. A preview has no
 // effect on the saved hero until Equip is pressed.
 const first=active?now:kept.includes(save.skin-5)?save.skin-5:kept[0]??now
 const at=preview??first,item=monthlyOutfit(at),owned=kept.includes(at),current=at===now
 const wearable=owned||active&&current
 const worn=wearable&&save.skin===item.skin&&save.role===item.role
 const blocked=pending!==undefined
 const equip=()=>{
  const look=chooseMonthly(save,at,Date.now())
  if(look&&!worn&&!request.current){set(look);celebrate(n=>n+1);fx('level-up')}
 }
 async function collect(){
  if(!claim||request.current||!canClaimMonth(save,at))return
  request.current=true
  wait(at)
  fail(undefined)
  try{
   const ids=await claim(at)
   // Only the host can update the account's inventory. A late callback must
   // never grant a skin, equip it or write a stale save after sign-out.
   if(!ids.includes('monthly-'+at))fail(at)
  }catch{fail(at)}
  finally{request.current=false;wait(undefined)}
 }
 const small=h<710||w<350
 const size=Math.min(w*(small?.30:.67),h*(small?.174:large?.222:.26),258)
 const cell=Math.floor((Math.min(w,528)-42)/4)
 const tile=Math.round(Math.min(cell-8,h*(small?.068:.088),85))
 const label=(month:number)=>monthNames[save.locale][month]
 const rejected=failed===at&&!owned&&active&&current&&!!claim
 const message=owned?copy.permanent:!current?copy.later:!active?copy.inactive:!claim?copy.signin:rejected?copy.error:copy.included
 const secondary=wearable?worn?'Equipped':copy.wear:current?copy.plans:copy.current
 const hero=<Character key={at+'-'+pose} role={item.role} skin={item.skin} width={size} cheer/>
 return <View style={{flex:1,backgroundColor:navy}} testID="monthly">
  <SkyWorld world={[4,1,0,5,1,0,5,3,2,3,1,4][at]} flight={false}/>
  <LinearGradient style={fill} colors={['#061731CD','#0B1F3940',navy,navy]} locations={[0,.18,.43,1]}/>
  <Titlebar label="Plus collection" back={()=>go('Plus')}/>
  <ScrollView testID="monthly-scroll" contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',alignSelf:'center',width:'100%',maxWidth:528,paddingHorizontal:15,gap:small?5:11,paddingBottom:small?7:20}}>
   <View style={small?{...row,gap:9}:center}>
    {reduced||calm?hero:<Tap label="Celebrate" onPress={()=>celebrate(n=>n+1)}>{hero}</Tap>}
    <View style={small?{flex:1,minWidth:0}:center}>
     <T title color={white} size={small?20:29} style={{textAlign:small?'left':'center',textShadowColor:ink,textShadowRadius:6}}>{item.title}</T>
     <T verbatim color={gold} title size={small?15:18} style={{textAlign:small?'left':'center',textShadowColor:ink,textShadowRadius:4}}>{label(at)} · {translate(save.locale,cap(item.role))}</T>
    </View>
   </View>
   <View style={{gap:small?5:8}}>
    <View accessibilityLiveRegion="polite" testID="monthly-status">
     <T verbatim size={small?15:16} color={rejected?'#FFD5AA':owned?'#7AF8DC':white}>{message}</T>
    </View>
    {current&&!owned&&<CTA style={{minHeight:small?52:64}} label={pending===at?copy.claiming:copy.keep} testID="monthly-claim" disabled={blocked||!active||!claim} onPress={collect} size={small?19:21}/>}
    {current&&owned&&<View testID="monthly-kept" style={{...row,gap:8,minHeight:49,borderRadius:15,backgroundColor:'#103D4B'}}>
     <Pic name="icons/medal" size={34}/><T verbatim title color="#86FFE4" size={18}>{copy.kept}</T>
    </View>}
    {owned?<CTA label={worn?'Equipped':'Equip'} testID="monthly-wear" disabled={worn||blocked} onPress={equip} size={21}/>:
     <Tap face="blue" style={{...center,minHeight:small?46:51,paddingHorizontal:14,paddingVertical:5}} testID={wearable?'monthly-wear':current?'monthly-plans':'monthly-current'}
      label={secondary} disabled={blocked||worn}
      onPress={wearable?equip:current?()=>go('Shop/plus-month'):()=>show(now)}>
      <T title size={small?17:18} color={white}>{secondary}</T>
     </Tap>}
   </View>
   <View style={{gap:6}}>
    <View style={{...row,justifyContent:'space-between',gap:4}}>
     <T verbatim title size={16} color={white}>{copy.try}</T>
     <View style={{...row,gap:4}}><Pic name="icons/medal" size={20}/><T verbatim color="#81F8DD" size={15}>{copy.kept} · {kept.length}/12</T></View>
    </View>
    <View style={{...row,flexWrap:'wrap',gap:4}}>
     {monthlyNames.map((name,i)=>{
      const mine=kept.includes(i)
      const a11y=[copy.try,label(i),translate(save.locale,name),i===now?copy.current:'',mine?copy.kept:'',!mine&&i!==now?copy.preview:''].filter(Boolean).join(', ')
      return <Tap label={a11y} face={i===at?'gold':mine?'blue':'slate'} testID={'month-'+i} selected={i===at} key={name} onPress={()=>show(i)}>
       <View style={{...center,width:cell,height:Math.max(42,tile+5)}}>
        <Pic name={'monthly/'+i} size={tile}/>
        {i===now&&<Pic name="icons/crown" size={18} style={{position:'absolute',left:1,top:1}}/>}
        {mine&&<Pic name="icons/medal" size={19} style={{position:'absolute',right:1,bottom:1}}/>}
       </View>
      </Tap>
     })}
    </View>
   </View>
  </ScrollView>
 </View>
}
