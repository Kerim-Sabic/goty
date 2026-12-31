import React,{useEffect,useState} from 'react'
import {View,ScrollView,Switch,TextInput,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {products,tiers} from '../packages/game-core/catalog'
import type {Save} from '../packages/game-core/progress'
import {T,Tap,CTA,Pic,row,spread,center,fill,white,ink,gold,useScreen} from './ui'
import {navy} from './Chrome'
import {SkyWorld} from './Realms'
import {Frame,useTimeline} from './Motion'
import {Titlebar,Option,type Hub} from './Lodge'
import {prices,checkout,canBuy} from './checkout'
import {configured,confirmSave,requestSave,syncSave,removeAccount,backend} from './cloud'
import {reminder} from './reminder'

const labels={sound:'Sound effects',music:'Ambience',haptics:'Vibration',calm:'Calm mode',alerts:'Daily reminder',reduced:'Reduced motion',large:'Large text'}
const languages={en:'English',bs:'Bosanski',hr:'Hrvatski',sr:'Српски'} as const
export function Settings({save,set,go,back}:Hub&{back:()=>void}){
 const [account,open]=useState(false),[email,type]=useState(''),[code,enter]=useState(''),[sent,stage]=useState(false)
 const [msg,say]=useState(''),[logged,user]=useState(false),[confirm,arm]=useState(false)
 useEffect(()=>{if(configured)void backend().auth.getSession().then(r=>user(!!r.data.session))},[])
 async function connect(){
  try{
   if(logged){await syncSave();say('Land saved.')}
   else if(sent){await confirmSave(email,code);user(true);say('Land saved.')}
   else {await requestSave(email);stage(true);say('Check your email for your code.')}
  }catch(e){say((e as Error).message)}
 }
 const field={borderRadius:12,fontFamily:'Onest',fontSize:18,padding:13,backgroundColor:white,color:ink}
 async function change(k:keyof typeof labels,v:boolean){
  const options={...save.settings,[k]:v}
  if(k==='calm'&&v){options.alerts=false;await reminder(false).catch(()=>false)}
  if(k==='alerts'){
    options.alerts=await reminder(v).catch(()=>false)
    if(v&&!options.alerts)say('Daily reminders need a phone with notifications enabled.')
  }
  set({settings:options})
 }
 return <View style={{flex:1,backgroundColor:navy}}>
  <Titlebar label={account?'Save your land':'Settings'} back={()=>account?open(false):back()}/>
  <ScrollView contentContainerStyle={{padding:20,gap:10}} keyboardShouldPersistTaps="handled">
   {account?<><Pic name="realm/0" size={172} style={{alignSelf:'center'}}/>
    <T title color={white} size={24}>{configured?logged?'Connected':'Keep your progress':'Saved on this device'}</T>
    {!configured?<T color="#BAD8F0">This playtest uses local saves. Cloud accounts are unavailable.</T>:
     <>
      {!logged&&<TextInput value={email} onChangeText={type} style={field} autoCapitalize="none" placeholder="Email address" keyboardType="email-address" editable={!sent}/>}
      {sent&&!logged&&<TextInput value={code} onChangeText={enter} style={field} placeholder="Email code" keyboardType="numeric" textContentType="oneTimeCode"/>}
      <CTA label={logged?'Save now':sent?'Verify email':'Email a code'} onPress={connect}/>
      {logged&&<Option label={confirm?'Permanently delete cloud account':'Delete account'} note={confirm?'This removes your cloud save and account. Your subscription is managed in the store.':'Review before deleting'} action={()=>{if(!confirm){arm(true);return}void removeAccount().then(()=>{user(false);say('Account deleted.')}).catch(e=>say(e.message))}}/>}
     </>}
    <T color="#BEDAF0" size={16}>Game progress, preferences and answer reports stay on this device during local play. A shared challenge includes the round code and game settings.</T>
   </>:<>
    {(Object.keys(labels) as (keyof typeof labels)[]).map(k=><View key={k} style={{...spread,minHeight:46}}>
     <View style={{flex:1}}><T color={white} size={18} style={{textAlign:'left'}}>{labels[k]}</T>
     {k==='calm'&&<T color="#BAD8F0" size={15} style={{textAlign:'left'}}>No notifications, streaks or timers</T>}</View>
     <Switch accessibilityLabel={labels[k]} testID={'toggle-'+k} value={save.settings[k]} disabled={k==='alerts'&&save.settings.calm} onValueChange={v=>change(k,v)}/>
    </View>)}
    <T title color={gold} size={20}>Puzzle language</T>
    <View style={{...spread,flexWrap:'wrap'}}>{(Object.keys(languages) as (keyof typeof languages)[]).map(k=>
      <Tap key={k} label={languages[k]} style={{...center,width:'48%',borderBottomWidth:2,borderColor:k===save.locale?gold:'#466A8B'}} onPress={()=>set({locale:k})}><T title color={white}>{languages[k]}</T></Tap>)}</View>
    {!save.settings.calm&&save.streak>0&&<T color={gold}>Daily streak · {save.streak} · two rest days included</T>}
    <Option label="Save your land" action={()=>open(true)} icon="icons/seal"/>
    <Option label="Shop" action={()=>go('Shop')} icon="icons/crown"/>
   </>}
   {!!msg&&<T color={gold}>{msg}</T>}
  </ScrollView>
  <CTA style={{margin:17}} label="Back to map" testID="back-map" onPress={()=>go('Map')}/>
 </View>
}
export function Store({save,set,go,pass=false}:Hub&{pass?:boolean}){
 const {w,h,calm,reduced}=useScreen()
 const [id,pick]=useState(save.skin===4?save.role==='mage'?1:0:0)
 const [status,say]=useState(''),[busy,pause]=useState(false),[rates,quote]=useState<Record<string,string>>({})
 const product=products[id],price=rates[product.id],owned=save.owned.includes(product.id)
 const time=useTimeline(1600,!calm&&!pass&&!!product.animation,true,12)
 const size=Math.min(w*.75,h*.34)
 useEffect(()=>{void prices().then(quote).catch(e=>say(e.message))},[])
 async function buy(id?:string){
   if(busy)return
   pause(true)
   try{
    const rights=await checkout(id,price)
    const patch:Partial<Save>={owned:rights}
    if(save.skin===4&&!rights.includes('divine-'+save.role))patch.skin=0
    if(save.landmark&&!rights.includes('capital-'+save.landmark))patch.landmark=undefined
    set(patch);say(id?'Added to your collection':'Purchases restored')
   }catch(e){say((e as Error).message)}finally{pause(false)}
 }
 function equip(){
   if(product.hero)set({skin:4,role:product.hero})
   else if(product.id.startsWith('capital-'))set({landmark:product.id.slice(8)})
   go(product.hero?'Hero':'War')
 }
 const arrow=(v:number)=><Tap label={v<0?'Previous item':'Next item'} style={center} onPress={()=>{pick((products.length+id+v)%products.length);say('')}}><Pic name="icons/back" size={36} style={{transform:[{rotate:v>0?'180deg':'0deg'}]}}/></Tap>
 return <View style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={4} flight={false}/>
  <LinearGradient style={fill} colors={['#04163855','#12224B22',navy,navy]} locations={[0,.17,.53,1]}/>
  <Titlebar label={pass?'Season rewards':'Shop'} back={()=>go('Hero')}/>
  {pass?<><ScrollView contentContainerStyle={{padding:16,gap:6}}>
   <T title size={23} color={gold}>{Math.min(40,Math.floor(save.xp/60))} / 40 tiers</T>
   {tiers.map(t=><View key={t.id} style={{...spread,backgroundColor:navy,padding:8,gap:8}}>
    <Pic name={t.art} size={60}/>
    <View style={{flex:1}}><T title color={white} size={18} style={{textAlign:'left'}}>{t.title}</T>
    <T color={gold} size={15} style={{textAlign:'left'}}>{t.free?'Free':'Pass'} · {t.xp} XP</T></View>
    <T title color={white}>#{t.id}</T>
   </View>)}
  </ScrollView><CTA label="Back to hero" style={{margin:18}} onPress={()=>go('Hero')}/></>:
   <ScrollView contentContainerStyle={{flexGrow:1,gap:10,justifyContent:'space-between',paddingBottom:14}}>
    <View style={spread}>{arrow(-1)}
     {product.animation&&!reduced&&!calm?<Frame name={product.animation} rows={4} size={size} index={Math.floor(16*time)%16}/>:<Pic name={product.art} size={size}/>}
     {arrow(1)}</View>
    <View style={{gap:8,paddingHorizontal:20}}>
     <T color={gold} title size={17}>{product.animation?'CELESTIAL  ·  SHOP EXCLUSIVE':'WITLANDS'}</T>
     <T color={white} title size={32}>{product.title}</T>
     <T color={white}>{product.about}</T>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{paddingHorizontal:12,gap:5}}>
     {products.map((p,i)=><Tap key={p.id} label={p.title} testID={'product-'+p.id} style={{borderBottomWidth:3,borderColor:i===id?gold:'#41678D'}} onPress={()=>{pick(i);say('')}}><Pic name={p.art} size={73}/></Tap>)}
    </ScrollView>
    <View style={{paddingHorizontal:18,gap:7}}>
     <T color={gold} size={16}>{status||(canBuy?'No gameplay advantage':'Preview only · purchases unavailable')}</T>
     <CTA label={owned?'Equip':price?'Buy · '+price:product.price} disabled={busy||!owned&&!price} onPress={()=>owned?equip():buy(product.id)}/>
     <View style={spread}><Tap label="Season items" style={center} onPress={()=>go('Pass')}><T color={white}>All 40 tiers</T></Tap>
     <Tap label="Restore" testID="restore" style={center} onPress={()=>buy()} disabled={busy}><T color={white}>Restore purchases</T></Tap></View>
    </View>
   </ScrollView>}
 </View>
}
