import {compareEdition} from '../packages/game-core/compareEdition'
import {linkEdition} from '../packages/game-core/linkEdition'
import {wordEdition} from '../packages/game-core/wordEdition'
import {canCoachLine} from '../packages/game-core/lineCoach'
import {atlasRegions,atlasEdition} from '../packages/game-core/atlasEdition'
import {instinct} from '../packages/game-core/instinct'
import {Instinct} from './Instinct'
import {playableEdition} from '../packages/game-core/currentPlay'
import {editionParam,type PlayEdition} from '../packages/game-core/playEdition'
import {dealDiscovery,discovery} from '../packages/game-core/rare'
import React,{useEffect,useRef,useState} from 'react'
import {Image,Platform,View} from 'react-native'
import {Asset} from 'expo-asset'
import {ids,dailySeed,type GameId,type Difficulty,type Mode,type Locale,type Plugin} from '../packages/game-core/common'
import {dealNobody,nobody} from '../packages/game-core/nobody'
import {playableDaily} from '../packages/game-core/dailyRevision'
import {lockpick} from '../packages/game-core/lockpick'
import {Lockpick} from './Lockpick'
import {touchdown} from '../packages/game-core/touchdown'
import {Touchdown} from './Touchdown'
import {top} from '../packages/game-core/top'
import {Top} from './Top'
import {isLassoBoard,lassoBoard,matchesLassoBoard} from '../packages/game-core/lassoReceipt'
import {lasso} from '../packages/game-core/lasso'
import {Lasso} from './Lasso'
import {line} from '../packages/game-core/line'
import {Line} from './Line'
import {perfect} from '../packages/game-core/perfect'
import {scale,newComparison,chain} from '../packages/game-core/scale'
import type {PlayProps} from './play'
import {Nobody} from './Nobody'
import {Perfect} from './Perfect'
import {dealScale,resolveScale,pluginForScale,type ScaleRev} from '../packages/game-core/scaleRevision'
import {scalePractice,usesScalePractice,parseScaleRevision} from '../packages/game-core/scalePresentation'
import {ScaleView} from './ScaleView'
import {warmSpecimen} from './ScaleArt'
import {Tap,T,CTA,useScreen,center,ink,white,gold} from './ui'
import {Tally} from './Motion'
import {fx} from './sound'
import {art} from './art'
import {translate} from './words'

export const titles:Record<GameId,string>={scale:'To Scale',nobody:'Nobody Said That',lockpick:'Lockpick',line:'One Line',touchdown:'Touchdown',perfect:'Perfect',top:'Top That',lasso:'Lasso'}
export type Ticket={edition?:PlayEdition,lassoBoard?:string,issuedAt?:number,expiresAt?:number,incompatible?:boolean,dailyRev?:'almanac-1',scaleRev?:ScaleRev,key?:string,kind?:import('../server/contract').Ticket['kind'],duel?:string,archive?:boolean,day?:string,snapshot?:import('../packages/game-core/nobody').NobodySnapshot,id:GameId,mode:Mode,seed:number,difficulty:Difficulty,locale:Locale,variant?:string,target?:number,hex?:number,challenge?:boolean,visit?:boolean}
type Match={game:Plugin<any,any>,Screen:React.ComponentType<PlayProps<any,any>>}
export const games:Partial<Record<GameId,Match>>={
 touchdown:{game:touchdown,Screen:Touchdown},
 top:{game:top,Screen:Top},
 lasso:{game:lasso,Screen:Lasso},
 line:{game:line,Screen:Line},
 lockpick:{game:lockpick,Screen:Lockpick},
 nobody:{game:nobody,Screen:Nobody},
 perfect:{game:perfect,Screen:Perfect},
 scale:{game:scale,Screen:props=><ScaleView round={props.round} target={props.target} exit={props.exit} finish={guess=>props.finish({guess})}/>}
}
export function parseTicket(query:URLSearchParams):Ticket|undefined{
 const id=query.get('game') as GameId
 if(!ids.includes(id)||!games[id])return
 const value=<V extends string>(key:string,options:V[],fallback:V)=>options.find(s=>s===query.get(key))??fallback
 const seed=Number(query.get('seed')??25)>>>0
 const date=query.get('day')
 const day=query.get('mode')==='daily'&&date&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&dailySeed(id,date)===seed?date:undefined
 const scaleRev=parseScaleRevision(query)
 const parsed:Ticket={id,seed,day,scaleRev,...(query.has('scaleRev')&&!scaleRev?{incompatible:true}:{}),
  difficulty:value('difficulty',['easy','medium','hard'],'easy'),
  mode:value('mode',['daily','endless','duel','war'],'endless'),
  locale:value('locale',['en','bs','hr','sr'],'en'),
  variant:query.get('variant')||undefined,challenge:true}
 if(query.has('edition')){
    const edition=editionParam(id,query.get('edition'))
    const t={...parsed,edition}
    if(!edition||['edition','game','seed','mode','locale','difficulty'].some(k=>query.getAll(k).length!==1)||
       query.has('dailyRev')||query.has('scaleRev')||query.getAll('day').length>1||query.getAll('variant').length>1||
       query.get('seed')!==String(seed)||t.mode!==query.get('mode')||t.locale!==query.get('locale')||
       t.difficulty!==query.get('difficulty')||!playableEdition(t))return {...parsed,incompatible:true}
    return t
 }
 if(!query.has('dailyRev'))return parsed
 const stamped={...parsed,dailyRev:'almanac-1' as const}
 const keys=['game','seed','day','mode','difficulty','dailyRev']
 if(query.get('dailyRev')!=='almanac-1'||keys.some(k=>query.getAll(k).length!==1)||
   !Number.isSafeInteger(Number(query.get('seed')))||String(seed)!==query.get('seed')||
   query.getAll('variant').length>1||query.has('scaleRev')||!playableDaily(stamped))return {...parsed,incompatible:true}
 return stamped
}
// A link can pin a preview craft. Only offer repeatable gameplay variants to
// authenticated sessions. A completed size chain returns to the full pool.
export function replayVariant(id:GameId,variant?:string){
 if(!variant)return
 if(id==='nobody'&&variant==='day'||id==='lockpick'&&variant==='four')return variant
 if(id==='touchdown'&&atlasRegions.some(x=>x===variant))return variant
 if(id==='line'&&/^(5x5|6x6|7x7)$/.test(variant))return variant
 if(id==='perfect'&&(variant==='range-1-calm'||variant==='range-2-calm'))return 'calm'
 if(variant==='calm'&&['line','lasso','perfect'].includes(id))return variant
}
function revisedGame(t:Ticket):Plugin<any,any>|undefined{
 if(t.edition==='links-1')return linkEdition
 if(t.edition==='compare-1')return compareEdition
 if(t.edition==='words-1')return wordEdition
 if(t.edition==='atlas-1')return atlasEdition
 if(t.edition==='instinct-1')return instinct
 if(t.edition==='discovery-1')return discovery
}
export function generateRound(ticket:Ticket){
 const {id,seed,difficulty,locale,mode,variant}=ticket
 if(ticket.lassoBoard!==undefined&&(id!=='lasso'||!isLassoBoard(ticket.lassoBoard)))return
 if(!playableDaily(ticket)||!playableEdition(ticket)||ticket.incompatible)return
 if(ticket.edition==='compare-1')return compareEdition.generate(seed,difficulty,locale,mode)
 if(ticket.edition==='words-1')return wordEdition.generate(seed,difficulty,locale,mode,variant,ticket.day)
 if(ticket.edition==='atlas-1')return atlasEdition.generate(seed,difficulty,locale,mode,variant)
 if(ticket.edition==='instinct-1')return instinct.generate(seed,difficulty,locale,mode,variant)
 if(ticket.edition==='discovery-1')return dealDiscovery(ticket,ticket.snapshot)
 if(ticket.scaleRev!=null)return dealScale(ticket)
 if(usesScalePractice(ticket))return scalePractice.generate(seed,difficulty,locale,mode)
 if(id==='scale'&&variant&&/^step-[0-6]$/.test(variant))return newComparison(+variant.slice(-1),seed,difficulty,mode)
 if(id==='nobody')return dealNobody(ticket,ticket.snapshot)
 if(id==='lasso'){
   const round=(ticket.edition==='links-1'?linkEdition:lasso).generate(seed,difficulty,locale,mode,variant)
   return ticket.lassoBoard===undefined||ticket.lassoBoard===lassoBoard(round)?round:undefined
 }
 if(id==='line')return line.generate(seed,difficulty,locale,mode,variant)
 if(id==='lockpick')return lockpick.generate(seed,difficulty,locale,mode,variant)
 if(id==='perfect')return perfect.generate(seed,difficulty,locale,mode,variant as any)
 return games[id]!.game.generate(seed,difficulty,locale,mode)
}
// Rebuild from the exact issued ticket. Never trust a cached score or
// reconstruct a paid or ranked action from a URL.
export function resumeSubmission({ticket,moves,elapsedMs}:import('./finishQueue').Unconfirmed):Finished|undefined{
 try{
   const round=generateRound(ticket)
   if(ticket.id==='lasso'&&(!round||!matchesLassoBoard(round,ticket.lassoBoard,(moves as {board?:unknown})?.board)))return
   const game=revisedGame(ticket)??(ticket.scaleRev?pluginForScale(ticket):games[ticket.id]!.game)
   if(round&&game.validate({round,moves,elapsedMs}))return {ticket,moves,elapsedMs,round,score:0}
 }catch{}
}
export type Finished={score:number,elapsedMs:number,round:any,moves:any,ticket:Ticket,captured?:boolean,newCards?:number}
function SightScale(props:PlayProps<any,{guess:number}>){
 return <ScaleView practice round={props.round} target={props.target} exit={props.exit} finish={guess=>props.finish({guess})}/>
}
// A replay can draw different props from the first board. Fill the web
// image cache while playing, without holding decoded atlases or blocking input.
const cached=new Set<string>()
const replayArt={scale:chain.map(piece=>'scale/'+piece.id),
 perfect:['games/slate','games/chalk','games/stopwatch']}
function warmReplay(id:GameId){
 if(Platform.OS!=='web'||(id!=='scale'&&id!=='perfect'))return
 const queue=replayArt[id].filter(name=>art[name]&&!cached.has(name))
 let stopped=false
 async function next(){
  while(!stopped&&queue.length){
   const name=queue.shift()!
   if(cached.has(name))continue
   cached.add(name)
   try{
    if(id==='scale')await warmSpecimen(name)
    else if(await Image.prefetch(Asset.fromModule(art[name]).uri))continue
   }catch{/* A later round can try again. */}
   cached.delete(name)
  }
 }
 const frame=requestAnimationFrame(()=>{void next();void next();void next()})
 return ()=>{stopped=true;cancelAnimationFrame(frame)}
}

export function PlaySession({ticket,exit,complete,report,progress}:{progress?:(count:number)=>void,ticket:Ticket,exit:()=>void,complete:(result:Finished)=>void,report?:(prompt:string,text:string)=>void}){
 const [started]=useState(Date.now)
 useEffect(()=>{
  if(!ticket.edition&&ticket.mode==='endless'&&!ticket.archive&&!ticket.visit)return warmReplay(ticket.id)
 },[ticket.mode,ticket.archive,ticket.visit,ticket.id])
 const [round]=useState(()=>{
   if(ticket.incompatible||!resolveScale(ticket).ok)return
   try{return generateRound(ticket)}catch(error){
     // Refuse a damaged or incompatible calendar snapshot before play.
     if(ticket.edition||ticket.dailyRev||ticket.lassoBoard)return
     throw error
   }
 })
 const locked=useRef(false)
 const {game:legacy,Screen:original}=games[ticket.id]!
 const sight=!!round&&ticket.id==='scale'&&ticket.scaleRev!=null
 const practice=sight||usesScalePractice(ticket)
 const Screen=ticket.edition==='instinct-1'?Instinct:practice?SightScale:original
 const game=revisedGame(ticket)??(sight?pluginForScale(ticket):practice?scalePractice:legacy)
 const [error,fail]=useState(false)
 function finish(moves:any){
  if(locked.current)return
  locked.current=true
  const input={moves,round,elapsedMs:Date.now()-started}
  if(!game.validate(input)){fail(true);return}
  complete({...input,ticket,score:game.score(input)})
 }
 if(!round)return <View testID="unsupported-round" style={{...center,flex:1,padding:20,gap:19}}>
   <T verbatim title color={white} size={24}>{translate(ticket.locale,'Update Witlands to reconnect')}</T>
   <CTA label={translate(ticket.locale,'Back')} onPress={exit}/>
 </View>
 if(error)return <View style={{...center,flex:1,padding:20,gap:19}}><T verbatim title color={white} size={24}>{translate(ticket.locale,'Round rejected')}</T><CTA label={translate(ticket.locale,'Return')} onPress={exit}/></View>
 // React reserves key. Resolve local practice eligibility on the intact
 // ticket before spreading props, including the absence of a server key.
 const localEncore=ticket.id==='nobody'&&ticket.mode==='endless'&&ticket.key===undefined&&
   !ticket.challenge&&!ticket.visit&&!ticket.archive&&!ticket.kind&&!ticket.duel&&ticket.target===undefined&&
   ticket.hex===undefined&&!ticket.snapshot&&ticket.issuedAt===undefined&&ticket.expiresAt===undefined
 return <Screen {...ticket} {...(ticket.id==='line'?{localCoach:canCoachLine(ticket)}:{})} {...(ticket.id==='nobody'?{localEncore}:{})} round={round} startedAt={started} finish={finish} progress={progress} report={report} exit={exit}/>
}
