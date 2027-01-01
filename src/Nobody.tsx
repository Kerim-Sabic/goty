import {answerFeedback} from '../packages/game-core/answerFeedback'
import {Showtime} from './Showtime'
import {showCopy} from './showCopy'
import spotlight from '../content/nobody/discovery/spotlight.json'
import regional from '../content/nobody/discovery/local-spotlight.json'
import localNotes from '../content/nobody/discovery/local-notes.json'
import highlights from '../content/nobody/discovery/highlights.json'
import challenge from '../content/nobody/discovery/challenge.json'
import notes from '../content/nobody/discovery/windows.json'
import React,{useEffect,useRef,useState} from 'react'
import {Keyboard,Modal,Platform,Pressable,ScrollView,View} from 'react-native'

import {DISCOVERY,decide,discoveryRoster,weighTries} from '../packages/game-core/rare'
import {rareCopy} from './rareCopy'
import {sessionPanel as nobodyPanel,sessionResult as nobodyResult,sessionOffer} from '../packages/game-core/answerSession'
import {PRIOR_WEIGHT,PROMPT_MS,type NobodyTry,type NobodyMove,type NobodyMoves,type NobodyResult,type NobodyRound} from '../packages/game-core/nobody'
import type {PlayProps} from './play'
import {type NobodySuggestion} from '../packages/game-core/nobodyForms'
import {Arena,AnswerEntry,handText} from './Arena'
import {center,CTA,fill,gold,Pic,row,spread,T,Tap,useScreen,white} from './ui'

import {playEffect} from './sound'
import {playAnswer} from './answerCue'
import {allowsEncore} from '../packages/game-core/nobodyEncore'
import {NobodyEncore,encoreCopy,DiscoveryRun,findThree} from './NobodyEncore'

type Props=PlayProps<NobodyRound,NobodyMoves>&{localEncore?:boolean}
const copy={
 en:{
   daily:'Daily',war:'War',duel:'Duel',endless:'Endless',answer:'Your answer',submit:'Show hands',pass:'Pass',next:'Next prompt',done:'See result',
   try:'Try another answer',flag:'Flag answer',flagged:'Flagged for review',missed:'Five you missed',miss:'No answer',corrected:'Matched',
   estimateLabel:'Estimate',empty:'Only the starting estimate is used here.',
   about:'How hands work',estimate:'The 100 people are simulated. We estimate each answer separately, so the hands can overlap. Each hand takes a point off 100. Your round score is the average.',
   base:'We start with Wikipedia page views in your language. English views or a neutral estimate fill gaps. Hand counts can differ by language and stay fixed for the round.',
   votes:'Player answers',before:'Before',weight:`The starting estimate has the weight of ${PRIOR_WEIGHT} answers. Each account adds one vote for its first match on this question in this language.`,
   rules:'Each prompt lasts 20 seconds. A miss costs 2 seconds. If time runs out, you score zero.',calm:'There’s no timer. Try again or pass for zero points.',close:'Got it',
   mean:(name:string)=>`Did you mean ${name}?`,which:'Which one did you mean?',yes:'Yes',no:'No',
   yesLabel:(name:string)=>`Yes, count it as ${name}`,noLabel:'No, try another answer'},
 bs:{
   daily:'Dnevna',war:'Rat',duel:'Dvoboj',endless:'Bez kraja',answer:'Tvoj odgovor',submit:'Pokaži ruke',pass:'Preskoči',next:'Sljedeće pitanje',done:'Vidi rezultat',
   try:'Pokušaj ponovo',flag:'Prijavi odgovor',flagged:'Prijavljeno za provjeru',missed:'Još pet odgovora',miss:'Bez odgovora',corrected:'Priznato',
   estimateLabel:'Procjena',empty:'Ovdje se koristi samo početna procjena.',
   about:'Kako brojimo ruke',estimate:'Publika od 100 ljudi je simulirana. Svaki odgovor procjenjujemo zasebno pa se ruke mogu preklapati. Svaka ruka oduzima bod od 100. Rezultat je prosjek bodova po pitanju.',
   base:'Polazimo od pregleda Wikipedije na tvom jeziku. Kad podataka nema dovoljno, koristimo engleske podatke ili neutralnu procjenu. Broj ruku zavisi od jezika i ostaje isti tokom runde.',
   votes:'Odgovori igrača',before:'Prije',weight:`Početna procjena vrijedi kao ${PRIOR_WEIGHT} odgovora. Sa svakog računa brojimo samo prvi tačan odgovor na ovo pitanje na ovom jeziku.`,
   rules:'Imaš 20 sekundi po pitanju. Greška košta 2 sekunde. Bez odgovora dobijaš nulu.',calm:'Nema sata. Pokušaj ponovo ili preskoči za nula bodova.',close:'Jasno',
   mean:(name:string)=>`Misliš ${name}?`,which:'Na koji misliš?',yes:'Da',no:'Ne',
   yesLabel:(name:string)=>`Da, računaj kao ${name}`,noLabel:'Ne, pokušaj drugi odgovor'},
 hr:{
   daily:'Dnevna',war:'Rat',duel:'Dvoboj',endless:'Bez kraja',answer:'Tvoj odgovor',submit:'Pokaži ruke',pass:'Preskoči',next:'Sljedeće pitanje',done:'Vidi rezultat',
   try:'Pokušaj ponovno',flag:'Prijavi odgovor',flagged:'Prijavljeno za provjeru',missed:'Još pet odgovora',miss:'Bez odgovora',corrected:'Priznato',
   estimateLabel:'Procjena',empty:'Ovdje se koristi samo početna procjena.',
   about:'Kako brojimo ruke',estimate:'Publika od 100 ljudi je simulirana. Svaki odgovor procjenjujemo zasebno pa se ruke mogu preklapati. Svaka ruka oduzima bod od 100. Rezultat je prosjek bodova po pitanju.',
   base:'Polazimo od pregleda Wikipedije na tvom jeziku. Kad podataka nema dovoljno, koristimo engleske podatke ili neutralnu procjenu. Broj ruku ovisi o jeziku i ostaje isti tijekom runde.',
   votes:'Odgovori igrača',before:'Prije',weight:`Početna procjena vrijedi kao ${PRIOR_WEIGHT} odgovora. Sa svakog računa brojimo samo prvi točan odgovor na ovo pitanje na ovom jeziku.`,
   rules:'Imaš 20 sekundi po pitanju. Pogreška košta 2 sekunde. Bez odgovora dobivaš nulu.',calm:'Nema sata. Pokušaj ponovno ili preskoči za nula bodova.',close:'Jasno',
   mean:(name:string)=>`Misliš ${name}?`,which:'Na koji misliš?',yes:'Da',no:'Ne',
   yesLabel:(name:string)=>`Da, računaj kao ${name}`,noLabel:'Ne, pokušaj drugi odgovor'},
 sr:{
   daily:'Дневна',war:'Рат',duel:'Двобој',endless:'Без краја',answer:'Твој одговор',submit:'Покажи руке',pass:'Прескочи',next:'Следеће питање',done:'Види резултат',
   try:'Покушај поново',flag:'Пријави одговор',flagged:'Послато на проверу',missed:'Још пет одговора',miss:'Без одговора',corrected:'Признато',
   estimateLabel:'Процена',empty:'Овде се користи само почетна процена.',
   about:'Како бројимо руке',estimate:'Публика од 100 људи је симулирана. Сваки одговор процењујемо засебно па се руке могу преклапати. Свака рука одузима поен од 100. Резултат је просек поена по питању.',
   base:'Полазимо од прегледа Википедије на твом језику. Кад нема довољно података, користимо енглеске податке или неутралну процену. Број руку зависи од језика и остаје исти током рунде.',
   votes:'Одговори играча',before:'Пре',weight:`Почетна процена вреди као ${PRIOR_WEIGHT} одговора. За сваки налог бројимо само први тачан одговор на ово питање на овом језику.`,
   rules:'Имаш 20 секунди по питању. Грешка кошта 2 секунде. Без одговора добијаш нулу.',calm:'Нема сата. Покушај поново или прескочи за нула поена.',close:'Јасно',
   mean:(name:string)=>`Мислиш ${name}?`,which:'На који мислиш?',yes:'Да',no:'Не',
   yesLabel:(name:string)=>`Да, рачунај као ${name}`,noLabel:'Не, покушај други одговор'},
}
type Strings=typeof copy.en
const MISS_MS=2000
const time=(seconds:number)=>'0:'+String(seconds).padStart(2,'0')

function About({strings:s,sample,cutoff,clock,close}:{strings:Strings,sample:number,cutoff?:number,clock?:string,close:()=>void}){
 const {w,h,calm}=useScreen()
 const day=cutoff===undefined?undefined:new Date(cutoff).toISOString().slice(0,10)
 return <Modal transparent visible onRequestClose={close} statusBarTranslucent>
  <View style={{flex:1,...center,backgroundColor:'#03091ADA'}}>
    <Pressable style={fill} accessible={false} onPress={close}/>
    <View accessibilityViewIsModal style={{width:Math.min(w-24,430),maxHeight:h*.94,overflow:'hidden',
       backgroundColor:'#102A4E',borderRadius:24,borderWidth:2,borderColor:'#D39D47'}}>
      <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:11,padding:18,paddingBottom:12}} testID="nobody-about">
        <View style={spread}>
         <T title color={gold} size={23} style={{flexShrink:1,textAlign:'left'}}>{s.about}</T>
         {clock&&<T title color={white} size={19}>{clock}</T>}
        </View>
        <T style={{textAlign:'left'}} color={white}>{s.estimate}</T>
        <T style={{textAlign:'left'}} color={white}>{s.base}</T>
        <View style={{gap:6,padding:12,borderRadius:14,backgroundColor:'#071830'}}>
          <T testID="nobody-sample" color={gold} title size={17}>{sample?s.votes+' · '+sample:s.empty}</T>
          {sample>0&&day&&<T testID="nobody-cutoff" color={white} size={15}>{s.before+' '+day+' (UTC)'}</T>}
          {sample>0&&<T testID="nobody-weight" color="#D6E8FF" size={16}>{s.weight}</T>}
        </View>
        <T color={white} size={16} style={{textAlign:'left'}}>{calm?s.calm:s.rules}</T>
      </ScrollView>
      {/* The way out stays in view while a long explanation scrolls above it. */}
      <View style={{paddingHorizontal:18,paddingTop:10,paddingBottom:16,borderTopWidth:1,borderTopColor:'#2A4D7C'}}>
        <CTA label={s.close} testID="nobody-about-close" onPress={close}/>
      </View>
    </View>
  </View>
 </Modal>
}

function Missed({result,s,locale}:{result:NobodyResult,s:Strings,locale:NobodyRound['locale']}){
 const {w,h,large}=useScreen()
 const compact=h<735,short=h<440
 return <ScrollView testID="nobody-missed" style={{flexGrow:0,flexShrink:1}} keyboardShouldPersistTaps="handled">
   <View style={{...spread,paddingHorizontal:7,paddingBottom:4}}>
    <T size={compact?16:18} title color={white}>{s.missed}</T>
    <View style={{...row,gap:4}}>
     <T testID="nobody-estimate" size={15} color="#CDE8FF" style={{fontSize:15}}>{s.estimateLabel}</T>
     <Pic name="icons/hand" size={20}/>
    </View>
   </View>
   {result.missed.map(({qid,name,hands},i)=>
    <View accessible accessibilityLabel={name+', '+s.estimateLabel+' '+handText(hands,locale)} key={qid} testID={'missed-'+i} style={{...spread,paddingHorizontal:short?5:9,gap:short?7:14,borderRadius:7,
     minHeight:compact?20:23,backgroundColor:i%2===0?'#112E50':'transparent'}}>
      <T size={compact||name.length>32?15:16} color="#E3EFFF" lines={2}
         style={{flexShrink:1,...(w<355&&large&&name.length>24?{fontSize:short?15.5:16}:{}),textAlign:'left',lineHeight:short?21:large?23:compact?19:21}}>{name}</T>
      <T title color={hands?white:gold} size={w<360?15:16}>{hands}</T>
    </View>)}
 </ScrollView>
}

function Advance({label,disabled,onPress}:{label:string,disabled:boolean,onPress:()=>void}){
 const tight=useScreen().h<310
 return <CTA label={label} testID="nobody-next" disabled={disabled} onPress={onPress}
    style={tight?{minHeight:48}:undefined} size={tight?19:24}/>
}

function Play({round,report,progress,variant,exit,finish,localEncore,target,mode:ticketMode}:Props){
 const {tap,calm,reduced}=useScreen()
 const {ids,locale,mode}=round
 const newRules=round.version===DISCOVERY
 const label=rareCopy(locale),stage=showCopy[locale]
 const three=newRules&&round.variant==='field-3'&&mode==='endless'&&ids.length===1&&!progress&&target===undefined
 const trials=useRef<NobodyTry[]>([])
 const [reviewing,review]=useState<false|'bank'|'compare'>(false)
 const [duplicate,repeat]=useState(false)
 const [beat,canBeat]=useState(false)
 const s=newRules?{...copy[locale],try:label.try,about:stage.titleInfo,base:stage.basis,estimate:stage.idea,
   weight:label.weight,rules:three?stage.rule:label.rules,calm:three?stage.calm:copy[locale].calm,missed:label.more}:copy[locale]
 const [index,step]=useState(0),[result,reveal]=useState<NobodyResult|null>(null)
 const [canAdvance,allowAdvance]=useState(false)
 const optional=ticketMode==='endless'&&target===undefined&&!progress&&allowsEncore(round,localEncore)
 const [encore,open]=useState(false)
 const [found,remember]=useState<NonNullable<NobodyResult['pick']>>()
 const [text,change]=useState(''),[seconds,showClock]=useState(PROMPT_MS/1000)
 const [miss,reject]=useState(''),[flagged,mark]=useState(false),[info,about]=useState(false)
 // A known form of a list name, waiting for the player's yes or no. Nothing is committed yet.
 const [offer,propose]=useState<readonly NobodySuggestion[]|null>(null)
 const offered=useRef<readonly NobodySuggestion[]|null>(null)
 const [matched,noteMatched]=useState(false)
 const started=useRef(Date.now()),lost=useRef(0)
 const answers=useRef<NobodyMove[]>([]),scores=useRef<number[]>([])
 const submitted=useRef(false),advanced=useRef(false),sent=useRef(false)
 const panel=nobodyPanel(round,index)
 const id=ids[index]
 const average=scores.current.length?Math.round(scores.current.reduce((a,b)=>a+b,0)/scores.current.length):0
 const remaining=()=>PROMPT_MS-lost.current-Math.max(0,Date.now()-started.current)
 const spent=()=>calm?0:Math.max(0,Math.min(PROMPT_MS,Date.now()-started.current))

 function settle(value:NobodyResult,response:string|null,ms:number){
   if(submitted.current)return
   if(three&&response!==null&&value.pick){
     if(value.pick&&trials.current.some(a=>nobodyResult(round,0,a.text)?.pick?.qid===value.pick!.qid)){
       repeat(true);change('');reject('');offered.current=null;propose(null);tap('button');return
     }
     const order=[...trials.current,{text:response,ms}]
     const run=weighTries(round,order)
     if(!run){missed(response);return}
     trials.current=order
     value=run.result
     canBeat(run.canBeat)
     answers.current=[run.move]
     scores.current=[value.score]
   }else{
     answers.current.push({id,text:response,ms})
     scores.current.push(value.score)
   }
   submitted.current=true
   offered.current=null;propose(null)
   allowAdvance(false)
   Keyboard.dismiss()
   about(false)
   reveal(value)
   progress?.(index+1)
 }
 function bank(){
   if(submitted.current||!trials.current.length)return
   const run=weighTries(round,trials.current)
   if(!run)return
   submitted.current=true
   offered.current=null;propose(null);allowAdvance(false);review('bank');canBeat(false)
   Keyboard.dismiss();about(false);noteMatched(false);reveal(run.result)
 }
 function push(){
   if(!result||!three||!beat||reviewing||!canAdvance||advanced.current)return
   advanced.current=true;submitted.current=false
   started.current=Date.now();lost.current=0;sent.current=false
   change('');reject('');mark(false);repeat(false);about(false);noteMatched(false)
   showClock(PROMPT_MS/1000);allowAdvance(false);reveal(null)
 }
 function pass(){
   if(three&&trials.current.length){bank();return}
   settle(nobodyResult(round,index,null)!,null,spent())
 }
 function submit(){
   const value=text.trim()
   if(submitted.current||info||!value)return
   const ms=spent()
   if(!calm&&remaining()<=0){pass();return}
   if(offered.current)return
   const seen=sessionOffer(round,index,value)
   if(seen.kind==='form'||seen.kind==='choose'){
     // Ask before committing. The clock keeps running; the reply commits a list name.
     offered.current=seen.options;propose(seen.options);tap('button')
     return
   }
   if(seen.kind==='reject'){missed(value);return}
   const accepted=nobodyResult(round,index,value)
   if(accepted){settle(accepted,value,ms);return}
   missed(value)
 }
 function missed(value:string){
   offered.current=null;propose(null)
   repeat(false);reject(value);change('');mark(false);sent.current=false
   if(!calm){
     if(!newRules)lost.current+=MISS_MS
     if(remaining()<=0){pass();return}
     showClock(Math.ceil(remaining()/1000))
   }
   tap('miss')
 }
 function confirm(choice:NobodySuggestion){
   if(submitted.current||info||!offered.current?.includes(choice))return
   const ms=spent()
   if(!calm&&remaining()<=0){pass();return}
   const accepted=nobodyResult(round,index,choice.name)
   if(!accepted||accepted.pick?.qid!==choice.qid){missed(choice.typed);return}
   noteMatched(true)
   settle(accepted,choice.name,ms)
 }
 function decline(){
   if(submitted.current||!offered.current)return
   missed(offered.current[0].typed)
 }
 function edit(value:string){
   // Changing the text instead of answering counts as No.
   if(offered.current&&!submitted.current)decline()
   repeat(false);change(value)
   if(newRules&&value&&miss){reject('');mark(false)}
 }
 function next(){
   if(!result||!canAdvance||advanced.current)return
   advanced.current=true
   if(index===ids.length-1){
     finish({answers:[...answers.current]})
     return
   }
   started.current=Date.now();lost.current=0;sent.current=false
   submitted.current=false
   repeat(false);review(false);step(index+1);showClock(PROMPT_MS/1000);reveal(null)
   change('');reject('');mark(false);about(false);noteMatched(false)
   offered.current=null;propose(null)
 }
 useEffect(()=>{
   // Submit and Next share the same spot. A second contact from the
   // submitting gesture must not dismiss the reveal or end the round.
   if(!result)return
   const unlock=setTimeout(()=>allowAdvance(true),260)
   return ()=>clearTimeout(unlock)
 },[result])
 useEffect(()=>{
   if(Platform.OS!=='web'||!optional||!result)return
   // Closing the sheet restores focus to its opener while Enter may still be down.
   function guard(e:KeyboardEvent){
     if(e.key!=='Enter'||!e.repeat||e.isComposing)return
     e.preventDefault()
     e.stopPropagation()
   }
   document.addEventListener('keydown',guard,true)
   return ()=>document.removeEventListener('keydown',guard,true)
 },[optional,result])
 useEffect(()=>{
   if(Platform.OS!=='web'||!result||info||encore)return
   function continueOnEnter(e:KeyboardEvent){
     if(e.key!=='Enter'||e.repeat||e.isComposing||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return
     // Focused buttons and the answer input handle their own key events.
     if(document.activeElement!==document.body&&document.activeElement!==null)return
     e.preventDefault()
     next()
   }
   document.addEventListener('keydown',continueOnEnter)
   return ()=>document.removeEventListener('keydown',continueOnEnter)
 },[result,info,index,encore,canAdvance])
 useEffect(()=>{
   advanced.current=false
   if(calm||result)return
   const timer=setInterval(()=>{
     if(submitted.current)return
     const left=remaining()
     if(left<=0)pass()
     else showClock(Math.ceil(left/1000))
   },100)
   return ()=>clearInterval(timer)
 },[index,calm,result])

 useEffect(()=>{
   if(!result)return
   // Only a new reveal can play. Opening the comparison leaves the
   // current response alone. Banking after a timeout has no new answer.
   if(newRules)return playAnswer(result,reviewing==='bank',calm||reduced,playEffect)
   // The crowd belongs to this answer. Next may lead straight into a
   // private handover before the stadium recording has finished.
   if(!result.pick)return playEffect('miss',1,1)
   const n=result.pick.hands
   const crowd=playEffect(!n?'nobody':n>=12?'many-hands':'hand-raised',1,1)
   let accent:ReturnType<typeof playEffect>
   const cue=setTimeout(()=>{
     accent=playEffect(!n?'great-hit':'score-lands',1,1)
   },reduced?80:!n?460:Math.min(740,280+28*n))
   return ()=>{clearTimeout(cue);crowd?.();accent?.()}
 },[result])

 const dispute=()=>{
   if(!miss||!report||sent.current)return
   sent.current=true
   report(id,miss)
   mark(true)
 }
 const {w,large}=useScreen()
 const flag=report&&miss&&!flagged?<Tap face="slate" testID="nobody-report" label={s.flag} onPress={dispute} style={{minHeight:44,paddingHorizontal:w<360?10:12}}>
    <T title color={white} size={15} lines={1} style={w<360&&large?{fontSize:15}:undefined}>{s.flag}</T>
 </Tap>:undefined
 const choice=(option:NobodySuggestion,label:string,a11y:string,key:string,primary:boolean)=>
   <Tap key={key} face={primary?'blue':'slate'} testID={'nobody-'+key} label={a11y} onPress={()=>key==='no'?decline():confirm(option)}
     style={{minHeight:44,minWidth:48,paddingHorizontal:w<360?8:12,flexShrink:1,...(offer?.length===2?{flex:1}:{}),...center}}>
    <T title color={white} size={15} lines={offer?.length===2?2:1} style={w<360&&large?{fontSize:15}:undefined}>{label}</T>
   </Tap>
 const ask=offer&&!result?<View testID="nobody-offer" accessibilityLiveRegion="polite" aria-live="polite" style={{...row,gap:6,flex:1}}>
   <T testID="nobody-offer-text" verbatim color="#FFE7A8" size={15} lines={2} style={{flexShrink:1,textAlign:'left'}}>{offer.length>1?s.which:offer[0].relation==='narrower'?
    ({en:'Score as ',bs:'Računaj kao ',hr:'Računaj kao ',sr:'Рачунај као '})[locale]+offer[0].name+'?':s.mean(offer[0].name)}</T>
   {offer.length>1?offer.map((o,i)=>choice(o,o.name,s.yesLabel(o.name),'pick-'+i,i===0))
     :[choice(offer[0],s.yes,s.yesLabel(offer[0].name),'yes',true),choice(offer[0],s.no,s.noLabel,'no',false)]}
 </View>:undefined
 const duplicateHint=duplicate?<View style={{flex:1}} accessibilityLiveRegion="polite" aria-live="polite">
   <T testID="nobody-retry-hint" color="#FFDB94" verbatim size={15}>{stage.same}</T>
 </View>:null
 const direction=newRules&&miss?answerFeedback(round,index,miss):undefined
 const feedback=ask??duplicateHint??(!!miss&&!result?<View accessibilityLiveRegion="polite" aria-live="polite" style={{...row,gap:7,flex:1}}>
   <T testID="nobody-retry-hint" color="#FFC5B7" verbatim size={15} lines={3} style={{flexShrink:1}}>{flagged?s.flagged:newRules&&decide(id,miss,locale,round.variant).kind==='ambiguous'?label.ambiguous:direction??s.try+(calm||newRules?'':w<355||w>=550?'\n−2s':' −2s')}</T>
   {flag}
 </View>:undefined)
 if(newRules){
   const qid=result?.pick?.qid
   const identity=qid?discoveryRoster(id,round.variant).find(a=>a.qid===qid):undefined
   const detail=qid?localNotes.find(a=>a.qid===qid)??highlights.find(a=>a.qid===qid)??spotlight.find(a=>a.qid===qid)??regional.find(a=>a.qid===qid):undefined
   const field=detail??(identity?.note?undefined:notes.find(n=>n.id===id)??challenge.find(c=>c.id===id)?.field)
   const banked=!result&&trials.current.length?weighTries(round,trials.current)?.result.pick:undefined
   return <>
    <Showtime key={[id,trials.current.length,result?'reply':'prompt'].join('/')} locale={locale} id={id} mode={s[mode]}
      question={panel.question} index={index} total={ids.length} points={average} seconds={seconds}
      result={result} matched={matched&&(!result?.tried||qid===result.tried.at(-1)?.qid)} three={three}
      tries={trials.current.length} bank={banked??undefined} reviewing={reviewing} canBeat={beat}
      canAdvance={canAdvance} higher={result?.pick?panel.picks.filter(x=>x.hands<result.pick!.hands).length:0}
      exit={exit} info={()=>{Keyboard.dismiss();about(true)}} compare={()=>review('compare')}
      beat={push} keep={bank} finish={next} nextLabel={index===ids.length-1?s.done:s.next}
      extra={optional?()=>open(true):undefined} extraLabel={findThree(locale)}
      text={text} edit={edit} submit={submit} placeholder={s.answer} choosing={!!offer} pass={pass}
      feedback={feedback} dispute={result&&!result.pick?(flagged?<T color={gold} size={15}>{s.flagged}</T>:flag):undefined}
      field={field} note={identity?.note?.[locale]}/>
    {optional&&result&&<DiscoveryRun round={round} first={result} open={encore} close={()=>open(false)}/>}
    {info&&<About strings={s} sample={panel.sample} cutoff={round.snapshot?.cutoffMs} clock={!calm&&!result?time(seconds):undefined} close={()=>about(false)}/>}
   </>
 }
 const answer=result?.pick?(result.corrected||matched?s.corrected+' · ':'')+result.pick.name:s.miss
 return <>
  <Arena locale={locale} day={variant==='day'} points={average} round={s[mode]+'  '+(index+1)+' / '+ids.length}
    exit={exit} info={()=>{Keyboard.dismiss();about(true)}} hands={result?.pick?.hands}
    noAnswer={result&&!result.pick?(calm?'skip':'timeout'):undefined}
    clock={time(seconds)} question={panel.question} feedback={feedback} answer={answer}
    dispute={result&&!result.pick?(flagged?<T color={gold} size={15}>{s.flagged}</T>:flag):undefined}
    announce={result?[answer,result.pick&&s.estimateLabel+' '+handText(result.pick.hands,locale),'+'+result.score].filter(Boolean).join(', '):undefined}>
    {result?<><Missed key={id} result={result} s={s} locale={locale}/>
     {optional?<View style={{...row,gap:7}}>
       <Tap face="blue" verbatim label={encoreCopy[locale].title} testID="encore-open" disabled={!canAdvance} onPress={()=>open(true)} style={{flex:1,minHeight:48}}>
        <T verbatim title size={16} color={white}>{encoreCopy[locale].title}</T>
       </Tap>
       <Tap raised verbatim label={s.done} testID="nobody-next" disabled={!canAdvance} onPress={next} style={{flex:1.45,minHeight:54}}>
        <T verbatim title size={17}>{s.done}</T>
       </Tap>
     </View>:<Advance label={index===ids.length-1?s.done:s.next} disabled={!canAdvance} onPress={next}/>}
    </>:<AnswerEntry text={text} choosing={!!offer} onText={edit} onSubmit={submit} label={s.submit} placeholder={s.answer}
       skip={s.pass} onSkip={calm?pass:undefined}/>}
  </Arena>
  {optional&&result&&encore&&<NobodyEncore round={round} first={result} found={found} onFound={remember} close={()=>open(false)}/>}
  {info&&<About strings={s} sample={panel.sample} cutoff={round.snapshot?.cutoffMs} clock={!calm&&!result?time(seconds):undefined} close={()=>about(false)}/>}
 </>
}

export function Nobody(props:Props){
 const {seed,mode,locale,difficulty}=props.round
 return <Play key={[seed,mode,locale,difficulty].join('/')} {...props}/>
}
