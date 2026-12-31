import React from 'react'
import {View} from 'react-native'
import type {Save} from '../packages/game-core/progress'
import type {World} from '../packages/game-core/world'
import {ledger,mastery} from '../packages/game-core/achievements'
import {standing,type Standing} from '../packages/game-core/mastery'
import {T,Tap,Pic,row,white,gold} from './ui'
import {pinArt} from './Pin'
import {crewNames} from './campaign'
import {translate} from './words'
import {seasonCopy,rangeText,routeOf} from './SeasonCopy'

export const mint='#7BFFDC',soft='#C2DDF7',honey='#FFDF85',card='#132C4B',raised='#1A3B62',line='#32557D',rim='#DBAC52'
const left={textAlign:'left'} as const
const start={...row,justifyContent:'flex-start'} as const

export function Bar({now,max,label,color=gold}:{now:number,max:number,label:string,color?:string}){
 const value=Math.max(0,Math.min(max,now)),pct=max>0?value/max*100:0
 // react-native-web does not pass the accessibilityValue object on, so the numbers are also given as ARIA.
 return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,now:value,max}}
  aria-valuemin={0} aria-valuenow={value} aria-valuemax={max}
  style={{alignSelf:'stretch',height:8,borderRadius:4,backgroundColor:'#26466A',overflow:'hidden'}}>
  <View style={{width:`${pct}%`,height:8,borderRadius:4,backgroundColor:color}}/>
 </View>
}
export function Pill({label,color=gold}:{label:string,color?:string}){
 return <View style={{paddingHorizontal:9,paddingVertical:2,borderRadius:999,borderWidth:1,borderColor:color+'88',backgroundColor:'#09192F'}}>
  <T verbatim title size={15} color={color}>{label}</T>
 </View>
}
/** Prestige as three marks, filled up to the rank. */
export function Marks({rank,size=11}:{rank:number,size?:number}){
 return <View style={{...start,gap:size*.9,paddingVertical:size*.3,paddingLeft:size*.3}}>
  {[0,1,2].map(i=><View key={i} style={{width:size,height:size,transform:[{rotate:'45deg'}],
   backgroundColor:i<rank?gold:'transparent',borderWidth:1.5,borderColor:i<rank?'#D99400':'#5C7EA3'}}/>)}
 </View>
}
type Alt={label:string,title:string,count:number,target:number,done:boolean}
function Goal({head,dates,title,count,target,state,tone,quiet=false,alt,route,testID}:{head?:string,dates?:string,title:string,count?:number,target:number,state:string,tone:string,quiet?:boolean,alt?:Alt,route?:string,testID?:string}){
 return <View testID={testID} style={{backgroundColor:card,borderRadius:14,borderWidth:1,borderColor:tone===gold?rim:line,padding:11,gap:5,opacity:quiet?.78:1}}>
  <View style={{...row,justifyContent:'space-between',gap:8}}>
   {/* The dates are one piece: a narrow card puts them on a line of their own instead of breaking inside them. */}
   <View style={{flex:1,minWidth:0,flexDirection:'row',flexWrap:'wrap',columnGap:5}}>
    {!!head&&<T verbatim size={15} color={soft} style={left}>{head+(dates?' ·':'')}</T>}
    {!!dates&&<T verbatim size={15} color={soft} lines={1} style={left}>{dates}</T>}
   </View>
   <Pill label={state} color={tone}/>
  </View>
  <T verbatim title size={17} color={white} style={left}>{title}</T>
  {!!route&&<T verbatim testID={testID?testID+'-route':undefined} size={15} color={mint} style={left}>{route}</T>}
  {count!=null&&<View style={{...row,gap:9}}>
   <View style={{flex:1}}><Bar now={count} max={target} label={title} color={tone===mint?mint:gold}/></View>
   <T verbatim size={15} color={white}>{count} / {target}</T>
  </View>}
  {/* The solo twin: the same goal, met by one player's own scores. */}
  {alt&&<View testID={testID?testID+'-solo':undefined} style={{gap:4,marginTop:3,paddingTop:7,borderTopWidth:1,borderTopColor:line}}>
   <T verbatim size={15} color={soft} style={left}>{alt.label}</T>
   <T verbatim title size={16} color={white} style={left}>{alt.title}</T>
   <View style={{...row,gap:9}}>
    <View style={{flex:1}}><Bar now={alt.count} max={alt.target} label={alt.title} color={alt.done?mint:gold}/></View>
    <T verbatim size={15} color={white}>{alt.count} / {alt.target}</T>
   </View>
  </View>}
 </View>
}
/** After tier 40: weekly goals and crew-or-solo goals, their marks and the prestige rank they give. */
export function MasteryTab({save,world,sharedCrew,player,now,go}:{save:Save,world?:World,sharedCrew?:number,player:string,now:number,go:(v:string)=>void}){
 const locale=save.locale,c=seasonCopy[locale]
 // This view alone follows the active shared crew. The personal map selection
 // stays on the save, including when this player has no personal crew.
 const m=mastery(sharedCrew==null?save:{...save,crew:sharedCrew},world,player,now)
 const selectedCrew=sharedCrew??save.crew
 const crewTitle=m.crew&&selectedCrew!=null&&crewNames[selectedCrew]?translate(locale,crewNames[selectedCrew]):undefined
 const weeks=m.list.filter(v=>v.challenge.scope==='week'),crew=m.list.filter(v=>v.challenge.scope==='crew')
 const feat=(v:Standing)=>c.feats[v.challenge.kind](v.challenge.target,v.challenge.min)
 return <View style={{gap:9}}>
  <View testID="mastery-card" style={{backgroundColor:raised,borderRadius:16,borderWidth:1,borderColor:m.open?rim:line,padding:13,gap:7}}>
   <View style={{...start,gap:10}}>
    <Pic name="icons/medal" size={46}/>
    <View style={{flex:1,gap:2}}>
     <T verbatim title size={20} color={white} style={left}>{m.open?m.rank?c.prestige(m.rank):c.noRank:c.mastery}</T>
     {m.open&&<Marks rank={m.rank}/>}
    </View>
   </View>
   {m.open?<>
    <T verbatim size={16} color={honey} style={left}>{c.goals(m.marks,m.list.length)+' · '+(m.next?c.next(m.rank+1,m.next):c.top)}</T>
    <T verbatim size={15} color={soft} style={left}>{c.cosmetic}</T>
   </>:<>
    <T verbatim size={16} color={white} style={left}>{c.locked}</T>
    <Bar now={m.xp} max={m.goal} label={c.mastery}/>
    <T verbatim size={15} color={honey} style={left}>{m.xp+' / '+m.goal+' XP · '+c.counts}</T>
   </>}
  </View>
  <T verbatim title size={17} color={gold} style={{...left,marginTop:3}}>{c.weekGoals}</T>
  {weeks.map(v=><Goal key={v.challenge.id} head={c.week((v.challenge.week??0)+1)} dates={rangeText(v.challenge.from,v.challenge.until,locale)}
   title={feat(v)} count={v.open?v.count:undefined} target={v.challenge.target}
   state={v.done?c.done:v.live?c.live:v.open?c.ended:c.soon} tone={v.done?mint:v.live?gold:soft} quiet={!v.live&&!v.done}/>)}
  <T verbatim title size={17} color={gold} style={{...left,marginTop:3}}>{c.pathGoals}</T>
  <T verbatim size={15} color={soft} style={left}>{c.pathNote}</T>
  {sharedCrew==null&&save.crew==null?<View style={{backgroundColor:card,borderRadius:14,borderWidth:1,borderColor:line,padding:11,gap:8}}>
    <T verbatim size={16} color={white} style={left}>{c.joinCrew}</T>
    <Tap face="blue" label="Crew" testID="mastery-crew" onPress={()=>go('Crew')} style={{minHeight:48,alignSelf:'flex-start',paddingHorizontal:14}}>
     <View style={{...row,gap:7}}><Pic name="icons/crew" size={28}/><T title size={17} color={white}>Crew</T></View>
    </Tap>
   </View>:<T verbatim size={15} color={soft} style={left}>{m.crew?c.shared:c.onMap}</T>}
  {crew.map(v=>{
   // Read again without the recorded marks: what each path shows today, never a guess about the past.
   const seen=standing(v.challenge,save.history,m.crew?world:undefined,player,now,[])
   const twin=v.challenge.solo,solo=seen.solo
   const crewMet=m.crew&&seen.count>=v.challenge.target,route=routeOf(v.done,crewMet,!!solo?.done)
   const alt=twin&&solo?{label:c.orSolo,title:c.feats[twin.kind](twin.target,twin.min),count:solo.count,target:twin.target,done:solo.done}:undefined
   return <Goal key={v.challenge.id} head={crewTitle} testID={'goal-'+v.challenge.kind} title={feat(v)} count={m.crew?seen.count:undefined} target={v.challenge.target}
    state={v.done?c.done:c.seasonLive} tone={v.done?mint:gold} quiet={selectedCrew==null&&!v.done} alt={alt} route={route&&c.route[route]}/>
  })}
 </View>
}
/** Every season with something to show. A finished one keeps what it opened. */
export function SeasonsTab({save,now}:{save:Save,now:number}){
 const locale=save.locale,c=seasonCopy[locale]
 const pages=ledger(save,now)
 return <View style={{gap:9}}>
  <T verbatim size={16} color={white} style={left}>{c.kept}</T>
  {pages.map(p=>{
   const opened=[...p.free,...p.paid].sort((a,b)=>b-a)
   const year=new Date(p.end-1).getUTCFullYear()+(locale==='en'?'':'.')
   return <View key={p.sku} testID={'season-page-'+p.sku} style={{backgroundColor:p.current?raised:card,borderRadius:16,borderWidth:1,borderColor:p.current?rim:line,padding:12,gap:5}}>
    <View style={{...row,justifyContent:'space-between',gap:8}}>
     <T verbatim title size={18} color={white} style={{...left,flex:1}}>{rangeText(p.start,p.end,locale)+' '+year}</T>
     {p.current&&<Pill label={c.now}/>}
    </View>
    <T verbatim size={16} color={honey} style={left}>{c.reach(p.tier,p.xp)}</T>
    <View style={{...start,gap:6}}>
     {p.pass&&<Pic name="icons/crown" size={21}/>}
     <T verbatim size={15} color={p.pass?gold:soft} style={{...left,flexShrink:1}}>{(p.pass?c.pass:c.freeTrack)+' · '+c.opened(opened.length)}</T>
    </View>
    {opened.length>0&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:4}}>
     {opened.slice(0,7).map(id=><Pic key={id} name={pinArt(id)} size={34}/>)}
    </View>}
    {p.current&&p.waiting.length>0&&<T verbatim size={15} color={gold} style={left}>{c.waiting(p.waiting.length)}</T>}
    {p.marks.length>0&&<T verbatim size={15} color={mint} style={left}>{c.goalsDone(p.marks.length)+(p.rank?' · '+c.prestige(p.rank):'')}</T>}
   </View>
  })}
  {pages.length<2&&<T verbatim size={15} color={soft} style={left}>{c.first}</T>}
 </View>
}
