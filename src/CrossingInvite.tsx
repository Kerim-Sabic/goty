// Private crossing invites, on the local test host only (/_crossings: in memory, unranked).
// CrossingInvite is the row under a locked survey, and its sheet: a link made on demand, the wait,
// two estimates of one canal compared in metres, and a rematch on a fresh canal.
// CrossingArrival is the page a friend's link opens.
// Nothing here writes a save, grants or ranks. Nothing a host or another player wrote is shown:
// only numbers, read again by readCrossingReply, and the words of this file.
import React,{useEffect,useRef,useState} from 'react'
import {Modal,Platform,Pressable,ScrollView,Text,View} from 'react-native'
import type {Locale} from '../packages/game-core/common'
import {CROSSING_REVISION,closer,crossing,readCrossingReply,
 type CrossingAsk,type CrossingFault,type CrossingReply,type CrossingView,type Estimate} from '../packages/game-core/crossing'
import type {CrossingRecord} from '../packages/game-core/expedition'
import {Back,navy} from './Chrome'
import {StageSky} from './Expedition'
import {decimal,wordsFor} from './bridgeCopy'
import {hostedTest} from './service'
import {CTA,Pic,T,Tap,center,fill,gold,row,spread,useScreen,white} from './ui'

export type CrossingCall=(ask:CrossingAsk)=>Promise<CrossingReply>
/** A canal to measure for an invite: its link, the seed the survey draws it from, the round and the invite's language. */
export type CrossingChallenge={token:string,seed:number,round:number,locale:Locale}

const web=Platform.OS==='web'
/** The in-memory host that tools/host.mjs serves on this computer. There is no other host. */
export const localCrossings=hostedTest&&typeof location!=='undefined'&&location.hostname==='127.0.0.1'
/** One request to the local host. Never throws: what cannot be asked or read is 'offline'. */
export const crossingCall:CrossingCall=async ask=>{
 if(!localCrossings)return {ok:false,error:'offline'}
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000)
 try{
  const res=await fetch('/_crossings',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(ask),signal:controller.signal})
  if(res.status===401)return {ok:false,error:'login'}
  return res.ok?readCrossingReply(await res.json()):{ok:false,error:'offline'}
 }catch{return {ok:false,error:'offline'}}
 finally{clearTimeout(timer)}
}
/** The link a friend opens. */
export const crossingLink=(token:string)=>(web&&typeof location!=='undefined'?location.origin+'/':'')+'?crossing='+token

type Line=[string,string,string,string]
const order:Locale[]=['en','bs','hr','sr']
const copy={
 sheet:['Private invite','Privatni poziv','Privatni poziv','Приватни позив'],
 creating:['Making your private link…','Pravim privatni link…','Izrađujem privatnu poveznicu…','Правим приватни линк…'],
 comparing:['Comparing with your friend…','Poredim s prijateljem…','Uspoređujem s prijateljem…','Поредим с пријатељем…'],
 opening:['Opening the invite…','Otvaram poziv…','Otvaram poziv…','Отварам позив…'],
 link:['Link for one friend','Link za jednog prijatelja','Poveznica za jednog prijatelja','Линк за једног пријатеља'],
 share:['Share','Podijeli','Podijeli','Подели'],
 copy:['Copy link','Kopiraj link','Kopiraj poveznicu','Копирај линк'],
 copied:['Link copied','Link je kopiran','Poveznica je kopirana','Линк је копиран'],
 select:['Select the link above to copy it.','Označi link iznad i kopiraj ga.','Označi poveznicu iznad i kopiraj je.','Означи линк изнад и копирај га.'],
 terms:['For one friend, for 7 days. No names are shared.','Za jednog prijatelja, na 7 dana. Imena se ne dijele.','Za jednog prijatelja, na 7 dana. Imena se ne dijele.','За једног пријатеља, на 7 дана. Имена се не деле.'],
 hidden:['Your estimate stays hidden until theirs is locked.','Tvoja procjena ostaje skrivena dok prijatelj ne potvrdi svoju.','Tvoja procjena ostaje skrivena dok prijatelj ne potvrdi svoju.','Твоја процена остаје скривена док пријатељ не потврди своју.'],
 waitOpen:['Waiting for your friend to open the link.','Čekam da prijatelj otvori link.','Čekam da prijatelj otvori poveznicu.','Чекам да пријатељ отвори линк.'],
 measuring:['Your friend is measuring the canal.','Prijatelj upravo mjeri kanal.','Prijatelj upravo mjeri kanal.','Пријатељ управо мери канал.'],
 waitEstimate:['Waiting for your friend\'s estimate.','Čeka se prijateljeva procjena.','Čeka se prijateljeva procjena.','Чека се пријатељева процена.'],
 ready:['Invite ready','Poziv je spreman','Poziv je spreman','Позив је спреман'],
 waitShort:['Waiting for your friend','Čeka se prijatelj','Čeka se prijatelj','Чека се пријатељ'],
 measuringShort:['Your friend is measuring','Prijatelj mjeri','Prijatelj mjeri','Пријатељ мери'],
 lockedLine:['Your estimate is locked','Tvoja procjena je potvrđena','Tvoja procjena je potvrđena','Твоја процена је потврђена'],
 title:['Same canal, two estimates','Isti kanal, dvije procjene','Isti kanal, dvije procjene','Исти канал, две процене'],
 closerYou:['You were closer','Ti si bliže','Ti si bliže','Ти си ближе'],
 closerFriend:['Your friend was closer','Prijatelj je bliže','Prijatelj je bliže','Пријатељ је ближе'],
 by:['by #\u00a0m','za #\u00a0m','za #\u00a0m','за #\u00a0m'],
 tieShort:['Tie','Neriješeno','Neriješeno','Нерешено'],
 tie:['Tie · equally far off','Neriješeno · jednako daleko','Neriješeno · jednako daleko','Нерешено · једнако далеко'],
 tieExact:['Tie · both exact','Neriješeno · oboje tačno','Neriješeno · oboje točno','Нерешено · обоје тачно'],
 longer:['Your estimate is #\u00a0m longer than your friend\'s.','Tvoja procjena je #\u00a0m duža od prijateljeve.','Tvoja procjena je #\u00a0m dulja od prijateljeve.','Твоја процена је #\u00a0m дужа од пријатељеве.'],
 shorter:['Your estimate is #\u00a0m shorter than your friend\'s.','Tvoja procjena je #\u00a0m kraća od prijateljeve.','Tvoja procjena je #\u00a0m kraća od prijateljeve.','Твоја процена је #\u00a0m краћа од пријатељеве.'],
 same:['You both estimated #\u00a0m.','Oboje ste procijenili #\u00a0m.','Oboje ste procijenili #\u00a0m.','Обоје сте проценили #\u00a0m.'],
 firstCounts:['Your first estimate counts: #\u00a0m.','Važi tvoja prva procjena: #\u00a0m.','Vrijedi tvoja prva procjena: #\u00a0m.','Важи твоја прва процена: #\u00a0m.'],
 rematch:['Rematch · new canal','Revanš · novi kanal','Uzvrat · novi kanal','Реванш · нови канал'],
 rematchHint:['A new gap and a new rail for both of you. Nobody sees the other estimate first.','Novi razmak i nova šipka za oboje. Niko ne vidi tuđu procjenu prije svoje.','Novi razmak i nova šipka za oboje. Nitko ne vidi tuđu procjenu prije svoje.','Нови размак и нова шипка за обоје. Нико не види туђу процену пре своје.'],
 rematchReady:['A rematch is waiting','Revanš te čeka','Uzvrat te čeka','Реванш те чека'],
 playRematch:['Play the rematch','Igraj revanš','Igraj uzvrat','Играј реванш'],
 seeRematch:['See the rematch','Pogledaj revanš','Pogledaj uzvrat','Погледај реванш'],
 rematchPlayed:['The rematch has been played.','Revanš je već odigran.','Uzvrat je već odigran.','Реванш је већ одигран.'],
 arriveTitle:['A canal from a friend','Kanal od prijatelja','Kanal od prijatelja','Канал од пријатеља'],
 arriveBody:['Measure the same gap. Their estimate appears once yours is locked.','Izmjeri isti razmak. Prijateljeva procjena se vidi tek kad potvrdiš svoju.','Izmjeri isti razmak. Prijateljeva procjena vidi se tek kad potvrdiš svoju.','Измери исти размак. Пријатељева процена се види тек кад потврдиш своју.'],
 start:['Measure the canal','Izmjeri kanal','Izmjeri kanal','Измери канал'],
 notNow:['Not now','Ne sada','Ne sada','Не сада'],
 own:['This is your own invite. Send the link to a friend.','Ovo je tvoj poziv. Pošalji link prijatelju.','Ovo je tvoj poziv. Pošalji poveznicu prijatelju.','Ово је твој позив. Пошаљи линк пријатељу.'],
 privately:['Private · unranked','Privatno · bez rangiranja','Privatno · bez rangiranja','Приватно · без рангирања'],
 local:['Local test · in memory','Lokalni test · u memoriji','Lokalni test · u memoriji','Локални тест · у меморији'],
 close:['Close','Zatvori','Zatvori','Затвори'],
 ended:['Invite ended','Poziv je završen','Poziv je završen','Позив је завршен'],
 noAnswer:['No connection','Nema veze','Nema veze','Нема везе'],
 missing:['This invite does not exist.','Ovaj poziv ne postoji.','Ovaj poziv ne postoji.','Овај позив не постоји.'],
 expired:['This invite has expired.','Ovaj poziv je istekao.','Ovaj poziv je istekao.','Овај позив је истекао.'],
 full:['This invite is already taken.','Ovaj poziv je već zauzet.','Ovaj poziv je već zauzet.','Овај позив је већ заузет.'],
 revision:['This invite is from another version of the game.','Ovaj poziv je iz druge verzije igre.','Ovaj poziv je iz druge verzije igre.','Овај позив је из друге верзије игре.'],
 limit:['That is the limit for now. Try again later.','To je ograničenje za sada. Pokušaj kasnije.','To je ograničenje za sada. Pokušaj kasnije.','То је ограничење за сада. Покушај касније.'],
 offline:['The local host did not answer.','Lokalni server nije odgovorio.','Lokalni poslužitelj nije odgovorio.','Локални сервер није одговорио.'],
 login:['Reload the page to reconnect.','Osvježi stranicu za ponovno povezivanje.','Osvježi stranicu za ponovno povezivanje.','Освежи страницу за поновно повезивање.'],
 other:['That did not work. Try again.','Nije uspjelo. Pokušaj opet.','Nije uspjelo. Pokušaj opet.','Није успело. Покушај опет.'],
 unavailable:['Private invites run on the local test host only.','Privatni pozivi rade samo na lokalnom testnom serveru.','Privatni pozivi rade samo na lokalnom testnom poslužitelju.','Приватни позиви раде само на локалном тестном серверу.'],
} satisfies Record<string,Line>
type Word=keyof typeof copy
const words=(l:Locale)=>(key:Word)=>copy[key][Math.max(0,order.indexOf(l))]
const faultWord=(e:CrossingFault):Word=>e==='missing'||e==='expired'||e==='full'||e==='revision'||e==='limit'||e==='offline'||e==='login'?e:'other'
/** The invite is over for this player: asking again cannot help. */
const gone=(e:CrossingFault)=>e==='missing'||e==='expired'||e==='revision'||e==='full'||e==='forbidden'

const ice='#C5E9FF',mint='#84FFE0',rose='#FFB9AE',edge='#2A4D7C'
const shadow={textShadowColor:'#201322CC',textShadowOffset:{width:0,height:2},textShadowRadius:4}
/** A length and its unit stay on one line. */
const measure=(n:number,l:Locale)=>decimal(n,l,1)+'\u00a0m'
/** +0.4 m, −0.4 m or ±0 m: how far an estimate is from the gap, and on which side. */
const signed=(delta:number,l:Locale)=>(delta>0?'+':delta<0?'−':'±')+decimal(Math.abs(delta),l,1)+'\u00a0m'
/** 0.4 m too short, 4.0 m too long or Exact: one estimate against the gap, to the tenth like every other length here. */
const off=(delta:number,l:Locale)=>delta?decimal(Math.abs(delta),l,1)+'\u00a0m '+wordsFor(l)(delta<0?'under':'over'):wordsFor(l)('precise')
/** The largest title size, 22 at most, at which a label stays on one line of a button this wide. */
const fit=(label:string,width:number,large:boolean)=>Math.max(15,Math.min(22,Math.floor((width-52)/(label.length*.58*(large?1.16:1)))))
const challengeOf=(v:CrossingView):CrossingChallenge|undefined=>v.seed===undefined?undefined:{token:v.token,seed:v.seed,round:v.round,locale:v.locale}
/** The host and this screen draw the same canal for the seed. Otherwise there is nothing fair to compare. */
const sameRules=(v:CrossingView)=>v.revision===CROSSING_REVISION&&(v.seed===undefined||crossing(v.seed).reference===v.reference)
function attemptId(){
 const bytes=new Uint8Array(22)
 if(typeof crypto!=='undefined'&&crypto.getRandomValues)crypto.getRandomValues(bytes)
 else bytes.forEach((_,i)=>{bytes[i]=Math.floor(Math.random()*256)})     // names one request for a retry, guards nothing
 return Array.from(bytes,b=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b&63]).join('')
}
/** Who was closer, in metres. The same distance is a tie, whatever the two scores say. */
function verdict(mine:Estimate,theirs:Estimate,l:Locale,brief=false){
 const c=words(l),who=closer(mine,theirs)
 if(who==='tie')return c(brief?'tieShort':mine.delta===0?'tieExact':'tie')
 const head=c(who==='mine'?'closerYou':'closerFriend')
 return brief?head:head+' '+c('by').replace('#',decimal(Math.abs(Math.abs(mine.delta)-Math.abs(theirs.delta)),l,1))
}
function apart(mine:Estimate,theirs:Estimate,l:Locale){
 const c=words(l),d=Math.round((mine.guess-theirs.guess)*10)
 return d?c(d>0?'longer':'shorter').replace('#',decimal(Math.abs(d)/10,l,1)):c('same').replace('#',decimal(mine.guess,l,1))
}

/** The host's view of one invite. It is asked again while something can still change, slower when nobody watches. */
function useHost(call:CrossingCall,watched:boolean){
 const [view,show]=useState<CrossingView>(),[fault,fail]=useState<CrossingFault>(),[busy,work]=useState(false)
 const s=useRef({alive:true,turn:0,busy:false,call})
 s.current.call=call
 useEffect(()=>{s.current.alive=true;return ()=>{s.current.alive=false}},[])
 /** quiet: no progress shown, and only a fault that ends the invite. aside: the answer is returned, not shown. */
 async function send(ask:CrossingAsk,how:{quiet?:boolean,aside?:boolean}={}){
  const c=s.current,turn=++c.turn
  if(!how.quiet){c.busy=true;work(true);fail(undefined)}
  let reply:CrossingReply
  try{reply=await c.call(ask)}catch{reply={ok:false,error:'offline'}}
  if(reply.ok&&!sameRules(reply.crossing))reply={ok:false,error:'revision'}
  if(!c.alive||turn!==c.turn)return undefined       // a newer request has taken over
  if(!how.quiet){c.busy=false;work(false)}
  if(!reply.ok){
   if(!how.quiet||gone(reply.error))fail(reply.error)
   return undefined
  }
  if(!how.aside){show(reply.crossing);fail(undefined)}
  return reply.crossing
 }
 const forget=()=>{s.current.turn++;s.current.busy=false;work(false);show(undefined);fail(undefined)}
 const token=view?.token,settled=!!view?.theirs&&!!view.next,over=!!fault&&gone(fault)
 useEffect(()=>{
  if(!token||settled||over)return
  const timer=setInterval(()=>{
   if(s.current.busy||typeof document!=='undefined'&&document.hidden)return
   void send({op:'state',token},{quiet:true})
  },watched?2500:6000)
  return ()=>clearInterval(timer)
 },[token,settled,over,watched])
 /** Another round of the same chain becomes the one shown. */
 const adopt=(next:CrossingView)=>{show(next);fail(undefined)}
 return {view,fault,busy,send,forget,adopt}
}
/** What a rematch button does now: ask for one, play the one that waits, or look at the one already played. */
const rematchWord=(v:CrossingView):Word=>!v.next?'rematch':v.nextDone?'seeRematch':'playRematch'

/** How far each estimate is from the gap, drawn to one scale: the gap in the middle, short to the left, long to the right. */
function Gauge({width,mine,theirs,locale:l}:{width:number,mine:Estimate,theirs?:Estimate,locale:Locale}){
 const {large}=useScreen(),t=wordsFor(l)
 const line=large?23:20,band=line+10,middle=width/2
 const far=Math.max(.5,Math.abs(mine.delta),Math.abs(theirs?.delta??0))
 const half=Math.ceil(far*12)/10                 // the farther estimate sits five sixths of the way out
 const at=(delta:number)=>middle+delta/half*(middle-14)
 const step=half<=1.6?.1:half<=4?.5:1,ticks:number[]=[]
 for(let i=Math.ceil(-half/step);i<=half/step;i++)if(i)ticks.push(i*step)
 const flag=(e:Estimate,label:string,color:string,top:boolean,id:string)=>{
  const x=at(e.delta),side=x<width/3?'left':x>width*2/3?'right':'center'
  const place=side==='left'?{left:Math.max(0,x-12),right:0}:side==='right'?{left:0,right:Math.max(0,width-x-12)}:{left:x-width/3,width:width*2/3}
  return <React.Fragment key={id}>
   <View style={{position:'absolute',...place,height:line,...(top?{top:0}:{bottom:0})}}>
    <T verbatim title size={15} color={color} lines={1} style={{textAlign:side}} testID={id}>{label}</T>
   </View>
   <View style={{position:'absolute',left:x-1.5,width:3,borderRadius:2,backgroundColor:color,top:top?line:band+12,height:14}}/>
   <View style={{position:'absolute',top:top?band+4:band+8,height:4,backgroundColor:color,left:Math.min(x,middle),width:Math.abs(x-middle)}}/>
  </React.Fragment>
 }
 return <View aria-hidden testID="canal-gauge" pointerEvents="none" style={{width,height:2*line+36}}>
  <View style={{position:'absolute',left:10,right:10,top:band+2,height:12,borderRadius:6,backgroundColor:'#04172E',borderWidth:1,borderColor:'#4D7396'}}/>
  {ticks.map(d=><View key={d} style={{position:'absolute',left:at(d)-1,top:band+5,width:2,height:6,backgroundColor:'#56738F'}}/>)}
  {flag(mine,t('you'),gold,true,'canal-gauge-you')}
  {theirs&&flag(theirs,t('friend'),mint,false,'canal-gauge-friend')}
  <View style={{position:'absolute',left:middle-1.5,width:3,top:band-3,height:22,borderRadius:2,backgroundColor:white}}/>
 </View>
}
function Reading({who,e,color,locale:l,id}:{who:string,e:Estimate,color:string,locale:Locale,id:string}){
 return <View testID={id} style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',columnGap:12,
   paddingVertical:5,paddingHorizontal:10,borderRadius:10,backgroundColor:'#FFFFFF10'}}>
  <T verbatim title size={17} color={color} style={{textAlign:'left'}}>{who} {measure(e.guess,l)}</T>
  <T verbatim size={16} color={white} style={{textAlign:'right'}}>{off(e.delta,l)}</T>
 </View>
}
/** The gap, and the estimates that are in, against it. */
function Result({view,mine,width,locale:l}:{view:CrossingView,mine:Estimate,width:number,locale:Locale}){
 const t=wordsFor(l),c=words(l),span=view.span??0,theirs=view.theirs
 return <View style={{gap:7}}>
  <T verbatim title color={white} size={19} testID="canal-actual">{t('actual')} {measure(span,l)}</T>
  <Gauge width={width} mine={mine} theirs={theirs} locale={l}/>
  <View style={spread}>
   <T verbatim size={15} color={ice}>‹ {t('under')}</T>
   <T verbatim size={15} color={ice}>{t('over')} ›</T>
  </View>
  <Reading who={t('you')} e={mine} color={gold} locale={l} id="canal-you"/>
  {theirs&&<Reading who={t('friend')} e={theirs} color={mint} locale={l} id="canal-friend"/>}
  {theirs&&<T verbatim size={15} color={ice} testID="canal-apart">{apart(mine,theirs,l)}</T>}
 </View>
}
/** The two ways to hand a link over. Both start inside the tap itself: a browser refuses a share or a copy that follows a wait. */
function useLink(token:string|undefined){
 const [note,say]=useState<'copied'|'select'>()
 useEffect(()=>say(undefined),[token])
 const url=token?crossingLink(token):''
 const sharing=web&&typeof navigator!=='undefined'&&typeof navigator.share==='function'
 const copy=()=>{
  const clipboard=web&&typeof navigator!=='undefined'?navigator.clipboard:undefined
  if(!clipboard?.writeText){say('select');return}
  clipboard.writeText(url).then(()=>say('copied'),()=>say('select'))
 }
 const share=sharing?()=>{
  say(undefined)
  // Closing the share sheet is no failure. Anything else leaves the link to be selected by hand.
  navigator.share({title:'Witlands · Petalreach',url}).catch((e:unknown)=>{if((e as {name?:string}|null)?.name!=='AbortError')say('select')})
 }:undefined
 return {url,note,copy,share}
}
type Link=ReturnType<typeof useLink>
function LinkBox({link,locale:l}:{link:Link,locale:Locale}){
 const {large}=useScreen(),c=words(l)
 return <View style={{gap:6}}>
  <T verbatim size={15} color={ice}>{c('link')}</T>
  <View style={{borderRadius:12,borderWidth:1,borderColor:'#35557C',backgroundColor:'#081A33',paddingVertical:8,paddingHorizontal:10}}>
   <Text selectable testID="canal-link" style={{fontFamily:'Onest',fontSize:15*(large?1.16:1),color:white,textAlign:'center',...(web?{wordBreak:'break-all'} as object:{})}}>{link.url}</Text>
  </View>
  <View accessibilityLiveRegion="polite">
   {link.note&&<T verbatim size={15} color={link.note==='copied'?mint:rose} testID="canal-note">{c(link.note)}</T>}
  </View>
 </View>
}
function LinkButtons({link,locale:l,width}:{link:Link,locale:Locale,width:number}){
 const {large}=useScreen(),c=words(l)
 if(!link.share)return <CTA testID="canal-copy" label={c('copy')} onPress={link.copy} size={fit(c('copy'),width,large)}/>
 return <>
  <CTA testID="canal-share" label={c('share')} onPress={link.share} size={fit(c('share'),width,large)}/>
  <Tap verbatim face="blue" testID="canal-copy" label={c('copy')} onPress={link.copy} style={{...center,minHeight:48,paddingHorizontal:10}}>
   <T verbatim title color={white} size={18}>{c('copy')}</T>
  </Tap>
 </>
}
/** What is known of an invite once this player's own estimate is in it. */
function Standing({view,mine,width,locale:l,sender,link}:{view:CrossingView,mine:Estimate,width:number,locale:Locale,sender:boolean,link:Link}){
 const c=words(l)
 if(view.theirs)return <View style={{gap:9}}>
  <Result view={view} mine={mine} width={width} locale={l}/>
  <T verbatim size={15} color={view.next&&!view.nextDone?mint:ice} testID="canal-next">{c(!view.next?'rematchHint':view.nextDone?'rematchPlayed':'rematchReady')}</T>
 </View>
 // The sender has the survey's own answer above the row; a rematch measured first is shown here.
 return <View style={{gap:9}}>
  {!sender&&<Result view={view} mine={mine} width={width} locale={l}/>}
  <LinkBox link={link} locale={l}/>
  <View accessibilityLiveRegion="polite">
   <T verbatim title size={17} color={white} testID="canal-status">{c(view.round?'waitEstimate':view.joined?'measuring':'waitOpen')}</T>
  </View>
  <T verbatim size={15} color={ice}>{view.round?c('hidden'):c('terms')+' '+c('hidden')}</T>
 </View>
}
const Fine=({locale:l}:{locale:Locale})=><T verbatim size={15} color="#9DB8D6" testID="canal-fine">{words(l)('privately')+' · '+words(l)('local')}</T>

type InviteProps={
 locale:Locale,
 /** The estimate this survey just locked. */
 record:CrossingRecord,
 /** Set when this survey is a friend's canal or a rematch: the estimate is locked into it, once. */
 challenge?:CrossingChallenge,
 /** Open the survey for a canal: spec = crossing(next.seed), and this row again with challenge = next. */
 play:(next:CrossingChallenge)=>void,
 /** The invite already made from this estimate, kept by the screen across a reload. */
 invite?:string,
 /** Told the invite's link once it exists, and undefined when it has ended. */
 onInvite?:(token:string|undefined)=>void,
 /** A challenge only: the host holds this player's estimate for it. Told once each time the row is shown for that challenge. */
 onComplete?:()=>void,
 call?:CrossingCall,
}
/** One row for the survey's actions, under its answer. Nothing is asked of the host before the row is tapped, unless
 * the survey is a challenge or an invite already exists. */
export function CrossingInvite({locale:l,record,challenge,play,invite,onInvite,onComplete,call=crossingCall}:InviteProps){
 const {w,h,large,reduced,calm}=useScreen()
 const [open,setOpen]=useState(false),[ended,end]=useState<CrossingFault>(),[foreign,disown]=useState<string>()
 const {view,fault,busy,send,forget,adopt}=useHost(call,open)
 const link=useLink(view?.token)
 const c=words(l),t=wordsFor(l)
 const attempt=useRef(''),tell=useRef(onInvite),done=useRef(onComplete),confirmed=useRef('')
 tell.current=onInvite
 done.current=onComplete
 const usable=localCrossings||call!==crossingCall
 const lock=()=>challenge&&void send({op:'lock',token:challenge.token,guess:record.guess})
 // A challenge is answered with the estimate just locked. The first one the host got stands.
 useEffect(()=>{if(usable)lock()},[challenge?.token])
 // After a reload, the invite made from this estimate is looked up again. One that is not this player's, or was made
 // from another estimate, is left alone: the row then offers a new invite.
 useEffect(()=>{
  if(!usable||challenge||!invite||view?.token===invite)return
  void send({op:'state',token:invite}).then(v=>{
   if(v&&!(v.role==='sender'&&v.seed===record.seed&&v.mine?.guess===record.guess)){disown(invite);forget()}
  })
 },[invite,challenge?.token])
 const kept=invite&&invite!==foreign?invite:undefined
 // The sender's invite that ended is forgotten, and can be made again. An open sheet says why.
 useEffect(()=>{
  if(challenge||!fault||!gone(fault))return
  tell.current?.(undefined)
  end(fault)
  forget()
 },[fault])
 const held=!!challenge&&view?.token===challenge.token&&!!view.mine
 useEffect(()=>{
  if(!held||!challenge||confirmed.current===challenge.token)return
  confirmed.current=challenge.token
  done.current?.()
 },[held,challenge?.token])
 if(!usable)return null

 const mine=view?.mine,theirs=view?.theirs
 function make(){
  end(undefined)
  attempt.current||=attemptId()        // the same request again after a lost answer is the same invite
  void send({op:'create',attempt:attempt.current,seed:record.seed,guess:record.guess,locale:l}).then(v=>{
   if(v){attempt.current='';tell.current?.(v.token)}
  })
 }
 function retry(){
  if(challenge)lock()
  else if(view||kept)void send({op:'state',token:view?.token??kept!})
  else make()
 }
 function press(){
  setOpen(true)
  if(!challenge&&!view&&!kept&&!busy&&!fault)make()
 }
 function rematch(){
  if(!view||busy)return
  void send({op:'rematch',token:view.token},{aside:true}).then(v=>{
   const next=v&&challengeOf(v)
   if(v?.mine)adopt(v)                    // already measured: its result is shown here
   else if(next){setOpen(false);play(next)}
  })
 }
 const close=()=>{setOpen(false);end(undefined)}
 const why=fault??(view||busy?undefined:ended)

 let head:string,note:string|undefined
 if(view&&mine&&theirs){head=view.next&&!view.nextDone?c('rematchReady'):verdict(mine,theirs,l,true);note=t('friend')+' '+measure(theirs.guess,l)+' ('+signed(theirs.delta,l)+')'}
 else if(view&&mine){head=view.round?c('waitShort'):c('ready');note=view.round?c('lockedLine'):c(view.joined?'measuringShort':'waitShort')}
 else if(busy)head=c(challenge?'comparing':'creating')
 else if(fault){head=c(gone(fault)?'ended':'noAnswer');note=gone(fault)?undefined:t('retry')}
 else head=t('invite')
 const said=view&&mine&&theirs?verdict(mine,theirs,l)+'. '+t('friend')+' '+measure(theirs.guess,l)+', '+off(theirs.delta,l):[head,note].filter(Boolean).join('. ')

 const inner=Math.min(w-24,440)-36
 const title=view&&mine&&theirs?verdict(mine,theirs,l):challenge||view?.round?c('title'):c('sheet')
 const different=held&&mine&&mine.guess!==record.guess       // an earlier estimate was already in: that one counts
 return <View style={{alignSelf:'stretch'}}>
  <Tap verbatim face="blue" testID="canal-invite" label={said} onPress={press} style={{minHeight:48,alignSelf:'stretch'}}>
   <View style={{...row,gap:8,paddingHorizontal:12,paddingVertical:3}}>
    <Pic name="icons/crew" size={note?34:30}/>
    <View style={{flexShrink:1}}>
     <T verbatim title size={note?16:18} color={white} lines={1} testID="canal-invite-title">{head}</T>
     {!!note&&<T verbatim size={15} color={ice} lines={1} testID="canal-invite-note">{note}</T>}
    </View>
   </View>
  </Tap>
  {open&&<Modal transparent visible onRequestClose={close} statusBarTranslucent animationType={reduced||calm?'none':'fade'}>
   <View style={{flex:1,...center,backgroundColor:'#03091ADA',padding:12}}>
    <Pressable style={fill} accessible={false} focusable={false} onPress={close} testID="canal-backdrop"/>
    <View accessibilityViewIsModal testID="canal-sheet" style={{width:'100%',maxWidth:440,maxHeight:h-24,overflow:'hidden',
      backgroundColor:'#102A4E',borderRadius:24,borderWidth:2,borderColor:'#D39D47'}}>
     <View accessibilityLiveRegion="polite" style={{paddingHorizontal:16,paddingTop:14,paddingBottom:6}}>
      <T verbatim title color={gold} size={large?21:24} testID="canal-title">{title}</T>
     </View>
     <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:9,paddingHorizontal:16,paddingBottom:12}}>
      {view&&mine?<Standing view={view} mine={mine} width={inner} locale={l} sender={!challenge&&!view.round} link={link}/>:
       busy?<T verbatim size={17} color={white} testID="canal-status">{c(challenge?'comparing':'creating')}</T>:null}
      {different&&<T verbatim size={15} color={ice} testID="canal-first">{c('firstCounts').replace('#',decimal(mine.guess,l,1))}</T>}
      {why&&!busy&&<View accessibilityLiveRegion="polite"><T verbatim size={16} color={rose} testID="canal-fault">{c(faultWord(why))}</T></View>}
      <Fine locale={l}/>
     </ScrollView>
     {/* The ways on stay in view while large text scrolls above them. */}
     <View style={{gap:7,paddingHorizontal:16,paddingTop:10,paddingBottom:12,borderTopWidth:1,borderTopColor:edge}}>
      {view&&mine&&theirs&&!(fault&&gone(fault))&&<CTA testID="canal-rematch" label={c(rematchWord(view))} onPress={rematch} disabled={busy} size={fit(c(rematchWord(view)),inner,large)}/>}
      {view&&mine&&!theirs&&!(fault&&gone(fault))&&<LinkButtons link={link} locale={l} width={inner}/>}
      {fault&&!busy&&!gone(fault)&&fault!=='login'&&!(view&&mine&&theirs)&&<CTA testID="canal-retry" label={t('retry')} onPress={retry} size={fit(t('retry'),inner,large)}/>}
      {!fault&&!busy&&!view&&ended&&<CTA testID="canal-again" label={t('invite')} onPress={make} size={fit(t('invite'),inner,large)}/>}
      <Tap verbatim face="blue" testID="canal-close" label={c('close')} onPress={close} style={{...center,minHeight:52,paddingHorizontal:10}}>
       <T verbatim title color={white} size={19}>{c('close')}</T>
      </Tap>
     </View>
    </View>
   </View>
  </Modal>}
 </View>
}

/** The page behind /?crossing=<token>. It tells a visitor that an invite exists and nothing of the canal; `play` gets
 * the canal once the visitor has taken the friend's place. back leaves without joining. */
export function CrossingArrival({token,locale:l,play,back,call=crossingCall}:{
 token:string,locale:Locale,play:(challenge:CrossingChallenge)=>void,back:()=>void,call?:CrossingCall}){
 const {w,h,large}=useScreen(),short=h<720||large&&h<780
 const {view,fault,busy,send,adopt}=useHost(call,true)
 const link=useLink(view?.token)
 const c=words(l),t=wordsFor(l)
 const usable=localCrossings||call!==crossingCall
 const look=()=>void send({op:'state',token})
 useEffect(()=>{if(usable)look()},[token])
 const mine=view?.mine,theirs=view?.theirs
 const go=(ask:CrossingAsk)=>{
  if(busy)return
  void send(ask,{aside:true}).then(v=>{
   const next=v&&challengeOf(v)
   if(v?.mine)adopt(v)                    // already measured: its result is shown here
   else if(next)play(next)
  })
 }
 const inner=Math.min(w-24,440)-36
 const cta=(id:string,word:string,press:()=>void)=><CTA testID={id} label={word} onPress={press} disabled={busy} size={fit(word,inner,large)}/>
 let head=c('sheet'),text:string|undefined,main:React.ReactNode=null,leave=c('close')
 if(!usable)text=c('unavailable')
 else if(view&&mine&&theirs){
  head=verdict(mine,theirs,l)
  if(!(fault&&gone(fault)))main=cta('canal-rematch',c(rematchWord(view)),()=>go({op:'rematch',token:view.token}))
 }
 else if(view&&mine){
  head=view.round?c('title'):c('sheet')
  if(!view.round)text=c('own')
  if(!(fault&&gone(fault)))main=<LinkButtons link={link} locale={l} width={inner}/>
 }
 else if(view){
  head=c(view.round?'rematchReady':'arriveTitle')
  text=c(view.round?'rematchHint':'arriveBody')
  leave=c('notNow')
  main=cta('canal-start',c('start'),()=>go({op:'join',token:view.token}))
 }
 else if(fault){
  if(!gone(fault)&&fault!=='login')main=cta('canal-retry',t('retry'),look)
 }
 else text=c('opening')
 return <View testID="canal-arrival" style={{flex:1,backgroundColor:navy}}>
  <StageSky/>
  <View style={{...spread,paddingHorizontal:12,paddingTop:short?2:12}}>
   <Back testID="canal-back" onPress={back}/>
   <T verbatim title size={short?16:20} color={white} style={shadow}>Petalreach</T>
   <View style={{width:44}}/>
  </View>
  <View style={{flex:1,minHeight:0,...center,paddingHorizontal:12,paddingVertical:short?6:14}}>
   <View testID="canal-card" style={{width:'100%',maxWidth:440,maxHeight:'100%',overflow:'hidden',borderRadius:24,borderWidth:2,borderColor:'#FFDD96',backgroundColor:'#0A1935F2'}}>
    <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:short?8:11,padding:16,paddingBottom:10}}>
     {!(view&&mine)&&<Pic name="icons/crew" size={short?52:68} style={{alignSelf:'center'}}/>}
     <View accessibilityLiveRegion="polite" style={{gap:short?6:9}}>
      <T verbatim title color={gold} size={large?21:25} testID="canal-title">{head}</T>
      {!!text&&<T verbatim size={17} color={white} testID="canal-text">{text}</T>}
      {fault&&!busy&&<T verbatim size={17} color={view?rose:white} testID="canal-fault">{c(faultWord(fault))}</T>}
     </View>
     {view&&mine&&<Standing view={view} mine={mine} width={inner} locale={l} sender={!view.round&&view.role==='sender'} link={link}/>}
     <Fine locale={l}/>
    </ScrollView>
    {/* The ways on stay in view while large text scrolls above them. */}
    <View style={{gap:7,paddingHorizontal:16,paddingTop:10,paddingBottom:12,borderTopWidth:1,borderTopColor:edge}}>
     {main}
     <Tap verbatim face="blue" testID="canal-leave" label={leave} onPress={back} style={{...center,minHeight:52,paddingHorizontal:10}}>
      <T verbatim title color={white} size={19}>{leave}</T>
     </Tap>
    </View>
   </View>
  </View>
 </View>
}
