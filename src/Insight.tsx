import {wornKeeper} from '../packages/game-core/expedition'
import React from 'react'
import {scoreInvitation} from './challengeCopy.ts'
import {View} from 'react-native'
import type {Entry,Save} from '../packages/game-core/progress'
import {monthNames} from '../packages/game-core/monthly'
import type {GameId,Locale} from '../packages/game-core/common'
import {archiveRound,replayReview,weekGoals,type historyStats,type Replay} from '../packages/game-core/plus'
import {Character,cap} from './Lodge'
import {translate} from './words'
import {T,Pic,Tap,IconFace,center,spread,row,white,gold,useScreen} from './ui'

const words={
 en:{
  week:'Weekly goals',rounds:'Finish rounds',games:'Different games',saved:'Saved rounds only',done:'Done',
  average:'Average',prior:'Previous 3',same:'Same mode',target:'Next target',sample:'Prior rounds in this mode',seconds:'s',
  replay:'Daily replay',play:'Replay Daily',practice:'Unranked · No rewards',original:'Original',missing:'No original score saved',
  played:'Replay',again:'Play again',kept:'Claimed outfits',view:'Tap a score for details'
 },
 bs:{
  week:'Sedmični ciljevi',rounds:'Završi runde',games:'Različite igre',saved:'Samo sačuvane runde',done:'Ispunjeno',
  average:'Prosjek',prior:'Prethodne 3',same:'Isti način igre',target:'Naredni cilj',sample:'Ranije runde u ovom načinu igre',seconds:'s',
  replay:'Ponovljena dnevna runda',play:'Ponovi dnevnu rundu',practice:'Bez rangiranja i nagrada',original:'Prvi put',missing:'Nema sačuvanog prvog rezultata',
  played:'Ponovo',again:'Igraj ponovo',kept:'Preuzeta odjeća',view:'Dodirni rezultat za detalje'
 },
 hr:{
  week:'Tjedni ciljevi',rounds:'Završi runde',games:'Različite igre',saved:'Samo spremljene runde',done:'Ispunjeno',
  average:'Prosjek',prior:'Prethodne 3',same:'Isti način igre',target:'Sljedeći cilj',sample:'Prethodne runde u ovom načinu igre',seconds:'s',
  replay:'Ponovljena dnevna runda',play:'Ponovi dnevnu rundu',practice:'Bez poretka i nagrada',original:'Prvi put',missing:'Nema spremljenog prvog rezultata',
  played:'Ponovno',again:'Igraj ponovno',kept:'Preuzeta odjeća',view:'Dodirni rezultat za detalje'
 },
 sr:{
  week:'Недељни циљеви',rounds:'Заврши рунде',games:'Различите игре',saved:'Само сачуване рунде',done:'Испуњено',
  average:'Просек',prior:'Претходне 3',same:'Исти режим игре',target:'Следећи циљ',sample:'Раније рунде у овом режиму',seconds:'с',
  replay:'Поновљена дневна рунда',play:'Понови дневну рунду',practice:'Без рангирања и награда',original:'Први пут',missing:'Нема сачуваног првог резултата',
  played:'Поново',again:'Играј поново',kept:'Преузета одећа',view:'Додирни резултат за детаље'
 }
}
const mint='#7BFFDC',soft='#C2DDF7',honey='#FFDF85'
type Data=NonNullable<ReturnType<typeof historyStats>>
type Launch=(game:GameId,day:string)=>void
export const detailWords=(locale:Locale)=>words[locale]
export function dateText(day:string,locale:Locale){
 const [y,m,d]=day.split('-')
 return locale==='en'?Number(d)+' '+monthNames.en[Number(m)-1].slice(0,3)+' '+y:[Number(d),Number(m),y].join('. ')+'.'
}
export function period(range:{from:string,to:string},locale:Locale){
 const {from,to}=range
 if(from===to)return dateText(to,locale)
 if(from.slice(0,7)===to.slice(0,7))return Number(from.slice(-2))+(locale==='en'?'–':'.–')+dateText(to,locale)
 return dateText(from,locale)+' – '+dateText(to,locale)
}
const duration=(ms:number,locale:Locale)=>{
 const seconds=(ms/1000).toFixed(1)
 return (locale==='en'?seconds:seconds.replace('.',','))+' '+words[locale].seconds
}
const deltaText=(n:number)=>(n>0?'+':'')+n
const deltaColor=(n:number)=>n>0?mint:n<0?'#FFC29A':white

export function WeeklyProfile({save,emblem,edit,label}:{save:Save,emblem:React.ReactNode,edit:()=>void,label:string}){
 const {w,h,large}=useScreen(),data=weekGoals(save)
 if(!data)return null
 const c=words[save.locale],size=Math.min(134,Math.round(w*(large?.24:.29)),h*.18)
 const goal=(text:string,value:number,total:number)=>{
  const complete=value>=total
  const count=Math.min(value,total)+'/'+total
  return <View accessible accessibilityLabel={text+', '+count+(complete?', '+c.done:'')} style={{gap:4}}>
   <View style={{...spread,gap:4}}>
    <T verbatim size={15} color={white} style={{textAlign:'left',flexShrink:1}}>{text}</T>
    <T verbatim title size={16} color={complete?mint:honey}>{count}</T>
   </View>
   <View style={{...row,gap:4}}>
    {Array.from({length:total},(_,i)=><View key={i} style={{flex:1,height:6,borderRadius:4,backgroundColor:i>=value?'#36577A':complete?mint:gold}}/>)}
   </View>
  </View>
 }
 return <View testID="plus-week" style={{backgroundColor:'#123258',borderRadius:20,padding:11,gap:5,overflow:'hidden'}}>
  <View style={{...spread,gap:4}}>
   <T verbatim title size={20} color={white} style={{flexShrink:1,textAlign:'left'}}>{c.week}</T>
   {data.rounds>=data.roundsGoal&&data.games>=data.gamesGoal&&<View style={{...row,gap:4}}>
    <Pic name="icons/medal" size={24}/><T title verbatim color={mint} size={15}>{c.done}</T>
   </View>}
  </View>
  <T size={15} verbatim color={soft} style={{textAlign:'left'}}>{period({from:data.start,to:data.end},save.locale)} UTC</T>
  <View style={{...row,gap:10}}>
   <Tap label={label} onPress={edit} testID="plus-profile">
    <View style={{...center,width:size,height:size}}>
     <IconFace size={size}><Character custom={wornKeeper(save)?.art} role={save.role} skin={save.skin} width={size*.78} portrait cheer/></IconFace>
     <View style={{position:'absolute',bottom:-2,right:-4}}>{emblem}</View>
    </View>
   </Tap>
   <View style={{flex:1,gap:9}}>
    {goal(c.rounds,data.rounds,data.roundsGoal)}
    {goal(c.games,data.games,data.gamesGoal)}
   </View>
  </View>
  <T size={15} color={soft} verbatim>{c.saved}</T>
 </View>
}

function PlayAgain({save,entry,launch,again=false}:{save:Save,entry:Pick<Replay,'game'|'day'>,launch:Launch,again?:boolean}){
 const c=words[save.locale],title=again?c.again:c.play
 const start=()=>{if(archiveRound(save,entry.game,entry.day))launch(entry.game,entry.day)}
 return <Tap face="blue" label={title+' · '+c.practice} testID={again?'plus-retry':'plus-replay'} onPress={start}>
  <View style={{...center,width:'100%',gap:2,paddingHorizontal:14,paddingTop:10,paddingBottom:15,minHeight:54}}>
   <View style={{...row,gap:6}}><Pic name="icons/play" size={22}/><T verbatim title size={17} color={white} style={{flexShrink:1}}>{title}</T></View>
   <T size={15} color={white} verbatim>{c.practice}</T>
  </View>
 </Tap>
}

// Only completed Daily boards have a reproducible unranked replay route.
// For the other modes, the score, mode and elapsed time are the entire record.
export function PracticeLink({save,entry,launch}:{save:Save,entry:Pick<Replay,'game'|'day'|'score'>,launch:Launch}){
 const {locale}=save
 const c=words[locale],label=entry.score===100?scoreInvitation(locale,entry.score):translate(locale,'Beat '+entry.score),day=dateText(entry.day,locale)
 return <Tap face="blue" testID="plus-practice" label={[label,day,c.play,c.practice].join(', ')}
  onPress={()=>{if(archiveRound(save,entry.game,entry.day))launch(entry.game,entry.day)}}>
  <View style={{...spread,width:'100%',paddingHorizontal:15,paddingTop:13,paddingBottom:23,gap:10}}>
   <View style={{flex:1,gap:3}}>
    <T verbatim title size={19} color={white} style={{textAlign:'left'}}>{label} · {day}</T>
    <T verbatim size={15} color={white} style={{textAlign:'left'}}>{c.play} · {c.practice}</T>
   </View>
   <Pic name="icons/play" size={32}/>
  </View>
 </Tap>
}

export function RoundDetail({save,item,analysis,launch}:{save:Save,item:Entry,analysis:Data['analysis'][number],launch:Launch}){
 const {locale}=save,c=words[locale],comp=analysis.comparison
 const mode=translate(locale,cap(item.mode))
 const canReplay=item.mode==='daily'&&Number.isSafeInteger(item.seed)&&archiveRound(save,item.game,item.day)?.seed===item.seed
 return <View accessibilityLiveRegion="polite" testID="plus-analysis" style={{paddingHorizontal:11,gap:7}}>
  <T verbatim color={honey} title size={19}>{dateText(item.day,locale)} · {item.score}/100</T>
  <T verbatim color={white} size={16}>{mode} · {duration(item.ms,locale)}</T>
  {comp?<View style={{borderTopWidth:1,borderColor:'#345476',paddingTop:9,gap:5}}>
   <T verbatim color={soft} size={15}>{c.prior} · {c.same}</T>
   <T verbatim size={15} color={soft}>{period(comp,locale)}</T>
   <View style={{...row,gap:7,flexWrap:'wrap'}}>
    <T verbatim title color={white} size={18}>{c.average} {comp.mean}</T>
    <T verbatim title color={deltaColor(comp.difference)} size={19}>{deltaText(comp.difference)}</T>
   </View>
   <T verbatim color={honey} size={16}>{c.target} · {comp.target}/100</T>
  </View>:<T verbatim size={15} color={soft}>{c.sample} · {analysis.samples}/3</T>}
  {canReplay&&<PlayAgain save={save} entry={item} launch={launch}/>}
 </View>
}

export function ReplayComparison({save,run,title,launch}:{save:Save,run:Replay,title:string,launch:Launch}){
 const {w,large}=useScreen()
 const data=replayReview(save,run)
 if(!data)return null
 const {locale}=save,c=words[locale],original=data.comparison
 const score=(label:string,value:number,ms?:number)=><View style={{alignItems:'center',flex:1}}>
  <T verbatim size={15} color={soft}>{label}</T>
  <T verbatim title size={w<350&&large?21:27} color={label===c.played?gold:white}>{value}/100</T>
  {ms!==undefined&&<T verbatim size={15} color={soft}>{duration(ms,locale)}</T>}
 </View>
 return <View testID="plus-last" style={{backgroundColor:'#123258',borderRadius:18,padding:12,gap:9}}>
  <T verbatim title size={21} color={white}>{c.replay}</T>
  <T verbatim size={16} color={soft}>{translate(locale,title)} · {dateText(run.day,locale)}</T>
  <View style={{...row,gap:6,alignItems:'flex-start'}}>
   {original&&score(c.original,original.score,original.ms)}
   {original&&<T verbatim title size={20} color={deltaColor(original.difference)} style={{alignSelf:'center'}}>{deltaText(original.difference)}</T>}
   {score(c.played,run.score,run.ms)}
  </View>
  {!original&&<T verbatim size={15} color={soft}>{c.missing}</T>}
  <PlayAgain save={save} entry={run} launch={launch} again/>
 </View>
}
