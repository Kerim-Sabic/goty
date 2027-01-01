import {markPractice,readPracticeBook,soloSeed,type PracticeBook} from '../packages/game-core/practiceBook'
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {utcDate,type Locale} from '../packages/game-core/common'
import {angle,spatial,instruments,trialScore,instrumentTitle,instinctScores,recentSkills,reviewSkills,
 type InstinctRound,type InstinctMoves,type Instrument,type Trial} from '../packages/game-core/instinct'
import type {Entry} from '../packages/game-core/progress'
import type {PlayProps} from './play'
import {AngleTrial} from './AngleTrial'
import {HalfTrial} from './HalfTrial'
import {ParallelTrial} from './ParallelTrial'
import {CircleTrial} from './CircleTrial'
import {ReflectionTrial} from './ReflectionTrial'
import {SpatialTrial} from './SpatialTrial'
import {RecallTrial} from './RecallTrial'
import {Tap,T,center,row,gold,ink,white,useScreen} from './ui'

const mint='#77F4D6',muted='#AAC9E5',blue='#193956',night='#091B33'
const strings={
 en:['Next','Results','Again','Practice','Today','Best','Strongest','Most improved','Round score','Choose a trial','Recent plays','Change trial','Five tests of your senses.','Three tests of your senses.','Round recap','Previous'],
 bs:['Dalje','Rezultati','Ponovo','Vježba','Danas','Najbolje','Najjača vještina','Najveći napredak','Bodovi','Izaberi izazov','Nedavne igre','Promijeni izazov','Pet izazova za tvoja čula.','Tri izazova za tvoja čula.','Pregled runde','Prethodno'],
 hr:['Dalje','Rezultati','Ponovno','Vježba','Danas','Najbolje','Najjača vještina','Najveći napredak','Bodovi','Odaberi izazov','Nedavne igre','Promijeni izazov','Pet izazova za tvoja osjetila.','Tri izazova za tvoja osjetila.','Pregled kruga','Prethodno'],
 sr:['Даље','Резултати','Поново','Вежба','Данас','Најбоље','Најјача вештина','Највећи напредак','Бодови','Изабери изазов','Недавне игре','Промени изазов','Пет изазова за твоја чула.','Три изазова за твоја чула.','Преглед рунде','Претходно']
} as const
export const instinctRule=(locale:Locale,daily:boolean)=>strings[locale][daily?12:13]
function Heading({label,back,detail}:{label:string,back:()=>void,detail?:string}){
 return <View style={{...row,height:46,justifyContent:'space-between',paddingRight:10}}>
  <Tap label="Back" testID="instinct-back" style={{...center,height:44,width:46}} onPress={back}>
   <View style={{alignSelf:'center',width:13,height:13,borderLeftWidth:3,borderBottomWidth:3,borderColor:white,transform:[{rotate:'45deg'}]}}/>
  </Tap>
  <T title verbatim color={white} size={17} lines={2} style={{flex:1}}>{label}</T>
  <T verbatim color={mint} size={15}>{detail}</T>
 </View>
}

type Frame={trial:Trial,locale:Locale,calm:boolean,back:()=>void,detail:string,previous?:number,
 next:string,advance:(move:unknown,score:number)=>void,replay?:()=>void,onScored?:(score:number)=>void,guided?:boolean}
function InstrumentPlay({trial,locale,calm,back,detail,next,advance,previous,replay,onScored,guided}:Frame){
 const prior=useRef(previous).current
 const {kind,seed}=trial,c=strings[locale]
 const [answer,lock]=useState<{move:unknown,score:number}>()
 const submitted=useRef(false),advanced=useRef(false)
 const [ready,enable]=useState(false)
 useEffect(()=>{
  if(!answer)return
  const timer=setTimeout(()=>enable(true),200)
  return ()=>clearTimeout(timer)
 },[answer])
 const {w,h}=useScreen(),small=h<330||w<365
 function submit(move:unknown){
  const score=trialScore(trial,move)
  if(submitted.current||score===null)return
  submitted.current=true
  lock({move,score})
  onScored?.(score)
 }
 function proceed(again=false){
   if(advanced.current||!answer||!ready)return
   advanced.current=true
   if(again&&replay)replay()
   else advance(answer.move,answer.score)
 }
 const props={seed,locale,move:answer?.move,submit,calm}
 return <LinearGradient testID={'instinct-'+kind} colors={['#143658',night,'#07172A']} style={{flex:1}}>
  <Heading label={instrumentTitle(kind,locale)} back={back} detail={detail}/>
  {kind==='half'?<HalfTrial {...props}/>:
   kind==='parallel'?<ParallelTrial {...props}/>:
   kind==='circle'?<CircleTrial {...props}/>:
   kind==='reflection'?<ReflectionTrial {...props}/>:
   angle(kind)?<AngleTrial kind={kind} guided={guided} {...props}/>:
   spatial(kind)?<SpatialTrial kind={kind} {...props}/>:<RecallTrial kind={kind} {...props}/>}
  {answer&&<View style={{...row,height:54,gap:8,paddingHorizontal:10,backgroundColor:'#081B32'}}>
    <View style={{flex:1,...center}} accessibilityLiveRegion="polite">
     <T title verbatim color={mint} testID="instinct-score" size={small?19:24}>{answer.score}/100</T>
     {prior!=null&&<T testID="instinct-previous" verbatim color={muted} size={12}>{c[15]} {prior}</T>}
    </View>
    {replay&&<Tap testID="instinct-retry" disabled={!ready} verbatim label={c[2]} style={{...center,borderRadius:12,minHeight:44,paddingHorizontal:9,backgroundColor:blue}} onPress={()=>proceed(true)}>
     <T verbatim size={14} color={white}>{c[2]}</T>
    </Tap>}
    <Tap testID="instinct-next" disabled={!ready} label={next} raised face="gold" verbatim onPress={()=>proceed()} style={{...center,minHeight:44,flex:1}}>
     <T title verbatim color={ink} size={17}>{next}</T>
    </Tap>
  </View>}
 </LinearGradient>
}

export function Instinct({round,locale,finish,exit,progress}:PlayProps<InstinctRound,InstinctMoves>){
 const [tests,put]=useState<unknown[]>([])
 const trial=round.trials[tests.length],last=tests.length+1===round.trials.length
 return <InstrumentPlay key={tests.length} {...{trial,locale,calm:round.calm,back:exit}}
   detail={(tests.length+1)+' / '+round.trials.length} next={strings[locale][last?1:0]}
   advance={move=>{
    const all=[...tests,move]
    if(last)finish({tests:all})
    else{progress?.(all.length);put(all)}
   }}/>
}

const fresh=()=>Math.floor(Math.random()*4294967296)
export function InstinctStudio({locale,history,initial,seed,back,book,keep,nestedBack}:{nestedBack?:React.MutableRefObject<(()=>void)|undefined>,book?:PracticeBook,keep:(book:PracticeBook)=>void,locale:Locale,history:Entry[],initial?:Instrument,seed?:number,back:()=>void}){
 const {w,calm,large}=useScreen(),c=strings[locale]
 const [today,setToday]=useState(false)
 const [trial,choose]=useState<Trial|undefined>(()=>initial?{kind:initial,seed:seed??fresh()}:undefined)
 const [index,restart]=useState(0)
 const [day,stamp]=useState<string>()
 useLayoutEffect(()=>{
  if(!trial||!nestedBack)return
  nestedBack.current=()=>choose(undefined)
  return ()=>{nestedBack.current=undefined}
 },[trial,nestedBack])
 const records=readPracticeBook(book)
 const past=(kind:Instrument)=>{
  const results=records[kind]??[]
  if(today)return results.filter(r=>r.day).map(v=>v.score)
  const solo=results.filter(r=>!r.day).map(v=>v.score)
  return solo.length?solo:recentSkills(history,kind)
 }
 function open(kind:Instrument){
  const date=today?utcDate():undefined
  stamp(date)
  choose({kind,seed:date?soloSeed(kind,date):fresh()})
  restart(n=>n+1)
 }
 if(trial)return <InstrumentPlay key={index} {...{trial,locale,calm}} detail={c[today?4:3]} back={()=>choose(undefined)}
   previous={past(trial.kind)[0]} next={c[today?11:0]}
   replay={()=>restart(n=>n+1)} guided={!today}
   onScored={score=>keep(markPractice(book,trial,score,day))}
   advance={()=>{
    if(today)choose(undefined)
    else open(trial.kind)
   }}/>
 const columns=w>=610?3:2,width=(Math.min(w,820)-28-(columns-1)*10)/columns
 return <View style={{flex:1,backgroundColor:night}} testID="instinct-studio">
  <Heading label="Instinct" back={back} detail={String(instruments.length)}/>
  <View style={{...row,gap:6,paddingHorizontal:14,paddingBottom:4}}>
   {[false,true].map(d=><Tap key={String(d)} testID={d?'instinct-today':'instinct-free'} label={c[d?4:3]} verbatim selected={today===d}
    onPress={()=>setToday(d)} style={{flex:1,minHeight:44,borderRadius:13,...center,backgroundColor:today===d?mint:blue}}>
     <T verbatim title size={17} color={today===d?ink:white}>{c[d?4:3]}</T>
   </Tap>)}
  </View>
  <ScrollView testID="instinct-list" contentContainerStyle={{alignItems:'center',paddingBottom:20}}>
   <T verbatim size={16} color={muted} style={{marginVertical:9}}>{today?utcDate()+' UTC':c[9]}</T>
   <View style={{...row,flexWrap:'wrap',gap:10,width:Math.min(w,820)-28}}>
   {instruments.map((kind,i)=>{
    const values=past(kind),title=instrumentTitle(kind,locale)
    const mark=today?records[kind]?.find(r=>r.day===utcDate()):undefined
    const label=values.length?title+' · '+c[10]+' '+values.slice(0,8).join(', '):title
    return <Tap key={kind} testID={'practice-'+kind} verbatim label={label} onPress={()=>open(kind)}
     style={{width,minHeight:large?116:99,borderRadius:18,borderColor:'#305779',borderWidth:1,backgroundColor:'#143354',padding:9,justifyContent:'space-between',gap:4}}>
     <View style={{...row,justifyContent:'space-between'}}>
      <T verbatim color={mint} size={13}>{String(i+1).padStart(2,'0')}</T>
      <T testID={'practice-best-'+kind} verbatim color={gold} size={13}>{mark?'✓ '+mark.score:values.length?c[5]+' '+Math.max(...values):'›'}</T>
     </View>
     <T title verbatim color={white} size={16}>{title}</T>
     <View style={{...row,gap:3,height:13}}>
       {values.length?values.slice(0,8).reverse().map((score,n)=><View key={n} style={{height:Math.max(2,.13*score),alignSelf:'flex-end',borderRadius:3,backgroundColor:mint,width:10}}/>):
         <View style={{height:2,width:18,backgroundColor:muted}}/>}
     </View>
    </Tap>
   })}
   </View>
  </ScrollView>
 </View>
}

type ReviewProps={round:InstinctRound,moves:InstinctMoves,score:number,history:Entry[],again:()=>void,
 onContinue:()=>void,share:()=>void,train:(kind:Instrument)=>void}
export function SkillReview({round,moves,score,history,again,onContinue,share,train}:ReviewProps){
 const {w,h}=useScreen(),locale=round.locale,c=strings[locale]
 const scores=instinctScores(round,moves)??[]
 const first=history[0],current=first?.edition===round.edition&&first.seed===round.seed&&first.score===score
 const {rows,best,improved}=reviewSkills(scores,current?history.slice(1):history)
 const short=h<510
 return <LinearGradient testID="instinct-review" colors={['#163E61','#0D243F',night]} style={{flex:1}}>
  <Heading label="Instinct" back={onContinue} detail={c[14]}/>
  <ScrollView contentContainerStyle={{alignItems:'center',paddingHorizontal:14,paddingBottom:16,gap:short?5:13,flexGrow:1,justifyContent:'center'}}>
   <View style={{...row,gap:16,justifyContent:'center'}}>
    <T title verbatim color={gold} size={short?32:48} testID="instinct-total">{score}/100</T>
    <T verbatim color={white} size={16}>{c[8]}</T>
   </View>
   {best&&<T verbatim color={mint} size={17}>{c[6]} · {instrumentTitle(best.kind,locale)}</T>}
   {improved&&<T verbatim color={gold} size={15}>{c[7]} · {instrumentTitle(improved.kind,locale)} +{improved.gain}</T>}
   <View style={{width:Math.min(w-28,570),gap:short?5:10}}>
    {rows.map(({kind,score:n,gain})=><Tap key={kind} testID={'train-'+kind} verbatim
      label={instrumentTitle(kind,locale)+' '+n+' / 100 · '+c[3]} onPress={()=>train(kind)}
      style={{minHeight:53,paddingHorizontal:13,paddingVertical:9,borderRadius:15,backgroundColor:blue,gap:6}}>
     <View style={{...row,gap:8,marginBottom:6}}>
      <T verbatim size={16} color={white} style={{flex:1}}>{instrumentTitle(kind,locale)}</T>
      {gain!=null&&<T verbatim size={14} color={gain>0?mint:muted}>{gain>0?'+'+gain:gain===0?'=':gain}</T>}
      <T title verbatim color={gold} size={19}>{n} ›</T>
     </View>
     <View style={{width:'100%',backgroundColor:'#091B33',height:6,borderRadius:3}}>
      <View style={{width:(n+'%') as `${number}%`,backgroundColor:kind===best.kind?gold:mint,height:6,borderRadius:3}}/>
     </View>
    </Tap>)}
   </View>
   <T verbatim size={14} color={muted}>{c[3]} · {c[9]}</T>
  </ScrollView>
  <View style={{...row,gap:7,padding:8}}>
    <Tap testID="instinct-continue" face="blue" verbatim label={c[1]} onPress={onContinue} style={{...center,minHeight:46,flex:1}}>
      <T verbatim color={white} size={15}>{c[1]}</T>
    </Tap>
    <Tap testID="instinct-share" face="blue" label="Share" onPress={share} style={{...center,minHeight:46,flex:1}}>
      <T color={white} size={15}>Share</T>
    </Tap>
    <Tap testID="instinct-again" face="gold" raised label="Play again" onPress={again} style={{...center,minHeight:46,flex:1.22}}>
      <T color={ink} size={15}>Play again</T>
    </Tap>
  </View>
 </LinearGradient>
}
