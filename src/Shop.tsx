import React,{useEffect,useRef,useState} from 'react'
import {View,ScrollView,Switch,TextInput,Platform,Linking} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {translate} from './words'
import {deliverable,products,planStatus,restoreNotice} from '../packages/game-core/catalog'
import type {Save} from '../packages/game-core/progress'
import {T,Tap,CTA,Pic,row,spread,center,fill,white,ink,gold,useScreen} from './ui'
import {navy} from './Chrome'
import {SkyWorld} from './Realms'
import {Frame,useTimeline} from './Motion'
import {Titlebar,Option,type Hub} from './Lodge'
import {billingPortal,prices,checkout,canBuy} from './checkout'
import {Account} from './Account'
import type {Journey} from './campaign'
import {reminder} from './reminder'

const pages=Platform.OS==='web'&&typeof location!=='undefined'?location.origin:process.env.EXPO_PUBLIC_WEB_URL
const privacy=pages&&/^https?:\/\//.test(pages)?new URL('/privacy.html',pages).href:undefined
const labels={sound:'Sound effects',music:'Ambience',haptics:'Vibration',calm:'Calm mode',alerts:'Daily reminder',reduced:'Reduced motion',large:'Large text'}
const languages={en:'English',bs:'Bosanski',hr:'Hrvatski',sr:'Српски'} as const
export function Settings({save,set,go,back,restore,manage,initialAccount,accountId}:Hub&{accountId?:string,initialAccount?:boolean,manage?:boolean,back:()=>void,restore:(j:Journey)=>void}){
 const [account,open]=useState(!!manage||!!initialAccount),[msg,say]=useState('')
 async function change(k:keyof typeof labels,v:boolean){
  const options={...save.settings,[k]:v}
  if(k==='calm'&&v){options.alerts=false;await reminder(false).catch(()=>false)}
  if(k==='alerts'){
    options.alerts=await reminder(v,save.locale).catch(()=>false)
    if(v&&!options.alerts)say('Daily reminders need a phone with notifications enabled.')
  }
  set({settings:options})
 }
 return <View style={{flex:1,backgroundColor:navy}}>
  <Titlebar label={account?manage?'Manage account':'Save your land':'Settings'} back={()=>account&&!initialAccount&&!manage?open(false):back()}/>
  <ScrollView contentContainerStyle={{padding:20,gap:10}} keyboardShouldPersistTaps="handled">
   {account?<Account key={accountId??'guest'} owner={accountId} deleted={()=>say('Account deleted.')} manage={manage} save={save} restore={restore}/>:<>
    {(Object.keys(labels) as (keyof typeof labels)[]).map(k=><View key={k} style={{...spread,minHeight:46}}>
     <View style={{flex:1}}><T color={white} size={18} style={{textAlign:'left'}}>{labels[k]}</T>
     {k==='calm'&&<T color="#BAD8F0" size={15} style={{textAlign:'left'}}>No notifications, streaks or timers</T>}</View>
     <Switch accessibilityLabel={translate(save.locale,labels[k])} testID={'toggle-'+k} value={save.settings[k]} disabled={k==='alerts'&&save.settings.calm} onValueChange={v=>change(k,v)}/>
    </View>)}
    <T title color={gold} size={20}>Puzzle language</T>
    <View style={{...spread,flexWrap:'wrap'}}>{(Object.keys(languages) as (keyof typeof languages)[]).map(k=>
      <Tap key={k} label={languages[k]} style={{...center,width:'48%',borderBottomWidth:2,borderColor:k===save.locale?gold:'#466A8B'}} onPress={()=>{set({locale:k});if(save.settings.alerts)void reminder(true,k).catch(()=>set({settings:{...save.settings,alerts:false}}))}}><T title color={white}>{languages[k]}</T></Tap>)}</View>
    {!save.settings.calm&&save.streak>0&&<T color={gold}>Daily streak · {save.streak} · two rest days included</T>}
    <Option label="Save your land" action={()=>open(true)} icon="icons/seal"/>
    {privacy&&<Option label="Privacy and data" action={()=>void Linking.openURL(privacy).catch(()=>say('Connection interrupted'))}/>}
    <Option label="Shop" action={()=>go('Shop')} icon="icons/crown"/>
   </>}
   {!!msg&&<T color={gold}>{msg}</T>}
  </ScrollView>
  <CTA style={{margin:17}} label="Back to map" testID="back-map" onPress={()=>go('Map')}/>
 </View>
}
export function Store({save,set,go,focus,verified}:Hub&{focus?:string,verified:(owned:string[])=>void}){
 const alive=useRef(true)
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false}},[])
 const {w,h,calm,reduced}=useScreen()
 const [id,pick]=useState(Math.max(0,products.findIndex(p=>p.id===(focus??'divine-'+save.role))))
 const [status,say]=useState(''),[busy,pause]=useState(false),[rates,quote]=useState<Record<string,string>>({})
 const product=products[id],price=rates[product.id],plus=product.id.startsWith('plus-')
 const owned=save.owned.includes(product.id)&&deliverable(product.id)
 const plan=plus?planStatus(save.owned,product.id):undefined
 const time=useTimeline(1600,!calm&&!!product.animation&&!reduced,true,10)
 const size=Math.min(w*.75,h*.34)
 useEffect(()=>{void prices().then(quote).catch(e=>say(e.message))},[])
 async function buy(id?:string){
   if(busy)return
   pause(true)
   try{
    const rights=await checkout(id,price)
    if(!alive.current)return
    verified(rights);say(!id?restoreNotice(rights):rights.includes(id)?'Added to your collection':'Store verification pending. Restore to check again.')
   }catch(e){say((e as Error).message)}finally{pause(false)}
 }
 function equip(){
   if(product.id==='season'){go('Pass');return}
   if(product.id.startsWith('plus-')){go('Plus');return}
   if(product.hero)set({skin:4,role:product.hero})
   else if(product.id.startsWith('capital-'))set({landmark:product.id.slice(8)})
   go(product.hero?'Hero':'War')
 }
 const arrow=(v:number)=><Tap label={v<0?'Previous item':'Next item'} style={center} onPress={()=>{pick((products.length+id+v)%products.length);say('')}}><Pic name="icons/back" size={36} style={{transform:[{rotate:v>0?'180deg':'0deg'}]}}/></Tap>
 return <View style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={4} flight={false}/>
  <LinearGradient style={fill} colors={['#04163855','#12224B22',navy,navy]} locations={[0,.17,.53,1]}/>
  <Titlebar label="Shop" back={()=>go('Hero')}/>
   <ScrollView contentContainerStyle={{flexGrow:1,gap:10,justifyContent:'space-between',paddingBottom:14}}>
    <View style={spread}>{arrow(-1)}
     {product.animation&&!reduced&&!calm?<Frame name={product.animation} rows={4} size={size} index={Math.floor(16*time)%16}/>:<Pic name={product.art} size={size}/>}
     {arrow(1)}</View>
    <View style={{gap:8,paddingHorizontal:20}}>
     <T color={gold} title size={17}>{product.animation?'CELESTIAL  ·  SHOP EXCLUSIVE':'WITLANDS'}</T>
     <T color={white} title size={32}>{product.title}</T>
     <T color={white}>{product.about}</T>
     {plus&&<Tap label="Monthly outfit" onPress={()=>go('Monthly')} style={center}><T title color={gold}>Monthly outfit</T></Tap>}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{paddingHorizontal:12,gap:5}}>
     {products.map((p,i)=><Tap key={p.id} label={p.title} testID={'product-'+p.id} style={{borderBottomWidth:3,borderColor:i===id?gold:'#41678D'}} onPress={()=>{pick(i);say('')}}><Pic name={p.art} size={73}/></Tap>)}
    </ScrollView>
    <View style={{paddingHorizontal:18,gap:7}}>
     <T color={gold} size={16}>{status||(canBuy&&price?'No gameplay advantage':'Preview only · purchases unavailable')}</T>
     {plus&&<View style={{gap:6}}>
       <T title size={19} color={white}>{product.id==='plus-month'?'Monthly plan':'Annual plan'}</T>
       {plan?<T title color={gold}>{plan}</T>:<T color="#DBE8FD" size={15}>{product.id==='plus-month'?'Optional. Renews monthly until you cancel in the store.':'Optional. Renews yearly until you cancel in the store.'}</T>}
       {plan&&<Tap label="Manage subscription" style={center} onPress={()=>void billingPortal().then(link=>Linking.openURL(link)).catch(()=>say('Manage billing in your original store.'))}><T color={gold} title>Manage subscription</T></Tap>}
     </View>}
     <CTA label={plan?'View Plus':owned?(product.animation?'Equip':'View'):price?'Buy · '+price:product.price} disabled={busy||!plan&&!owned&&!price} onPress={()=>plan||owned?equip():buy(product.id)}/>
     <View style={spread}><Tap label="Season items" style={center} onPress={()=>go('Pass')}><T color={white}>All 40 tiers</T></Tap>
     <Tap label="Restore" testID="restore" style={center} onPress={()=>buy()} disabled={busy}><T color={white}>Restore purchases</T></Tap></View>
    </View>
   </ScrollView>
 </View>
}
