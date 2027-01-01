import {wornKeeper} from '../packages/game-core/expedition'
import React,{useMemo,useRef,useState} from 'react'
import {Animated,Platform,Pressable,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {GameId,Locale} from '../packages/game-core/common'
import type {Save} from '../packages/game-core/progress'
import {
 activeEventDistinction,
 addUtcDays,
 claimEventDistinction,
 equipEventDistinction,
 evaluateEventsCalendar,
 SEASON_CAP_XP,
 type CampaignEventState,
 type EventDistinction,
 type EventObjectiveProgress,
 type SeasonEventState,
 type SpotlightState,
 type WeeklyEventState
} from '../packages/game-core/events'
import {Character,Titlebar,cap,type Hub} from './Lodge'
import {ButtonSurface,T,Tap,Pic,center,spread,row,fill,white,ink,gold,useScreen,type ButtonTone} from './ui'
import {navy} from './Chrome'
import {SkyWorld,drift,realms} from './Realms'
import {gameProps} from './ArcadeDisplay'
import {titles} from './Arcade'
import {translate} from './words'
import {fx} from './sound'
import {useUtcDay} from './Monthly'
import {dateText,period} from './Insight'
import {track} from './analytics'
import {eventBoard} from './eventBoard'
import {isCycleWeek,weekLabels} from '../packages/game-core/eventCycle'

export type EventsProps=Hub&{play:(game:GameId)=>void,now?:number}
type TabKey='now'|'campaign'|'season'|'calendar'

const mint='#7BFFDC',soft='#C2DDF7',honey='#FFDF85',cardBg='#132C4B',cardHi='#1A3B62',line='#32557D'
const tabs:readonly TabKey[]=['now','campaign','season','calendar']

const recurring={
 en:{shelf:'Crests',through:'Weekly trials through',rule:'Finish any two goals for the stamp.'},
 bs:{shelf:'Grbovi',through:'Sedmični izazovi do',rule:'Ispuni bilo koja dva cilja za pečat.'},
 hr:{shelf:'Grbovi',through:'Tjedni izazovi do',rule:'Ostvari bilo koja dva cilja za pečat.'},
 sr:{shelf:'Грбови',through:'Недељни изазови до',rule:'Испуни било која два циља за печат.'}
}

const copyByLocale={
 en:{
  title:'Events',
  tabs:{now:'Now',campaign:'Campaign',season:'Season',calendar:'Calendar'},
  live:'Live',
  upcoming:'Upcoming',
  ended:'Wrapped',
  weekLabel:'Weekly trial',
  weekNote:'Pick any 2 goals for your weekly stamp · 5 rest days built in',
  stampEarned:'Weekly stamp earned',
  stampGoal:'Weekly stamp',
  campaignLabel:'2-week campaign',
  seasonLabel:'28-day season',
  postCapTitle:'Post-cap mastery',
  postCapLocked:'Free bonus goals open beyond Tier 40 (2,400 XP)',
  postCapOpen:'Past 2,400 XP! Finish all 3 goals for the Sovereign Crest',
  passLink:'40-tier track',
  playBtn:'Play',
  done:'Done',
  preview:'Preview on hero',
  stopPreview:'Stop preview',
  claimWear:'Claim & wear',
  wear:'Wear crest',
  remove:'Remove crest',
  wearing:'Wearing',
  inShelf:'Earned',
  ready:'Ready to claim',
  locked:'Earn in event',
  shelfTitle:'Earned realm crests',
  spotlights:'Cosmetic spotlights',
  cosmeticNote:'Optional cosmetic · never affects scores or progress',
  owned:'Owned',
  viewShop:'View in shop',
  viewChest:'Open chest',
  viewMonthly:'Plus wardrobe',
  viewPass:'Season track',
  freeChest:'Free reward',
  horizon:'Schedule published through',
  beyondTitle:'No further events published yet',
  beyondBody:'All upcoming dates stay empty until the next UTC release is verified. Free play and practice are always open.',
  calmNote:'Calm mode · countdowns hidden',
  featuredHeroes:'Featured heroes',
  fairNote:'Earned from your play history only · no paid boosts',
  progressHint:'Progress',
  viewCampaign:'Open campaign',
  noActive:'No active event on this UTC date',
  claimedMsg:'Crest added and equipped on your hero.',
  equippedMsg:'Crest equipped on your hero.',
  removedMsg:'Crest removed from your hero.',
  errorMsg:'Complete all goals first to earn this crest.',
  dayOf:(i:number,t:number)=>`Day ${i} of ${t}`,
  daysLeft:(n:number)=>n===1?'1 day left':`${n} days left`,
  startsIn:(n:number)=>n===1?'Starts in 1 day':`Starts in ${n} days`,
  gamesCount:(c:number,t:number)=>`${c}/${t} games`,
  xpCap:(xp:number,capXp:number)=>`${fmtNum(xp,'en')} / ${fmtNum(capXp,'en')} XP`,
  xpBonus:(xp:number)=>`+${fmtNum(xp,'en')} XP past cap`,
  endsAt:(d:string)=>`Resets ${d} 00:00 UTC`
 },
 bs:{
  title:'Događaji',
  tabs:{now:'Sada',campaign:'Kampanja',season:'Sezona',calendar:'Kalendar'},
  live:'Uživo',
  upcoming:'Uskoro',
  ended:'Završeno',
  weekLabel:'Sedmični izazov',
  weekNote:'Ispuni bilo koja 2 cilja za sedmični pečat · 5 dana odmora',
  stampEarned:'Sedmični pečat osvojen',
  stampGoal:'Sedmični pečat',
  campaignLabel:'Dvosedmična kampanja',
  seasonLabel:'28-dnevna sezona',
  postCapTitle:'Majstorstvo nakon limita',
  postCapLocked:'Besplatni bonus ciljevi iza 40. nivoa (2.400 XP)',
  postCapOpen:'Preko 2.400 XP! Završi sva 3 cilja za Vladarski pečat',
  passLink:'40 nivoa',
  playBtn:'Igraj',
  done:'Ispunjeno',
  preview:'Probaj na junaku',
  stopPreview:'Prekini pregled',
  claimWear:'Preuzmi i nosi',
  wear:'Nosi pečat',
  remove:'Skini pečat',
  wearing:'Na junaku',
  inShelf:'Osvojeno',
  ready:'Spremno',
  locked:'Osvoji u događaju',
  shelfTitle:'Osvojeni pečati svjetova',
  spotlights:'Istaknuti ukrasi',
  cosmeticNote:'Neobavezni ukras · ne utiče na rezultat ni napredak',
  owned:'U zbirci',
  viewShop:'U prodavnicu',
  viewChest:'Otvori škrinju',
  viewMonthly:'Plus zbirka',
  viewPass:'Sezonska staza',
  freeChest:'Besplatna nagrada',
  horizon:'Kalendar objavljen do',
  beyondTitle:'Novi događaji još nisu objavljeni',
  beyondBody:'Novi datumi ostaju prazni dok se ne potvrdi sljedeće UTC izdanje. Besplatna igra je uvijek otvorena.',
  calmNote:'Mirni režim · odbrojavanja skrivena',
  featuredHeroes:'Istaknuti junaci',
  fairNote:'Samo iz tvoje historije igre · bez plaćenih prednosti',
  progressHint:'Napredak',
  viewCampaign:'Otvori kampanju',
  noActive:'Nema aktivnog događaja na ovaj UTC datum',
  claimedMsg:'Pečat je dodan i stavljen na tvog junaka.',
  equippedMsg:'Pečat je stavljen na tvog junaka.',
  removedMsg:'Pečat je skinut sa tvog junaka.',
  errorMsg:'Završi sve ciljeve da osvojiš ovaj pečat.',
  dayOf:(i:number,t:number)=>`Dan ${i} od ${t}`,
  daysLeft:(n:number)=>`Još ${n} ${bsDay(n)}`,
  startsIn:(n:number)=>`Za ${n} ${bsDay(n)}`,
  gamesCount:(c:number,t:number)=>`${c}/${t} ${bsGame(t)}`,
  xpCap:(xp:number,capXp:number)=>`${fmtNum(xp,'bs')} / ${fmtNum(capXp,'bs')} XP`,
  xpBonus:(xp:number)=>`+${fmtNum(xp,'bs')} XP iznad limita`,
  endsAt:(d:string)=>`Reset ${d} 00:00 UTC`
 },
 hr:{
  title:'Događaji',
  tabs:{now:'Sada',campaign:'Kampanja',season:'Sezona',calendar:'Kalendar'},
  live:'U tijeku',
  upcoming:'Uskoro',
  ended:'Završeno',
  weekLabel:'Tjedni izazov',
  weekNote:'Ispuni bilo koja 2 cilja za tjedni pečat · 5 dana odmora',
  stampEarned:'Tjedni pečat osvojen',
  stampGoal:'Tjedni pečat',
  campaignLabel:'Dvotjedna kampanja',
  seasonLabel:'28-dnevna sezona',
  postCapTitle:'Majstorstvo nakon limita',
  postCapLocked:'Besplatni bonus ciljevi iza 40. razine (2.400 XP)',
  postCapOpen:'Preko 2.400 XP! Završi sva 3 cilja za Vladarski pečat',
  passLink:'40 razina',
  playBtn:'Igraj',
  done:'Ispunjeno',
  preview:'Probaj na junaku',
  stopPreview:'Prekini pregled',
  claimWear:'Preuzmi i nosi',
  wear:'Nosi pečat',
  remove:'Skini pečat',
  wearing:'Na junaku',
  inShelf:'Osvojeno',
  ready:'Spremno',
  locked:'Osvoji u događaju',
  shelfTitle:'Osvojeni pečati svjetova',
  spotlights:'Istaknuti ukrasi',
  cosmeticNote:'Neobvezan ukras · ne utječe na rezultat ni napredak',
  owned:'U zbirci',
  viewShop:'U trgovinu',
  viewChest:'Otvori škrinju',
  viewMonthly:'Plus zbirka',
  viewPass:'Sezonska staza',
  freeChest:'Besplatna nagrada',
  horizon:'Kalendar objavljen do',
  beyondTitle:'Novi događaji još nisu objavljeni',
  beyondBody:'Novi datumi ostaju prazni dok se ne potvrdi sljedeće UTC izdanje. Besplatna igra je uvijek otvorena.',
  calmNote:'Mirni režim · odbrojavanja skrivena',
  featuredHeroes:'Istaknuti junaci',
  fairNote:'Samo iz tvoje povijesti igre · bez plaćenih prednosti',
  progressHint:'Napredak',
  viewCampaign:'Otvori kampanju',
  noActive:'Nema aktivnog događaja na ovaj UTC datum',
  claimedMsg:'Pečat je dodan i stavljen na tvog junaka.',
  equippedMsg:'Pečat je stavljen na tvog junaka.',
  removedMsg:'Pečat je skinut s tvog junaka.',
  errorMsg:'Završi sve ciljeve kako bi osvojio ovaj pečat.',
  dayOf:(i:number,t:number)=>`Dan ${i} od ${t}`,
  daysLeft:(n:number)=>`Još ${n} ${bsDay(n)}`,
  startsIn:(n:number)=>`Za ${n} ${bsDay(n)}`,
  gamesCount:(c:number,t:number)=>`${c}/${t} ${bsGame(t)}`,
  xpCap:(xp:number,capXp:number)=>`${fmtNum(xp,'hr')} / ${fmtNum(capXp,'hr')} XP`,
  xpBonus:(xp:number)=>`+${fmtNum(xp,'hr')} XP iznad limita`,
  endsAt:(d:string)=>`Reset ${d} 00:00 UTC`
 },
 sr:{
  title:'Догађаји',
  tabs:{now:'Сада',campaign:'Кампања',season:'Сезона',calendar:'Календар'},
  live:'У току',
  upcoming:'Ускоро',
  ended:'Завршено',
  weekLabel:'Недељни изазов',
  weekNote:'Испуни било која 2 циља за недељни печат · 5 дана одмора',
  stampEarned:'Недељни печат освојен',
  stampGoal:'Недељни печат',
  campaignLabel:'Двонедељна кампања',
  seasonLabel:'28-дневна сезона',
  postCapTitle:'Мајсторство након лимита',
  postCapLocked:'Бесплатни бонус циљеви иза 40. нивоа (2.400 XP)',
  postCapOpen:'Преко 2.400 XP! Заврши сва 3 циља за Владарски печат',
  passLink:'40 нивоа',
  playBtn:'Играј',
  done:'Испуњено',
  preview:'Пробај на јунаку',
  stopPreview:'Затвори преглед',
  claimWear:'Преузми и носи',
  wear:'Носи печат',
  remove:'Скини печат',
  wearing:'На јунаку',
  inShelf:'Освојено',
  ready:'Спремно',
  locked:'Освоји у догађају',
  shelfTitle:'Освојени печати светова',
  spotlights:'Истакнути украси',
  cosmeticNote:'Необавезни украс · не утиче на резултат ни напредак',
  owned:'У збирци',
  viewShop:'У продавницу',
  viewChest:'Отвори ковчег',
  viewMonthly:'Plus збирка',
  viewPass:'Сезонска стаза',
  freeChest:'Бесплатна награда',
  horizon:'Календар објављен до',
  beyondTitle:'Нови догађаји још нису објављени',
  beyondBody:'Нови датуми остају празни док се не потврди следеће UTC издање. Бесплатна игра је увек отворена.',
  calmNote:'Мирни режим · одбројавања скривена',
  featuredHeroes:'Истакнути јунаци',
  fairNote:'Само из твоје историје игре · без плаћених предности',
  progressHint:'Напредак',
  viewCampaign:'Отвори кампању',
  noActive:'Нема активног догађаја на овај UTC датум',
  claimedMsg:'Печат је додат и стављен на твог јунака.',
  equippedMsg:'Печат је стављен на твог јунака.',
  removedMsg:'Печат је скинут са твог јунака.',
  errorMsg:'Заврши све циљеве да освојиш овај печат.',
  dayOf:(i:number,t:number)=>`Дан ${i} од ${t}`,
  daysLeft:(n:number)=>`Још ${n} ${srDay(n)}`,
  startsIn:(n:number)=>`За ${n} ${srDay(n)}`,
  gamesCount:(c:number,t:number)=>`${c}/${t} ${srGame(t)}`,
  xpCap:(xp:number,capXp:number)=>`${fmtNum(xp,'sr')} / ${fmtNum(capXp,'sr')} XP`,
  xpBonus:(xp:number)=>`+${fmtNum(xp,'sr')} XP изнад лимита`,
  endsAt:(d:string)=>`Ресет ${d} 00:00 UTC`
 }
} as const

function bsDay(n:number){const r=n%100;if(r>=11&&r<=14)return 'dana';return n%10===1?'dan':'dana'}
function srDay(n:number){const r=n%100;if(r>=11&&r<=14)return 'дана';return n%10===1?'дан':'дана'}
function bsGame(n:number){const r=n%100;if(r>=11&&r<=14)return 'igara';const d=n%10;return d===1?'igra':d>=2&&d<=4?'igre':'igara'}
function srGame(n:number){const r=n%100;if(r>=11&&r<=14)return 'игара';const d=n%10;return d===1?'игра':d>=2&&d<=4?'игре':'игара'}

function fmtNum(n:number,locale:Locale){
 const sep=locale==='en'?',':'.'
 return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,sep)
}

function inclusivePeriod(startDay:string,endDay:string,locale:Locale){
 return period({from:startDay,to:addUtcDays(endDay,-1)},locale)+' UTC'
}

/** Original hexagonal realm crest composed purely from Witlands Blender art. */
export function EventCrestPreview({distinction,size=64,subtle=false}:{
 distinction:EventDistinction,size?:number,subtle?:boolean
}){
 const hover=drift(2600,subtle?0:2.5)
 const sovereign=distinction.kind==='season_sovereign'
 return <Animated.View
  pointerEvents="none"
  accessibilityElementsHidden
  importantForAccessibility="no-hide-descendants"
  style={{...center,width:size,height:size,transform:[{translateY:hover}]}}>
  <View style={{position:'absolute',width:size*0.9,height:size*0.9,borderRadius:size,backgroundColor:distinction.accentHex+(sovereign?'30':'20')}}/>
  <Pic name="icons/seal" size={size}/>
  <Pic name={distinction.art} size={size*0.72} style={{position:'absolute',height:size*0.48}}/>
  {sovereign&&<Pic name="icons/crown" size={size*0.36} style={{position:'absolute',top:-size*0.06}}/>}
 </Animated.View>
}

/** Profile-ready earned distinction crest for Hero/Results/Events slots. */
export function EventCrest({save,size=48}:{save:Save,size?:number,now?:number}){
 const active=activeEventDistinction(save)
 return active?<EventCrestPreview distinction={active} size={size} subtle/>:null
}

function Pill({label,color=gold,bg='#09192F'}:{label:string,color?:string,bg?:string}){
 return <View style={{paddingHorizontal:9,paddingVertical:3,borderRadius:999,borderWidth:1,borderColor:color+'88',backgroundColor:bg}}>
  <T verbatim title size={15} color={color}>{label}</T>
 </View>
}

function ProgressBar({now,max,label,color=gold}:{now:number,max:number,label:string,color?:string}){
 const pct=Math.max(0,Math.min(100,max>0?(now/max)*100:0))
 return <View
  accessibilityRole="progressbar"
  accessibilityLabel={label}
  accessibilityValue={{min:0,now:Math.min(now,max),max}}
  style={{height:8,borderRadius:4,backgroundColor:'#26466A',overflow:'hidden',alignSelf:'stretch'}}>
  <View style={{width:`${pct}%`,height:8,borderRadius:4,backgroundColor:color}}/>
 </View>
}

const native=Platform.OS!=='web'

function ActionChip({label,onPress,testID,tone='gold',disabled=false}:{
 label:string,onPress:()=>void,testID?:string,tone?:Exclude<ButtonTone,'disabled'>,disabled?:boolean
}){
 const textColor=tone==='gold'&&!disabled?ink:white
 return <Tap
  face={tone}
  verbatim
  testID={testID}
  label={label}
  disabled={disabled}
  onPress={onPress}
  style={{minHeight:46,minWidth:78,paddingHorizontal:14,paddingVertical:4}}>
  <T verbatim title size={15} color={textColor} style={{flexShrink:1}}>{label}</T>
 </Tap>
}

function EventTab({label,active,compact,large,testID,onPress}:{
 label:string,active:boolean,compact:boolean,large:boolean,testID:string,onPress:()=>void
}){
 const {reduced,calm}=useScreen()
 const still=reduced||calm
 const shift=useRef(new Animated.Value(0)).current
 const press=()=>{if(!still)Animated.timing(shift,{toValue:4,duration:40,useNativeDriver:native}).start()}
 const release=()=>{if(!still)Animated.spring(shift,{toValue:0,speed:42,bounciness:6,useNativeDriver:native}).start();else shift.setValue(0)}
 return <Pressable
  testID={testID}
  accessibilityRole="tab"
  accessibilityState={{selected:active}}
  accessibilityLabel={label}
  {...({'aria-pressed':active} as object)}
  onPressIn={press}
  onPressOut={release}
  onPress={onPress}
  style={({pressed})=>({flex:1,minWidth:0,minHeight:46,borderRadius:12,...center,paddingHorizontal:8,opacity:pressed&&still?.74:1})}>
  <Animated.View pointerEvents="none" style={{...fill,transform:still?undefined:[
   {translateY:shift.interpolate({inputRange:[0,4],outputRange:[0,2]})},
   {scaleY:shift.interpolate({inputRange:[0,4],outputRange:[1,.91]})}]}}>
   <ButtonSurface tone={active?'gold':'slate'}/>
  </Animated.View>
  <Animated.View style={{alignSelf:'stretch',...center,paddingBottom:3,transform:still?undefined:[{translateY:shift}]}}>
   <T verbatim title size={compact&&large?15:16} color={active?ink:white} style={{flexShrink:1}}>{label}</T>
  </Animated.View>
 </Pressable>
}

function ObjectiveRow({item,locale,play,isPostCap=false}:{
 item:EventObjectiveProgress,locale:Locale,play:(game:GameId)=>void,isPostCap?:boolean
}){
 const c=copyByLocale[locale]
 const counter=isPostCap
  ?`${fmtNum(item.current,locale)}/${fmtNum(item.target,locale)} XP`
  :`${Math.min(item.current,item.target)}/${item.target}`
 const sub=isPostCap&&item.gamesTarget
  ?c.gamesCount(Math.min(item.gamesCurrent??0,item.gamesTarget),item.gamesTarget)
  :translate(locale,titles[item.def.playGame])
 return <View style={{backgroundColor:item.complete?'#133D48':cardHi,borderRadius:14,borderWidth:1,borderColor:item.complete?mint:line,padding:10,gap:8}}>
  <View style={{...row,gap:9,justifyContent:'space-between'}}>
   <Pic name={gameProps[item.def.playGame]} size={42}/>
   <View style={{flex:1,minWidth:0,gap:2}}>
    <T verbatim title size={16} color={item.complete?mint:white} style={{textAlign:'left',flexShrink:1}}>{item.def.title[locale]}</T>
    <T verbatim size={15} color={item.complete?mint:soft} style={{textAlign:'left',flexShrink:1}}>{sub} · {counter}</T>
   </View>
   {item.complete
    ?<View style={{paddingHorizontal:8,paddingVertical:4,borderRadius:10,backgroundColor:'#0F2C38',borderWidth:1,borderColor:mint}}>
      <T verbatim title size={15} color={mint}>✓</T>
     </View>
    :<ActionChip testID={'event-play-'+item.def.id} label={c.playBtn} onPress={()=>{fx('dial-locks');play(item.def.playGame)}}/>}
  </View>
  <ProgressBar now={item.current} max={item.target} label={item.def.title[locale]} color={item.complete?mint:gold}/>
 </View>
}

function SpotlightCard({item,locale,go}:{item:SpotlightState,locale:Locale,go:(where:string)=>void}){
 const c=copyByLocale[locale]
 const route=item.def.route
 const actionLabel=route==='shop'?c.viewShop:route==='monthly'?c.viewMonthly:route==='pass'?c.viewPass:c.viewChest
 const statusText=route==='treasure'?c.freeChest:item.owned?c.owned:c.cosmeticNote
 const press=()=>{
  fx('dial-locks')
  if(route==='shop'&&item.def.productId){
   track('offer_viewed',{product:item.def.productId})
   go('Shop/'+item.def.productId)
  }else if(route==='monthly')go('Monthly')
  else if(route==='pass')go('Pass')
  else go('Treasure')
 }
 return <View style={{backgroundColor:cardBg,borderRadius:16,borderWidth:1,borderColor:line,padding:11,gap:9}}>
  <View style={{...row,gap:10,justifyContent:'space-between'}}>
   <Pic name={item.def.art} size={58}/>
   <View style={{flex:1,minWidth:0,gap:2}}>
    <T verbatim title size={17} color={white} style={{textAlign:'left',flexShrink:1}}>{item.def.title[locale]}</T>
    <T verbatim size={15} color={soft} style={{textAlign:'left',flexShrink:1}}>{item.def.note[locale]}</T>
    <T verbatim size={15} color={item.owned||route==='treasure'?mint:honey} style={{textAlign:'left',flexShrink:1}}>{statusText}</T>
   </View>
  </View>
  <ActionChip testID={'event-spot-'+item.def.id} label={actionLabel} tone={route==='treasure'?'gold':'blue'} onPress={press}/>
 </View>
}

function DistinctionCard({
 distinction,state,locale,previewing,onPreview,onClaim,onEquip,onRemove
}:{
 distinction:EventDistinction
 state:'locked'|'claimable'|'unlocked'|'equipped'
 locale:Locale
 previewing:boolean
 onPreview:()=>void
 onClaim:()=>void
 onEquip:()=>void
 onRemove:()=>void
}){
 const c=copyByLocale[locale]
 const badgeText=state==='equipped'?c.wearing:state==='unlocked'?c.inShelf:state==='claimable'?c.ready:c.locked
 const badgeColor=state==='equipped'||state==='claimable'?mint:state==='unlocked'?gold:soft
 return <View style={{backgroundColor:'#0F2644',borderRadius:18,borderWidth:1.5,borderColor:state==='claimable'?mint:distinction.accentHex+'99',padding:12,gap:10}}>
  <View style={{...row,gap:12,justifyContent:'space-between'}}>
   <EventCrestPreview distinction={distinction} size={74} subtle={state==='locked'}/>
   <View style={{flex:1,minWidth:0,gap:3}}>
    <T verbatim title size={18} color={white} style={{textAlign:'left',flexShrink:1}}>{distinction.title[locale]}</T>
    <T verbatim size={15} color={soft} style={{textAlign:'left',flexShrink:1}}>{distinction.summary[locale]}</T>
    <View style={{alignSelf:'flex-start',marginTop:2}}><Pill label={badgeText} color={badgeColor}/></View>
   </View>
  </View>
  <View style={{...row,gap:8,flexWrap:'wrap'}}>
   {state!=='equipped'&&<View style={{flex:1,minWidth:124}}>
    <ActionChip
     testID={'event-preview-'+distinction.id}
     label={previewing?c.stopPreview:c.preview}
     tone={previewing?'blue':'slate'}
     onPress={onPreview}/>
   </View>}
   {state==='claimable'&&<View style={{flex:1,minWidth:124}}>
    <ActionChip testID={'event-claim-'+distinction.id} label={c.claimWear} tone="gold" onPress={onClaim}/>
   </View>}
   {state==='unlocked'&&<View style={{flex:1,minWidth:124}}>
    <ActionChip testID={'event-equip-'+distinction.id} label={c.wear} tone="gold" onPress={onEquip}/>
   </View>}
   {state==='equipped'&&<View style={{flex:1,minWidth:124}}>
    <ActionChip testID={'event-remove-'+distinction.id} label={c.remove} tone="slate" onPress={onRemove}/>
   </View>}
  </View>
 </View>
}

function NowTab({
 week,campaign,spotlight,locale,isCalm,play,go,openCampaign
}:{
 week:WeeklyEventState|null
 campaign:CampaignEventState|null
 spotlight:SpotlightState|null
 locale:Locale
 isCalm:boolean
 play:(game:GameId)=>void
 go:(where:string)=>void
 openCampaign:()=>void
}){
 const c=copyByLocale[locale]
 const cycle=week&&isCycleWeek(week.def)?weekLabels(week.def):null
 return <View style={{gap:12}}>
  {week?<View testID="events-week-card" style={{backgroundColor:cardBg,borderRadius:20,borderWidth:1.5,borderColor:week.stampEarned?mint:line,padding:13,gap:10}}>
   <View style={{...spread,gap:8,flexWrap:'wrap'}}>
    <View style={{flex:1,minWidth:160,gap:2}}>
     <View accessible={!!cycle} accessibilityLabel={cycle?.spoken[locale]} style={{...row,gap:6}}>
      {cycle&&week.def.games.map(game=><Pic key={game} name={gameProps[game]} size={25}/>)}
      <T verbatim title testID={cycle?'cycle-mark':undefined} size={15} color={gold} style={{textAlign:'left',flexShrink:1}}>{cycle?.mark[locale]??c.weekLabel}</T>
     </View>
     <T verbatim title size={22} color={white} style={{textAlign:'left'}}>{week.def.title[locale]}</T>
     <T verbatim size={15} color={soft} style={{textAlign:'left'}}>{inclusivePeriod(week.def.startDay,week.def.endDay,locale)}</T>
    </View>
    {!isCalm&&<Pill label={c.daysLeft(week.daysLeft)} color={honey}/>}
   </View>
   <View style={{...spread,gap:8}}>
    <T verbatim size={15} color={week.stampEarned?mint:soft} style={{textAlign:'left',flexShrink:1}}>
     {week.stampEarned?c.stampEarned:`${c.stampGoal} · ${week.completedObjectives}/${week.def.requiredObjectives}`}
    </T>
    <T verbatim title size={15} color={week.stampEarned?mint:gold}>{week.completedObjectives}/{week.objectives.length}</T>
   </View>
   <T verbatim size={15} color={soft} style={{textAlign:'left'}}>{cycle?recurring[locale].rule:c.weekNote}</T>
   <View style={{gap:8}}>
    {week.objectives.map(obj=><ObjectiveRow key={obj.def.id} item={obj} locale={locale} play={play}/>)}
   </View>
  </View>:<View style={{backgroundColor:cardBg,borderRadius:18,borderWidth:1,borderColor:line,padding:14}}>
   <T verbatim size={16} color={soft}>{c.noActive}</T>
  </View>}

  {campaign&&<View style={{backgroundColor:cardBg,borderRadius:20,borderWidth:1.5,borderColor:campaign.distinction.accentHex+'88',padding:13,gap:10}}>
   <View style={{...row,gap:10,justifyContent:'space-between'}}>
    <EventCrestPreview distinction={campaign.distinction} size={58} subtle/>
    <View style={{flex:1,minWidth:0,gap:2}}>
     <T verbatim title size={15} color={campaign.distinction.accentHex} style={{textAlign:'left'}}>{c.campaignLabel}</T>
     <T verbatim title size={19} color={white} style={{textAlign:'left',flexShrink:1}}>{campaign.def.title[locale]}</T>
     <T verbatim size={15} color={soft} style={{textAlign:'left'}}>{inclusivePeriod(campaign.def.startDay,campaign.def.endDay,locale)}{!isCalm?' · '+c.daysLeft(campaign.daysLeft):''}</T>
    </View>
   </View>
   <ProgressBar now={campaign.completedObjectives} max={campaign.objectives.length} label={campaign.def.title[locale]} color={campaign.allComplete?mint:campaign.distinction.accentHex}/>
   <ActionChip testID="events-open-campaign" label={`${c.viewCampaign} (${campaign.completedObjectives}/${campaign.objectives.length})`} tone="blue" onPress={openCampaign}/>
  </View>}

  {spotlight&&<View style={{gap:6}}>
   <T verbatim title size={17} color={gold} style={{textAlign:'left',paddingHorizontal:4}}>{c.spotlights}</T>
   <SpotlightCard item={spotlight} locale={locale} go={go}/>
  </View>}
 </View>
}

function CampaignTab({
 campaign,locale,isCalm,previewId,setPreview,onClaim,onEquip,onRemove,play,go
}:{
 campaign:CampaignEventState|null
 locale:Locale
 isCalm:boolean
 previewId:string|null
 setPreview:(id:string|null)=>void
 onClaim:(id:string)=>void
 onEquip:(id:string)=>void
 onRemove:()=>void
 play:(game:GameId)=>void
 go:(where:string)=>void
}){
 const c=copyByLocale[locale]
 if(!campaign)return <View style={{backgroundColor:cardBg,borderRadius:18,borderWidth:1,borderColor:line,padding:16,gap:8}}>
  <T verbatim title size={19} color={white}>{c.noActive}</T>
  <T verbatim size={15} color={soft}>{c.beyondBody}</T>
 </View>
 const d=campaign.distinction
 return <View testID="events-campaign-panel" style={{gap:12}}>
  <View style={{backgroundColor:cardBg,borderRadius:20,borderWidth:1.5,borderColor:d.accentHex+'99',padding:13,gap:10}}>
   <View style={{...spread,gap:8,flexWrap:'wrap'}}>
    <View style={{flex:1,minWidth:160,gap:2}}>
     <T verbatim title size={15} color={d.accentHex} style={{textAlign:'left'}}>{c.campaignLabel} · {c.dayOf(campaign.dayIndex,campaign.totalDays)}</T>
     <T verbatim title size={22} color={white} style={{textAlign:'left'}}>{campaign.def.title[locale]}</T>
     <T verbatim size={15} color={soft} style={{textAlign:'left'}}>{inclusivePeriod(campaign.def.startDay,campaign.def.endDay,locale)}</T>
    </View>
    {!isCalm&&<Pill label={c.daysLeft(campaign.daysLeft)} color={honey}/>}
   </View>
   <T verbatim size={15} color={white} style={{textAlign:'left'}}>{campaign.def.summary[locale]}</T>
   <View style={{...row,gap:10,backgroundColor:'#0E233E',borderRadius:14,padding:8,justifyContent:'flex-start'}}>
    <View style={{...row,gap:4}}>
     {campaign.def.featuredRoles.map(r=><Pic key={r} name={'wardrobe/'+r+'-0'} size={44}/>)}
    </View>
    <View style={{flex:1,minWidth:0}}>
     <T verbatim title size={15} color={gold} style={{textAlign:'left'}}>{c.featuredHeroes}</T>
     <T verbatim size={15} color={soft} style={{textAlign:'left',flexShrink:1}}>{campaign.def.featuredRoles.map(r=>translate(locale,cap(r))).join(' · ')}</T>
    </View>
   </View>
  </View>

  <DistinctionCard
   distinction={d}
   state={campaign.distinctionState}
   locale={locale}
   previewing={previewId===d.id}
   onPreview={()=>setPreview(previewId===d.id?null:d.id)}
   onClaim={()=>onClaim(d.id)}
   onEquip={()=>onEquip(d.id)}
   onRemove={onRemove}/>

  <View style={{gap:8}}>
   {campaign.objectives.map(obj=><ObjectiveRow key={obj.def.id} item={obj} locale={locale} play={play}/>)}
  </View>

  <View style={{gap:8}}>
   <T verbatim title size={17} color={gold} style={{textAlign:'left',paddingHorizontal:4}}>{c.spotlights}</T>
   {campaign.spotlights.map(sp=><SpotlightCard key={sp.def.id} item={sp} locale={locale} go={go}/>)}
  </View>
 </View>
}

function SeasonTab({
 season,shelf,locale,isCalm,previewId,setPreview,onClaim,onEquip,onRemove,play,go
}:{
 season:SeasonEventState|null
 shelf:Array<{def:EventDistinction,state:'locked'|'claimable'|'unlocked'|'equipped'}>
 locale:Locale
 isCalm:boolean
 previewId:string|null
 setPreview:(id:string|null)=>void
 onClaim:(id:string)=>void
 onEquip:(id:string)=>void
 onRemove:()=>void
 play:(game:GameId)=>void
 go:(where:string)=>void
}){
 const c=copyByLocale[locale]
 return <View testID="events-season-panel" style={{gap:12}}>
  {season?<><View style={{backgroundColor:cardBg,borderRadius:20,borderWidth:1.5,borderColor:gold+'99',padding:13,gap:10}}>
   <View style={{...spread,gap:8,flexWrap:'wrap'}}>
    <View style={{flex:1,minWidth:160,gap:2}}>
     <T verbatim title size={15} color={gold} style={{textAlign:'left'}}>{c.seasonLabel} · {c.dayOf(season.dayIndex,season.totalDays)}</T>
     <T verbatim title size={22} color={white} style={{textAlign:'left'}}>{season.def.title[locale]}</T>
     <T verbatim size={15} color={soft} style={{textAlign:'left'}}>{season.def.subtitle[locale]}</T>
    </View>
    {!isCalm&&<Pill label={c.daysLeft(season.daysLeft)} color={honey}/>}
   </View>
   <T verbatim size={15} color={soft} style={{textAlign:'left'}}>{inclusivePeriod(season.def.startDay,season.def.endDay,locale)} · {c.endsAt(dateText(season.def.endDay,locale))}</T>
   <View style={{gap:4}}>
    <View style={{...spread,gap:8}}>
     <T verbatim title size={15} color={season.postCapReached?mint:gold}>{season.postCapReached?c.xpBonus(season.postCapXp):c.xpCap(season.seasonXp,season.def.postCapCapXp)}</T>
     <T verbatim size={15} color={soft}>{c.gamesCount(season.distinctGames,8)}</T>
    </View>
    <ProgressBar now={season.seasonXp} max={season.def.postCapCapXp} label={c.seasonLabel} color={season.postCapReached?mint:gold}/>
   </View>
   <ActionChip testID="events-open-pass" label={c.passLink} tone="blue" onPress={()=>{fx('dial-locks');go('Pass')}}/>
  </View>

  <View style={{gap:8}}>
   {season.goals.map(g=><ObjectiveRow key={g.def.id} item={g} locale={locale} play={play}/>)}
  </View>

  <View testID="events-postcap-panel" style={{backgroundColor:'#102744',borderRadius:20,borderWidth:1.5,borderColor:season.postCapReached?mint:line,padding:13,gap:10}}>
   <View style={{gap:2}}>
    <T verbatim title size={19} color={season.postCapReached?mint:honey} style={{textAlign:'left'}}>{c.postCapTitle}</T>
    <T verbatim size={15} color={soft} style={{textAlign:'left'}}>{season.postCapReached?c.postCapOpen:c.postCapLocked}</T>
   </View>
   <DistinctionCard
    distinction={season.distinction}
    state={season.distinctionState}
    locale={locale}
    previewing={previewId===season.distinction.id}
    onPreview={()=>setPreview(previewId===season.distinction.id?null:season.distinction.id)}
    onClaim={()=>onClaim(season.distinction.id)}
    onEquip={()=>onEquip(season.distinction.id)}
    onRemove={onRemove}/>
   <View style={{gap:8}}>
    {season.postCapGoals.map(g=><ObjectiveRow key={g.def.id} item={g} locale={locale} play={play} isPostCap/>)}
   </View>
  </View>

  <View style={{gap:8}}>
   <T verbatim title size={17} color={gold} style={{textAlign:'left',paddingHorizontal:4}}>{c.spotlights}</T>
   {season.spotlights.map(sp=><SpotlightCard key={sp.def.id} item={sp} locale={locale} go={go}/>)}
  </View></>:null}

  <View style={{gap:8}}>
   <T verbatim title size={17} color={white} style={{textAlign:'left',paddingHorizontal:4}}>{c.shelfTitle}</T>
   {shelf.length===0&&<T verbatim size={15} color={soft} style={{textAlign:'left',paddingHorizontal:4}}>{c.locked}</T>}
   {shelf.map(item=><DistinctionCard
    key={item.def.id}
    distinction={item.def}
    state={item.state}
    locale={locale}
    previewing={previewId===item.def.id}
    onPreview={()=>setPreview(previewId===item.def.id?null:item.def.id)}
    onClaim={()=>onClaim(item.def.id)}
    onEquip={()=>onEquip(item.def.id)}
    onRemove={onRemove}/>)}
  </View>
 </View>
}

function TimelineRow({
 title,dates,statusLabel,statusColor,meta,art,crest
}:{
 title:string,dates:string,statusLabel:string,statusColor:string,meta?:string,art?:string,crest?:EventDistinction
}){
 return <View style={{backgroundColor:cardBg,borderRadius:15,borderWidth:1,borderColor:line,padding:11,...row,gap:10,justifyContent:'space-between'}}>
  {crest?<EventCrestPreview distinction={crest} size={50} subtle/>:art?<Pic name={art} size={46}/>:null}
  <View style={{flex:1,minWidth:0,gap:2}}>
   <T verbatim title size={16} color={white} style={{textAlign:'left',flexShrink:1}}>{title}</T>
   <T verbatim size={15} color={soft} style={{textAlign:'left',flexShrink:1}}>{dates}</T>
   {!!meta&&<T verbatim size={15} color={honey} style={{textAlign:'left',flexShrink:1}}>{meta}</T>}
  </View>
  <Pill label={statusLabel} color={statusColor}/>
 </View>
}

function CalendarTab({
 snap,locale,isCalm,extended
}:{
 snap:ReturnType<typeof evaluateEventsCalendar>,locale:Locale,isCalm:boolean,extended:boolean
}){
 const c=copyByLocale[locale]
 const more=snap.upcomingCampaigns.length||snap.upcomingWeeks.length||snap.upcomingSeasons.length
 const past=[
  ...snap.endedWeeks.slice(0,2),
  ...snap.endedCampaigns.slice(0,3)
 ].sort((a,b)=>b.def.endDay.localeCompare(a.def.endDay))
 return <View testID="events-calendar-panel" style={{gap:12}}>
  {snap.beyondSchedule&&<View testID="events-beyond-banner" style={{backgroundColor:'#3A2813',borderRadius:18,borderWidth:1.5,borderColor:gold,padding:13,gap:5}}>
   <T verbatim title size={18} color={gold} style={{textAlign:'left'}}>{c.beyondTitle}</T>
   <T verbatim size={15} color={white} style={{textAlign:'left'}}>{c.beyondBody}</T>
  </View>}

  {(snap.activeWeek||snap.activeCampaign||snap.activeSeason)&&<View style={{gap:7}}>
   <T verbatim title size={17} color={mint} style={{textAlign:'left',paddingHorizontal:4}}>{c.live}</T>
   {snap.activeWeek&&<TimelineRow
    title={`${c.weekLabel}: ${snap.activeWeek.def.title[locale]}`}
    dates={inclusivePeriod(snap.activeWeek.def.startDay,snap.activeWeek.def.endDay,locale)}
    statusLabel={c.live}
    statusColor={mint}
    meta={isCalm?undefined:c.daysLeft(snap.activeWeek.daysLeft)}
    art={gameProps[snap.activeWeek.def.games[0]]}/>}
   {snap.activeCampaign&&<TimelineRow
    title={snap.activeCampaign.def.title[locale]}
    dates={inclusivePeriod(snap.activeCampaign.def.startDay,snap.activeCampaign.def.endDay,locale)}
    statusLabel={c.live}
    statusColor={mint}
    meta={isCalm?undefined:c.daysLeft(snap.activeCampaign.daysLeft)}
    crest={snap.activeCampaign.distinction}/>}
   {snap.activeSeason&&<TimelineRow
    title={`${c.seasonLabel}: ${snap.activeSeason.def.title[locale]}`}
    dates={inclusivePeriod(snap.activeSeason.def.startDay,snap.activeSeason.def.endDay,locale)}
    statusLabel={c.live}
    statusColor={mint}
    meta={isCalm?undefined:c.daysLeft(snap.activeSeason.daysLeft)}
    crest={snap.activeSeason.distinction}/>}
  </View>}

  {more>0&&<View style={{gap:7}}>
   <T verbatim title size={17} color={honey} style={{textAlign:'left',paddingHorizontal:4}}>{c.upcoming}</T>
   {snap.upcomingCampaigns.slice(0,4).map(item=><TimelineRow
    key={item.def.id}
    title={item.def.title[locale]}
    dates={inclusivePeriod(item.def.startDay,item.def.endDay,locale)}
    statusLabel={c.upcoming}
    statusColor={honey}
    meta={isCalm?item.def.featuredGames.slice(0,2).map(g=>translate(locale,titles[g])).join(' · '):c.startsIn(item.daysLeft)}
    crest={item.distinction}/>)}
   {snap.upcomingWeeks.slice(0,3).map(item=><TimelineRow
    key={item.def.id}
    title={`${c.weekLabel}: ${item.def.title[locale]}`}
    dates={inclusivePeriod(item.def.startDay,item.def.endDay,locale)}
    statusLabel={c.upcoming}
    statusColor={honey}
    meta={isCalm?item.def.games.map(g=>translate(locale,titles[g])).join(' · '):c.startsIn(item.daysLeft)}
    art={gameProps[item.def.games[0]]}/>)}
   {snap.upcomingSeasons.slice(0,3).map(item=><TimelineRow
    key={item.def.id}
    title={`${c.seasonLabel}: ${item.def.title[locale]}`}
    dates={inclusivePeriod(item.def.startDay,item.def.endDay,locale)}
    statusLabel={c.upcoming}
    statusColor={honey}
    meta={isCalm?undefined:c.startsIn(item.daysLeft)}
    crest={item.distinction}/>)}
  </View>}

  {past.length>0&&<View style={{gap:7}}>
   <T verbatim title size={17} color={soft} style={{textAlign:'left',paddingHorizontal:4}}>{c.ended}</T>
   {past.map(item=>'stampEarned' in item?<TimelineRow
    key={item.def.id}
    title={`${c.weekLabel}: ${item.def.title[locale]}`}
    dates={inclusivePeriod(item.def.startDay,item.def.endDay,locale)}
    statusLabel={item.stampEarned?c.done:c.ended}
    statusColor={item.stampEarned?mint:soft}
    art={gameProps[item.def.games[0]]}/>:<TimelineRow
    key={item.def.id}
    title={item.def.title[locale]}
    dates={inclusivePeriod(item.def.startDay,item.def.endDay,locale)}
    statusLabel={item.distinctionState==='equipped'||item.distinctionState==='unlocked'?c.inShelf:c.ended}
    statusColor={item.distinctionState==='equipped'||item.distinctionState==='unlocked'?mint:soft}
    crest={item.distinction}/>)}
  </View>}

  <View style={{paddingVertical:4,gap:3}}>
   <T verbatim size={15} color={soft}>{extended?recurring[locale].through:c.horizon} {dateText(snap.publishedThroughUtc,locale)} UTC</T>
   <T verbatim size={15} color={soft}>{c.fairNote}</T>
  </View>
 </View>
}

export function Events({save,set,go,play,now}:EventsProps){
 const {w,h,large,calm,tap}=useScreen()
 const utcDayStart=useUtcDay()
 const effectiveNow=now??utcDayStart
 const isCalm=calm||save.settings.calm
 const compact=w<360||h<680
 const twoRows=w<460||large
 const c=copyByLocale[save.locale]

 const [selectedTab,setTab]=useState<TabKey>('now')
 const [previewId,setPreviewId]=useState<string|null>(null)
 const [notice,setNotice]=useState<string>('')
 const scroller=useRef<React.ComponentRef<typeof ScrollView>>(null)
 const switchTab=(next:TabKey)=>{tap();setTab(next);setNotice('');scroller.current?.scrollTo({y:0,animated:false})}

 const {snap,series,extended}=useMemo(()=>eventBoard(save,effectiveNow),[save,effectiveNow])
 const noCampaigns=extended&&!snap.activeCampaign&&!snap.upcomingCampaigns.length
 const tab=selectedTab==='campaign'&&noCampaigns?'now':selectedTab
 const backdropWorld=snap.activeCampaign?.def.realmIndex??snap.activeSeason?.def.realmIndex??series?.realmIndex??save.world
 const shownDistinction=previewId
  ?snap.distinctions.find(d=>d.def.id===previewId)?.def??snap.equippedDistinction
  :snap.equippedDistinction

 const heroSize=Math.min(w*0.24,h*(compact?0.125:0.145),112)
 const firstSpotlight=snap.activeSeason?.spotlights[0]??snap.activeCampaign?.spotlights[0]??null
 const shelf=snap.distinctions.filter(d=>d.def.id!==snap.activeSeason?.distinction.id&&(d.state!=='locked'||d.def.id===snap.activeCampaign?.distinction.id))

 function handleClaim(id:string){
  const patch=claimEventDistinction(save,id,effectiveNow,{equip:true})
  if(!patch){setNotice(c.errorMsg);fx('miss');return}
  set(patch as Partial<Save>)
  setPreviewId(null)
  setNotice(c.claimedMsg)
  fx('level-up')
 }
 function handleEquip(id:string){
  const patch=equipEventDistinction(save,id)
  if(!patch){setNotice(c.errorMsg);fx('miss');return}
  set(patch as Partial<Save>)
  setPreviewId(null)
  setNotice(c.equippedMsg)
  fx('dial-locks')
 }
 function handleRemove(){
  const patch=equipEventDistinction(save,undefined)
  if(!patch)return
  set(patch as Partial<Save>)
  setNotice(c.removedMsg)
  fx('dial-locks')
 }

 const tabRows=noCampaigns?[tabs.filter(k=>k!=='campaign')]:twoRows?[tabs.slice(0,2),tabs.slice(2)]:[tabs]
 const maxContentWidth=Math.min(w,680)

 return <View testID="events-screen" style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={realms[backdropWorld]?backdropWorld:save.world} flight={!compact&&w>=360}/>
  <LinearGradient colors={['#091B3668','#0D203BC8',navy,navy]} locations={[0,0.22,0.48,1]} style={fill}/>
  <Titlebar label={c.title} back={()=>go('Play')}/>

  <View style={{width:'100%',maxWidth:maxContentWidth,alignSelf:'center',paddingHorizontal:compact?10:14,paddingBottom:6,gap:6}}>
   <View style={{gap:5}} accessibilityRole="tablist">
    {tabRows.map((items,rowIdx)=><View key={rowIdx} style={{flexDirection:'row',gap:6}}>
     {items.map(key=><EventTab
      key={key}
      testID={'events-tab-'+key}
      label={!snap.activeSeason&&noCampaigns&&key==='season'?recurring[save.locale].shelf:c.tabs[key]}
      active={tab===key}
      compact={compact}
      large={large}
      onPress={()=>switchTab(key)}/>)}
    </View>)}
   </View>

   {!!notice&&<View accessibilityLiveRegion="polite" testID="events-notice" style={{backgroundColor:'#143C4A',borderRadius:12,borderWidth:1,borderColor:mint,paddingHorizontal:10,paddingVertical:6}}>
    <T verbatim size={15} color={mint}>{notice}</T>
   </View>}
  </View>

  <ScrollView
   ref={scroller}
   testID="events-scroll"
   contentContainerStyle={{width:'100%',maxWidth:maxContentWidth,alignSelf:'center',paddingHorizontal:compact?10:14,paddingTop:4,paddingBottom:20,gap:12}}>
   <View style={{...row,backgroundColor:'#0D223ED8',borderRadius:18,borderWidth:1,borderColor:line,padding:compact?8:10,gap:10,justifyContent:'space-between'}}>
    <View style={{width:heroSize,height:heroSize,...center}}>
     <Character custom={wornKeeper(save)?.art} role={save.role} skin={save.skin} width={heroSize} portrait/>
     {shownDistinction&&<View style={{position:'absolute',right:-2,bottom:-2}}><EventCrestPreview distinction={shownDistinction} size={Math.round(heroSize*0.44)} subtle/></View>}
    </View>
    <View style={{flex:1,minWidth:0,gap:4}}>
     <T verbatim title size={compact?16:18} color={white} style={{textAlign:'left',flexShrink:1}}>
      {snap.activeSeason?.def.title[save.locale]??series?.title[save.locale]??snap.activeWeek?.def.title[save.locale]??c.tabs.calendar}
     </T>
     <T verbatim size={15} color={shownDistinction?gold:soft} style={{textAlign:'left',flexShrink:1}}>
      {shownDistinction?shownDistinction.title[save.locale]:c.fairNote}
     </T>
     {snap.activeSeason&&<View style={{gap:3}}>
      <T verbatim size={15} color={snap.activeSeason.postCapReached?mint:honey} style={{textAlign:'left'}}>
       {snap.activeSeason.postCapReached?c.xpBonus(snap.activeSeason.postCapXp):c.xpCap(snap.activeSeason.seasonXp,SEASON_CAP_XP)}
      </T>
      <ProgressBar now={snap.activeSeason.seasonXp} max={SEASON_CAP_XP} label={c.seasonLabel} color={snap.activeSeason.postCapReached?mint:gold}/>
     </View>}
     {isCalm&&<T verbatim size={15} color={soft} style={{textAlign:'left'}}>{c.calmNote}</T>}
    </View>
   </View>
   {tab==='now'&&<NowTab
    week={snap.activeWeek}
    campaign={snap.activeCampaign}
    spotlight={firstSpotlight}
    locale={save.locale}
    isCalm={isCalm}
    play={play}
    go={go}
    openCampaign={()=>switchTab('campaign')}/>}
   {tab==='campaign'&&<CampaignTab
    campaign={snap.activeCampaign}
    locale={save.locale}
    isCalm={isCalm}
    previewId={previewId}
    setPreview={setPreviewId}
    onClaim={handleClaim}
    onEquip={handleEquip}
    onRemove={handleRemove}
    play={play}
    go={go}/>}
   {tab==='season'&&<SeasonTab
    season={snap.activeSeason}
    shelf={shelf}
    locale={save.locale}
    isCalm={isCalm}
    previewId={previewId}
    setPreview={setPreviewId}
    onClaim={handleClaim}
    onEquip={handleEquip}
    onRemove={handleRemove}
    play={play}
    go={go}/>}
   {tab==='calendar'&&<CalendarTab extended={extended} snap={snap} locale={save.locale} isCalm={isCalm}/>}
   <Tap face="blue" verbatim testID="events-exit" label={translate(save.locale,'Back')} onPress={()=>go('Play')} style={{minHeight:50,paddingHorizontal:16}}>
    <T verbatim title size={18} color={white}>{translate(save.locale,'Back')}</T>
   </Tap>
  </ScrollView>
 </View>
}
