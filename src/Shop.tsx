import React,{useEffect,useRef,useState} from 'react'
import {View,ScrollView,Switch,TextInput,Platform,Linking} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {translate} from './words'
import {deliverable,products,planStatus,restoreNotice,type Product} from '../packages/game-core/catalog'
import type {Save} from '../packages/game-core/progress'
import {T,Tap,CTA,Pic,row,spread,center,fill,white,ink,gold,useScreen} from './ui'
import {navy} from './Chrome'
import {SkyWorld} from './Realms'
import {Frame,useTimeline} from './Motion'
import {Titlebar,Option,type Hub} from './Lodge'
import {billingPortal,prices,checkout,canBuy,storeMessage,purchasePending,refreshRights} from './checkout'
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
const shopCopy={
 en:{remove:'Remove style',using:'On your map',season:'Keep the 10 free pins you earn. The other 30 require an active pass and this season’s XP.',cancelled:'Purchase cancelled',retry:'Refresh prices'},
 bs:{remove:'Ukloni izgled',using:'Na tvojoj mapi',season:'Zadrži 10 besplatnih znački koje osvojiš. Za još 30 trebaju aktivna propusnica i XP ove sezone.',cancelled:'Kupovina otkazana',retry:'Osvježi cijene'},
 hr:{remove:'Ukloni izgled',using:'Na tvojoj karti',season:'Zadrži 10 besplatnih znački koje osvojiš. Za još 30 trebaju aktivna propusnica i XP ove sezone.',cancelled:'Kupnja otkazana',retry:'Osvježi cijene'},
 sr:{remove:'Уклони изглед',using:'На твојој мапи',season:'Задржи 10 бесплатних значки које освојиш. За још 30 требају активна пропусница и XP ове сезоне.',cancelled:'Куповина отказана',retry:'Освежи цене'}
}
const interval=(id:string)=>id==='plus-month'?'Monthly plan':id==='plus-year'?'Annual plan':undefined
const checkPurchase={en:'Check purchase',bs:'Provjeri kupovinu',hr:'Provjeri kupnju',sr:'Провери куповину'}
function productArt(product:Product){
 return product.id==='season'?'regalia/35':product.art
}
// Only the animation needs to update at 10 fps, not the product rail.
function Display({product,size}:{product:Product,size:number}){
 const {calm,reduced}=useScreen(),moving=product.animation&&!calm&&!reduced
 const time=useTimeline(1600,!!moving,true,10)
 return moving&&product.animation?<Frame name={product.animation} rows={4} size={size} index={Math.floor(16*time)%16}/>:<Pic name={productArt(product)} size={size}/>
}

export function Store({save,set,go,focus,verified,accountId}:Hub&{focus?:string,verified:(owned:string[])=>void,accountId?:string}){
 const {w,h,large,reduced,calm}=useScreen(),small=h<700
 const copy=shopCopy[save.locale],tr=(text:string)=>translate(save.locale,text)
 const [id,pick]=useState(()=>Math.max(0,products.findIndex(p=>p.id===(focus??'divine-'+save.role))))
 const [status,say]=useState(''),[busy,pause]=useState(false),[retry,reload]=useState(0)
 const [quotes,quote]=useState<{owner:string,rates:Record<string,string>}>()
 const [failed,fail]=useState(false)
 const rail=useRef<React.ComponentRef<typeof ScrollView>>(null),alive=useRef(false),working=useRef(false)
 const product=products[id],term=interval(product.id)
 const waiting=purchasePending(accountId,product.id)
 const price=!waiting&&quotes?.owner===accountId?quotes?.rates[product.id]:undefined
 const owned=save.owned.includes(product.id)&&deliverable(product.id)
 const plan=term?planStatus(save.owned,product.id):undefined
 const capital=product.id.startsWith('capital-')?product.id.slice(8):undefined
 const wearing=owned&&(capital?capital===save.landmark:product.hero===save.role&&save.skin===4)
 const available=!!plan||owned||!!price||waiting
 const size=Math.floor(Math.min(w-98,h*(small?term?.21:.27:.32))),tile=small?55:70
 const caption=plan||(wearing?capital?copy.using:'Equipped':owned?'In your collection':price?'No gameplay advantage':'Preview only · purchases unavailable')
 const review=(index:number,animated:boolean)=>{
  rail.current?.scrollTo({x:Math.max(0,12+index*(tile+6)+tile/2-w/2),animated:animated&&!reduced&&!calm})
 }
 function select(index:number){
  if(working.current)return
  pick(index);review(index,true);say('')
 }
 useEffect(()=>{
  alive.current=true
  return ()=>{alive.current=false}
 },[])
 useEffect(()=>{
  let current=true
  quote(undefined);fail(false)
  if(accountId&&canBuy)void prices(accountId).then(rates=>{
   if(current)quote({owner:accountId,rates})
  }).catch(error=>{if(current){fail(true);say(storeMessage(error))}})
  return ()=>{current=false}
 },[accountId,retry])
 async function act(intent:'buy'|'restore'|'manage'|'check'){
  if(working.current)return
  if((!canBuy&&intent!=='check')||!accountId){
   if(intent==='manage')say('Manage billing in your original store.')
   else if(canBuy)go('Connect')
   else say('Preview only · store connection unavailable')
   return
  }
  working.current=true
  pause(true);say('Store verification pending')
  try{
   if(intent==='manage'){
    const link=await billingPortal(accountId)
    if(alive.current){await Linking.openURL(link);say('')}
    return
   }
   const restoring=intent==='restore'
   const rights=intent==='check'?await refreshRights(accountId):
    await checkout(accountId,restoring?undefined:product.id,price,()=>alive.current)
   if(!alive.current)return
   verified(rights)
   say(purchasePending(accountId,product.id)?'':restoring?restoreNotice(rights):rights.includes(product.id)?'Added to your collection':
    (term&&planStatus(rights,product.id))||'Store verification pending. Restore to check again.')
  }catch(error){
   if(!alive.current)return
   const message=storeMessage(error)
   say(intent==='manage'?'Manage billing in your original store.':message==='Cancelled'?copy.cancelled:message)
   if(intent==='buy'&&message!=='Cancelled'&&!purchasePending(accountId,product.id)){quote(undefined);fail(true)}
  }finally{
   working.current=false
   if(alive.current)pause(false)
  }
 }
 function equip(){
  if(working.current)return
  if(term){go('Plus');return}
  if(!owned)return
  if(product.id==='season'){go('Pass');return}
  if(product.hero)set({skin:4,role:product.hero,chosen:true})
  else if(capital)set({landmark:wearing?undefined:capital})
  go(product.hero?'Hero':'War')
 }
 const action=plan?'View Plus':owned?(wearing&&capital?copy.remove:product.animation&&!wearing?'Equip':'View'):
  waiting?checkPurchase[save.locale]:'Buy · '+price
 const arrow=(v:number)=><Tap label={v<0?'Previous item':'Next item'} disabled={busy} style={{...center,width:45,height:54}} onPress={()=>select((products.length+id+v)%products.length)}>
  <Pic name="icons/back" size={33} style={{alignSelf:'center',transform:[{rotate:v>0?'180deg':'0deg'}]}}/>
 </Tap>
 const link=(label:string,action:()=>void,testID?:string)=><Tap label={label} testID={testID} disabled={busy} style={center} onPress={action}>
   <T title size={small?15:17} color="#DBE8FD">{label}</T>
 </Tap>
 return <View style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={4} flight={false}/>
  <LinearGradient style={fill} colors={['#04163866','#12224B22',navy,navy]} locations={[0,.13,.46,1]}/>
  <Titlebar label="Shop" back={()=>go('Hero')} tail={<T title size={15} color={white} style={{minWidth:44}}>{id+1}/{products.length}</T>}/>
  <ScrollView contentContainerStyle={{flexGrow:1,gap:small?6:12,justifyContent:'space-evenly',paddingBottom:small?6:15}}>
   <View style={spread}>{arrow(-1)}<Display product={product} size={size}/>{arrow(1)}</View>
   <View style={{gap:small?3:6,paddingHorizontal:small?12:20}}>
    <T color={gold} title size={small?15:17} style={{textShadowColor:ink,textShadowRadius:5}}>{term??(product.animation?'CELESTIAL · SHOP EXCLUSIVE':'WITLANDS')}</T>
    <T color={white} title size={small?large?23:26:32} style={{textShadowColor:ink,textShadowRadius:5}}>{product.title}</T>
    <T color="#E0ECFB" size={small?15:17}>{product.id==='season'?copy.season:product.about}</T>
   </View>
   <ScrollView ref={rail} onContentSizeChange={()=>review(id,false)} horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0,flexShrink:0}} contentContainerStyle={{paddingHorizontal:12,gap:6}}>
    {products.map((p,i)=><Tap key={p.id} label={interval(p.id)??p.title} selected={i===id} disabled={busy} testID={'product-'+p.id} onPress={()=>select(i)}>
     <View style={{...center,width:tile,height:tile,borderWidth:i===id?2:1,borderRadius:14,backgroundColor:i===id?'#284F76':'#112F50',borderColor:i===id?gold:'#33587D'}}>
      <Pic name={productArt(p)} size={interval(p.id)?tile-16:tile-6} style={interval(p.id)?{marginBottom:12}:undefined}/>
      {!!interval(p.id)&&<View style={{position:'absolute',bottom:0,alignSelf:'center',backgroundColor:navy,borderRadius:7,paddingHorizontal:3}}>
       <T title size={15} color={gold}>{p.id==='plus-month'?1:12}{save.locale==='sr'?'м':save.locale==='en'?'mo':'mj'}</T>
      </View>}
     </View>
    </Tap>)}
   </ScrollView>
   <View style={{paddingHorizontal:small?11:18,gap:small?4:8}}>
    <View accessibilityLiveRegion="polite" style={{...center,borderRadius:13,backgroundColor:'#142F50',paddingHorizontal:9,paddingVertical:small?7:10}}>
     <T title color={gold} size={small?15:17}>{status||(waiting&&!plan&&!owned?'Store verification pending':caption)}</T>
    </View>
    {term&&!plan&&price&&<T color="#DBE8FD" size={15}>{product.id==='plus-month'?'Optional. Renews monthly until you cancel in the store.':'Optional. Renews yearly until you cancel in the store.'}</T>}
    {available&&<CTA testID="shop-action" label={action} disabled={busy} onPress={()=>plan||owned?equip():void act(waiting?'check':'buy')}/>}
    {failed&&!waiting&&link(copy.retry,()=>{say('');reload(retry+1)})}
    {plan&&link('Manage subscription',()=>void act('manage'))}
    <View style={{...row,gap:12}}>
     <View style={{flex:1}}>{term?link('Monthly outfit',()=>go('Monthly'),'shop-outfit'):link('All 40 tiers',()=>go('Pass'),'shop-tiers')}</View>
     <View style={{flex:1}}>{canBuy&&!accountId?link('Save your land',()=>go('Connect'),'restore'):link(small?'Restore':'Restore purchases',()=>void act('restore'),'restore')}</View>
    </View>
   </View>
  </ScrollView>
 </View>
}
