import {wornKeeper} from '../packages/game-core/expedition'
import React,{useRef,useState} from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {tiers} from '../packages/game-core/catalog'
import {hasPass,mayWear,kit,kindOf,wear,unwear,seasonXP} from '../packages/game-core/achievements'
import {seasonDates,seasonDaysLeft,seasonSku} from '../packages/game-core/seasons'
import type {World} from '../packages/game-core/world'
import {Character,type Hub} from './Lodge'
import {T,Tap,CTA,Segment,segmentPalette,Pic,row,fill,white,gold,ink,useScreen} from './ui'
import {fx} from './sound'
import {translate} from './words'
import {Back,navy} from './Chrome'
import {SkyWorld} from './Realms'
import {useUtcDay} from './Monthly'
import {pinArt,Kit,bestRank} from './Pin'
import {seasonCopy,dayText,rangeText,turnText} from './SeasonCopy'
import {Bar,MasteryTab,SeasonsTab,mint,soft,card,line} from './SeasonParts'

const DAY=86400000
const left={textAlign:'left'} as const
type Tab='track'|'mastery'|'seasons'

// The reward screen is a regalia stand: the hero wears one piece of each kind, the
// forty tiers sit below as a cabinet of five columns (one per kind), and the piece
// picked in the cabinet is tried on the hero before it is worn.
export function Season({save,set,go,world,sharedCrew,player='traveller',now:clock}:Hub&{world?:World,sharedCrew?:number,player?:string,now?:number}){
 const {w,h,calm}=useScreen(),short=h<700
 useUtcDay()
 const now=clock??Date.now()
 const locale=save.locale,c=seasonCopy[locale],tr=(text:string)=>translate(locale,text)
 const stash=save.keepsakes,pass=hasPass(save,now)
 const {start,end}=seasonDates(now)
 const xp=seasonXP(save,seasonSku(now)),goal=tiers[tiers.length-1].xp
 const tier=tiers.filter(t=>xp>=t.xp).length
 const worn=kit(save),on=(n:number)=>Object.values(worn).includes(n)
 const [tab,show]=useState<Tab>('track')
 const [id,view]=useState(()=>{
  const pin=stash?.pin
  if(pin!=null&&mayWear(save,pin))return pin
  const open=tiers.filter(t=>mayWear(save,t.id))
  return open.length?open[open.length-1].id:4
 })
 const name=(n:number)=>n<0?tr('Golden hex · '+new Date(-n*DAY).toISOString().slice(0,10)):tr(tiers[n-1].title)
 const piece=id<0?undefined:tiers[id-1]
 const open=mayWear(save,id),active=on(id),kind=kindOf(id),other=worn[kind]
 const togo=piece?Math.max(0,piece.xp-xp):0
 // A premium tier without this season's pass leads to the shop; every other closed tier only needs play.
 const shop=!!piece&&!piece.free&&!pass
 const state=active?c.worn
  :open?(piece?c.owned:c.kinds.crest+' · '+tr('Held the golden hex'))+(other!=null&&other!==id?' · '+c.swaps(name(other)):'')
  :!piece?'':shop?togo?c.passXP(togo):c.reached:piece.free?c.freeXP(togo):c.xpToGo(togo)
 const act=()=>{
  if(!open){go(shop?'Shop/season':'Play');return}
  if(!stash)return
  set({keepsakes:active?unwear(stash,id):wear(stash,id)});fx('dial-locks')
 }
 const wearing=Object.values(worn).map(name).join(', ')
 const score=xp<goal?xp+' / '+goal+' XP':xp+' XP'
 const waiting=pass?0:tiers.filter(t=>!t.free&&xp>=t.xp&&!mayWear(save,t.id)).length
 const stamps=[...(stash?.goldDays??[])].sort((a,b)=>b-a)
 const split=w>=550&&h<530
 const tight=split&&h<300
 const trackWidth=split?Math.max(300,Math.floor(w*.53)):w
 const inset=split?7:12,gap=split?4:w<360?5:7
 const cell=Math.floor((trackWidth-2*inset-gap*4)/5)
 const stand=split?Math.min((w-trackWidth)*.34,h*.335,155)
  :short?Math.min(w*.34,118):Math.min(w*.35,h*.17,190)
 const detail=useRef<React.ComponentRef<typeof ScrollView>>(null)
 const tile=(n:number)=>{
  const t=n<0?undefined:tiers[n-1]
  const can=mayWear(save,n),picked=n===id,wearing=on(n),reached=!!t&&xp>=t.xp
  const info=wearing?tr('Equipped'):can?tr('In your collection'):t?tr((t.free?'Free':'Pass')+' · '+t.xp+' XP'):''
  return <Tap key={n} verbatim label={name(n)+', '+info} feedback="inventory" quiet={picked} testID={'tier-'+n} selected={picked} onPress={()=>view(n)} style={{width:cell}}>
   <View style={{alignItems:'center',borderRadius:12,borderWidth:1,borderColor:picked?gold:wearing?mint:'#355374',
    backgroundColor:picked?'#27507A':can?'#17395F':'#0F2746',paddingTop:3,paddingBottom:4,gap:1}}>
    <Pic name={pinArt(n)} size={tight?Math.min(32,cell-14):cell-14} style={{opacity:can?1:picked?.9:reached?.72:.5}}/>
    {!!t&&!t.free&&<Pic name="icons/crown" size={Math.max(15,Math.round(cell*.27))} style={{position:'absolute',top:2,left:3}}/>}
    {wearing&&<Pic name="icons/hero" size={Math.max(17,Math.round(cell*.3))} style={{position:'absolute',top:1,right:2}}/>}
    {t?<View style={t.free?{backgroundColor:'#17B890',borderRadius:9,paddingHorizontal:7}:{paddingHorizontal:7}}>
      <T verbatim title size={15} color={t.free?ink:can?white:'#A9C4E0'}>{t.id}</T>
     </View>:<T verbatim size={15} color={white}>{dayText(-n*DAY,locale)}</T>}
   </View>
  </Tap>
 }
 const turn=<View style={{backgroundColor:card,borderRadius:12,borderWidth:1,borderColor:line,paddingHorizontal:10,paddingVertical:7}}>
  <T verbatim size={15} color={white} style={left}>{c.reset(turnText(end,locale))}</T>
 </View>
 const days=calm?'':c.daysLeft(seasonDaysLeft(now))
 const held=pass&&<View testID="season-pass-on" style={{...row,gap:5}}>
  <Pic name="icons/crown" size={20}/><T verbatim title color={gold} size={15}>{short?tr('Pass'):c.pass}</T>
 </View>
 const header=<View style={{...row,paddingHorizontal:split?6:10,paddingTop:split?2:h<730?3:12,paddingBottom:split?2:7,gap:6}}>
   <Back onPress={()=>go('Hero')}/>
   <View accessibilityRole="header" style={{flex:1,minWidth:0}}>
    <T title color={white} size={trackWidth<360?21:26} style={{textShadowColor:ink,textShadowRadius:6}}>Season rewards</T>
   </View>
   {trackWidth>=360&&<View style={{width:44}}/>}
 </View>
 const progress=<View style={{flexDirection:'row',alignItems:'center',gap:split?4:10,paddingHorizontal:split?9:14}}>
    <View testID="season-stand" accessible={!!wearing} accessibilityRole="image" accessibilityLabel={wearing||undefined} style={{width:stand,height:stand*1.13}}>
     <Pic name="icons/dais" size={stand*.6} style={{position:'absolute',height:stand*.6*.578,left:stand*.2,top:stand*.804}}/>
     <View style={{width:stand,height:stand}}>
      <Character custom={wornKeeper(save)?.art} portrait role={save.role} skin={save.skin} width={stand}/>
      <Kit items={active?worn:{...worn,[kind]:id}} size={stand*.32} rank={bestRank(save)} focus={active?undefined:kind} ghost/>
     </View>
    </View>
    <View style={{flex:1,minWidth:0,gap:tight?0:short?2:5,...(!short&&{backgroundColor:'#0A18358C',borderRadius:16,padding:9})}}>
     {short&&<View pointerEvents="none" style={{position:'absolute',left:-6,right:-6,top:-3,bottom:-3,
       backgroundColor:'#0A18359C',borderRadius:13}}/>}
     <T verbatim title color={gold} size={tight?16:short?18:21} style={left}>{c.tier(tier)}</T>
     <T verbatim color={white} size={15} style={left}>{score}</T>
     <Bar now={xp} max={goal} label={tr('Season rewards')}/>
     <T verbatim color={soft} size={15} style={left}>{rangeText(start,end,locale)}</T>
     <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',columnGap:9}}>
      {!!days&&<T verbatim color={soft} size={15} style={left}>{days}</T>}{held}
     </View>
    </View>
 </View>
 const tabs=<View style={{flexDirection:'row',borderRadius:15,marginHorizontal:inset,marginTop:split?0:short?5:9,marginBottom:split?4:6,backgroundColor:segmentPalette.track}}>
    {(['track','mastery','seasons'] as const).map(key=><Segment key={key} verbatim label={c.tabs[key]} active={tab===key}
      testID={'season-tab-'+key} onPress={()=>show(key)} size={16} style={{flexGrow:c.tabs[key].length,flexBasis:0,minHeight:46}}/>)}
   </View>
 const panels=<ScrollView key={tab} testID="season-tiers" contentContainerStyle={{paddingHorizontal:inset,paddingBottom:14,gap:tight?5:8}}>
    {tab==='mastery'?<MasteryTab save={save} sharedCrew={sharedCrew} world={world} player={player} now={now} go={go}/>
    :tab==='seasons'?<SeasonsTab save={save} now={now}/>:<>
     {!short&&turn}
     {waiting>0&&<Tap face="blue" verbatim label={c.waiting(waiting)+'. '+c.waitingNote} testID="season-pass-offer" onPress={()=>go('Shop/season')} style={{minHeight:54}}>
      <View style={{...row,width:'100%',paddingHorizontal:13,paddingTop:9,paddingBottom:12,gap:9}}>
       <Pic name="icons/crown" size={34}/>
       <View style={{flex:1,minWidth:0}}>
        <T verbatim title size={16} color={white} style={left}>{c.waiting(waiting)}</T>
        {!short&&<T verbatim size={15} color="#E2F2FF" style={left}>{c.waitingNote}</T>}
       </View>
       <Pic name="icons/back" size={19} style={{transform:[{rotate:'180deg'}]}}/>
      </View>
     </Tap>}
     {Array.from({length:8},(_,r)=><View key={r} style={{flexDirection:'row',gap}}>{tiers.slice(r*5,r*5+5).map(t=>tile(t.id))}</View>)}
     {stamps.length>0&&<>
      <T verbatim title size={17} color={gold} style={{...left,marginTop:3}}>{c.golden}</T>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap}}>{stamps.map(day=>tile(-day))}</View>
     </>}
     {short&&turn}
     <View style={{gap:5,marginTop:3}}>
      <View style={{...row,justifyContent:'flex-start',gap:8}}>
       <Pic name="icons/crown" size={20}/><T verbatim size={15} color={soft} style={{...left,flexShrink:1}}>{c.legendPass}</T>
      </View>
      <View style={{...row,justifyContent:'flex-start',gap:8}}>
       <View style={{backgroundColor:'#17B890',borderRadius:9,paddingHorizontal:7}}><T verbatim title size={15} color={ink}>4</T></View>
       <T verbatim size={15} color={soft} style={{...left,flexShrink:1}}>{c.legendFree}</T>
      </View>
      <T verbatim size={15} color={soft} style={left}>{c.legendKit}</T>
     </View>
    </>}
   </ScrollView>

 const prize=tab==='track'&&<View testID="season-prize" accessibilityLiveRegion="polite"
   style={{...(!tight&&row),gap:tight?0:9,paddingHorizontal:split?7:14,paddingTop:tight?2:7,backgroundColor:'#163452'}}>
   {!tight&&<Pic name={pinArt(id)} size={short?44:54}/>}
   <View style={{flex:tight?undefined:1,minWidth:0}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
     {tight&&<Pic name={pinArt(id)} size={27}/>}
     <T verbatim title color={white} size={tight?16:short?18:21} style={{...left,flexShrink:1}}>{name(id)}</T>
    </View>
    <T verbatim color={open?gold:piece?.free?mint:'#C6DDF4'} size={15} style={left}>{state}</T>
   </View>
 </View>
 const action=tab!=='seasons'&&<LinearGradient colors={['#163452','#0A1B33']} style={{paddingHorizontal:split?7:14,paddingTop:short?5:8,paddingBottom:tight?5:short?8:14}}>
   {tab==='track'?<CTA quiet={open} feedback={shop?'shop':'primary'} testID="pin-reward" onPress={act}
    size={split?shop?15:19:22} style={{minHeight:split?52:64}}
    label={!open?shop?'Preview in shop':'Play a round':active?'Remove pin':'Wear pin'}/>
   :<CTA testID="mastery-play" style={{minHeight:split?52:64}} size={split?19:22} label="Play a round" onPress={()=>go('Play')}/>}
 </LinearGradient>
 return <View style={{flex:1,backgroundColor:navy,flexDirection:split?'row':'column'}}>
   <SkyWorld world={save.world} flight={false}/><LinearGradient colors={['#0A203B55',navy,navy]} locations={[0,.44,1]} style={fill}/>
   {split?<>
    <View style={{width:trackWidth}}>{header}{tabs}{panels}</View>
    <View style={{flex:1,backgroundColor:'#0A1B3380'}}>
     {/* Keep the prize beside its grid. Wrapped names and pass details can scroll above the action. */}
     <ScrollView ref={detail} contentContainerStyle={{flexGrow:1}}
       onLayout={()=>detail.current?.scrollToEnd({animated:false})}
       onContentSizeChange={()=>detail.current?.scrollToEnd({animated:false})}>
      <View style={{flexGrow:1,justifyContent:'center',paddingVertical:tight?0:2}}>{progress}</View>
      {prize}
     </ScrollView>
     {action}
    </View>
   </>:<>
    {header}
    {short&&tabs}
    {(!short||tab==='track')&&progress}
    {!short&&tabs}
    {panels}
    {prize}
    {action}
   </>}
 </View>
}
