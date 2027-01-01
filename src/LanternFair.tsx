import React,{useEffect,useRef,useState} from 'react'
import {Modal,Platform,Pressable,ScrollView,useWindowDimensions,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {fairDay,LANTERN_GOLD,lightOffer,STAGES,type FairView,type LightOffer} from '../packages/game-core/lanterns'
import type {World} from '../packages/game-core/world'
import {Back,navy} from './Chrome'
import {T,Tap,Pic,CTA,center,fill,row,spread,gold,white,useScreen} from './ui'
import {fairText,fairTitle} from './FairCopy'

export type FairOutcome='ok'|'blocked'|'uncertain'
export type FairOperation=(offer:LightOffer|null)=>Promise<FairOutcome>

function focus(id:string){
 if(Platform.OS==='web')requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-testid="'+id+'"]')?.focus())
}

type FairProps={
 locale:Locale,world:World,crew:number,view:FairView,shared:boolean,apply:FairOperation,
}
export function LanternFair({locale,world,crew,view,shared,apply}:FairProps){
 const [open,show]=useState(false)
 const [armed,arm]=useState(false)
 const [pending,wait]=useState(false)
 const [problem,warn]=useState<Exclude<FairOutcome,'ok'>>()
 const [offer,review]=useState<LightOffer|null>(null)
 const sending=useRef(false)
 // The modal lives outside the scrolling playfield. A short browser window
 // may be much smaller than the minimum height of the underlying page.
 const screen=useScreen(),viewport=useWindowDimensions()
 const {large}=screen,h=Math.min(viewport.height,screen.h)
 const wide=Platform.OS==='web'&&viewport.width>=550&&h<530
 const w=wide?Math.min(822,viewport.width-16):screen.w
 const compact=h<710||w<370||large
 const text=(k:Parameters<typeof fairText>[1])=>fairText(locale,k)
 const team=world.crews[crew]
 const built=team.buildings.length===3,rich=team.gold>=LANTERN_GOLD
 const {stage,lit}=view,done=stage===STAGES.length
 const canGive=!done&&!lit&&built&&rich
 const today=fairDay(world)
 const art='lantern-fair/'+stage,title=fairTitle(locale,stage)
 const span=wide?Math.min(w*.42,Math.max(125,(h-(large?141:133))*16/9)):Math.min(428,w-34,h*(compact?.49:.54))
 const asking=offer!==null&&offer.day===today&&offer.crew===crew&&canGive
 // Confirm appears in a different position. Also ignore the second half of
 // a double tap while the new review and its Cancel focus are settling.
 useEffect(()=>{
   if(!asking){arm(false);return}
   const timer=setTimeout(()=>arm(true),380)
   return ()=>clearTimeout(timer)
 },[asking])
 const state=done?'complete':lit?'lit':!built?'build':!rich?'low':null

 function close(){
   if(sending.current)return
   if(asking){review(null);focus('fair-review');return}
   show(false);review(null);focus('fair-open')
 }
 useEffect(()=>{
   if(offer&&(offer.day!==today||offer.crew!==crew||!canGive)){
     review(null)
     if(!lit&&!done)warn('blocked')
   }
   if(lit||done)warn(undefined)
 },[today,crew,offer,canGive,lit,done])
 async function settle(write:LightOffer|null){
   if(sending.current||write&&(!asking||!armed))return
   sending.current=true;wait(true)
   try{
     const status=await apply(write)
     warn(status==='ok'?undefined:status)
   }catch{warn('uncertain')}
   finally{review(null);sending.current=false;wait(false);focus('fair-back')}
 }
 const heading=<View style={{...spread,paddingHorizontal:8,paddingTop:wide?0:7}}>
  <Back testID="fair-back" disabled={pending} onPress={close}/>
  <T title verbatim color={white} size={wide&&w<730?17:compact?19:24} style={{flexShrink:1}}>{text('name')}</T>
  <View style={{width:wide&&w<730?8:44}}/>
 </View>
 const balance=<T testID="fair-balance" verbatim size={16} color="#D9F5FF">{text('balance')} · {team.gold}</T>
 const scene=<>
  <View testID={'fair-stage-'+stage} style={center}>
   <Pic key={art} name={art} style={{width:span,height:span*9/16}}/>
   <T testID="fair-caption" title verbatim color={gold} size={wide&&h<300?15:compact?18:23}>{title} · {stage}/{STAGES.length}</T>
  </View>
  <View style={{...row,gap:wide?3:5}}>
   {STAGES.map((v,i)=><View key={v} style={{backgroundColor:i<stage?'#FFCB4A':'#486183',borderRadius:4,width:'15%',height:6}}/>)}
  </View>
 </>
 const details=<View accessibilityLiveRegion="polite" style={{gap:5}}>
   {!wide&&balance}
   {pending?<T title verbatim color={gold}>{text('wait')}</T>
   :asking?<>
     <T title verbatim color={white} size={compact?17:21}>{text('spend')}</T>
     <T verbatim color={gold}>{team.gold} → {team.gold-LANTERN_GOLD}</T>
    </>
   :<>
     <T verbatim size={compact?15:17} color={white}>{text(shared?'shared':'personal')} {text('temporary')}</T>
     {state&&<T title verbatim testID={lit?'fair-lit':'fair-note'} size={16} color={gold}>{text(state)}</T>}
     {!state&&<T verbatim size={15} color="#D4E4FA">{text('daily')}</T>}
     {problem&&!lit&&!done&&<T verbatim size={16} color="#FFD69A">{text(problem)}</T>}
    </>}
  </View>
 const controls=!pending&&(asking?<>
    <CTA testID="fair-confirm" disabled={!armed} size={compact?17:21} label={text('confirm')} onPress={()=>void settle(offer)} style={{minHeight:wide&&h<280?46:54}}/>
    <Tap testID="fair-cancel" verbatim label={text('cancel')} face="slate" onPress={close} style={{minHeight:wide&&h<280?44:50}}>
     <T title verbatim color={white}>{text('cancel')}</T>
    </Tap>
   </>:problem==='uncertain'&&!lit&&!done?
    <CTA testID="fair-check" size={18} label={text('check')} onPress={()=>void settle(null)}/>
   :canGive&&<CTA testID="fair-review" size={compact?17:21} style={{minHeight:wide?46:54}} label={text('review')+' · '+LANTERN_GOLD} onPress={()=>{
     warn(undefined);review(lightOffer(world,crew));focus('fair-cancel')
   }}/>)

 return <>
  <Tap testID="fair-open" verbatim label={text('name')+' · '+title} onPress={()=>show(true)}
    style={{paddingHorizontal:10,paddingVertical:4,borderRadius:15,borderWidth:1,borderColor:'#6C96A9',backgroundColor:'#112D50'}}>
   <View style={{...spread,gap:9}}>
    <Pic name={art} style={{width:82,height:46}}/>
    <View style={{flex:1}}>
     <T title verbatim size={16} color={white}>{text('name')}</T>
     <T verbatim size={15} color={gold}>{title}</T>
    </View>
    <Pic name="icons/back" size={20} style={{transform:[{rotate:'180deg'}]}}/>
   </View>
  </Tap>
  {open&&<Modal transparent visible statusBarTranslucent onRequestClose={close} animationType="none" onShow={()=>focus('fair-back')}>
   <View style={{flex:1,...center,padding:wide?8:10,backgroundColor:'#03091ADD'}}>
    <Pressable style={fill} accessible={false} focusable={false} onPress={close}/>
    <View accessibilityViewIsModal testID="fair-sheet" style={{width:'100%',maxWidth:wide?822:460,maxHeight:Math.max(100,h-(wide?16:28)),overflow:'hidden',backgroundColor:navy,borderRadius:24,borderWidth:2,borderColor:'#BC8952'}}>
     <LinearGradient colors={['#132442','#303557','#142544',navy]} locations={[0,.32,.55,1]} style={fill}/>
     {wide?<View style={{flexDirection:'row',height:Math.min(325,h-20)}}>
      <View style={{width:'43%',backgroundColor:'#06193666'}}>
       {heading}
       <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center',gap:5,paddingBottom:6,paddingHorizontal:3}}>
        {scene}
        {balance}
       </ScrollView>
      </View>
      <View style={{flex:1,padding:8,gap:6}}>
       <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center'}} keyboardShouldPersistTaps="handled">
        {details}
       </ScrollView>
       {controls}
      </View>
     </View>:<>
      {heading}
      <ScrollView contentContainerStyle={{paddingHorizontal:12,paddingBottom:14,gap:compact?7:11}} keyboardShouldPersistTaps="handled">
       {scene}
       {details}
       {controls}
      </ScrollView>
     </>}
    </View>
   </View>
  </Modal>}
 </>
}
