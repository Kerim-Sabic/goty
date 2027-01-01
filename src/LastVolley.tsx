import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Platform,ScrollView,View} from 'react-native'
import {Back,navy} from './Chrome'
import {Battlefield,Challenge,IMPACT,RELEASE,siegeWords} from './Siege'
import {CastingFace,Pic,Screen,T,Tap,center,gold,ink,row,spread,useScreen,white} from './ui'
import type {Locale} from '../packages/game-core/common'
import {actions,RELOAD_MS,SIEGE_MS,type SiegeAction,type SiegeEvent,type SiegeState} from '../packages/game-core/siege'
import {playVolley,scoutVolley,startVolley,volleyCost,volleyReview,type VolleyIndex,type VolleyReview} from '../packages/game-core/lastVolley'

const bs={
 title:'Zadnji plotun',drill:'Vježba 5 na 5',rule:'Bez žurbe i nagrada. Sačuvaj više zida od rivala.',
 forecast:'Bez tvog poteza',threat:'Udar na tvoj zid',window:'Štit rivala bez tvog poteza',
 reload:'Punjenje',retry:'Ponovi',next:'Dalje',previous:'Prije',late:'Prekasno',saved:'Tvoj štit je zaustavio hitac',
 explain:'Isti napad, novi izbor.',hit:'Šteta',miss:'Tvoj zid',shield:'Štit je već tu',
}
const words: Record<Locale,typeof bs>={
 en:{
   title:'Last volley',drill:'5v5 practice',rule:'Untimed, no rewards. Keep more wall health than your rival.',
   forecast:'Without your shot',threat:'Incoming hit',window:'Rival shield if you wait',
   reload:'Reload',retry:'Rewind',next:'Next',previous:'Before',late:'Too late',saved:'Your shield stopped the shot',
   explain:'Same battle. Try a different move.',hit:'Damage',miss:'Your wall',shield:'Already shielded',
 },
 bs,hr:{...bs,window:'Štit protivnika bez tvog poteza'},
 sr:{
   title:'Задњи плотун',drill:'Вежба 5 на 5',rule:'Без журбе и награда. Сачувај више зида од ривала.',
   forecast:'Без твог потеза',threat:'Удар на твој зид',window:'Штит ривала без твог потеза',
   reload:'Пуњење',retry:'Понови',next:'Даље',previous:'Пре',late:'Прекасно',saved:'Твој штит је зауставио хитац',
   explain:'Исти напад, нови избор.',hit:'Штета',miss:'Твој зид',shield:'Штит је већ ту',
 }
}
export const volleyTitle=(locale:Locale)=>words[locale].title
export const volleyRule=(locale:Locale)=>words[locale].rule
const mint='#89F8DF',pale='#D3E7FF',red='#FFA69C'
const decimal=(ms:number,locale:Locale)=>String(Math.round(ms/10)/100).replace('.',locale==='en'?'.':',')
const seconds=(ms:number,locale:Locale)=>decimal(ms,locale)+'\u00a0s'
const score=(hp:readonly number[])=>hp.join(' – ')
type Props={locale:Locale,exit:()=>void}
type Scene={index:VolleyIndex,game:SiegeState,previous?:VolleyReview,origin?:SiegeState}

// Project only the player's shot and its direct counter onto the two
// catapults. The rehearsal has already resolved all ten players' moves.
function Exchange({game,origin,height,done}:{game:SiegeState,origin:SiegeState,height:number,done:()=>void}){
 const {tap}=useScreen()
 const [age,frame]=useState(0)
 const callback=useRef(done)
 callback.current=done
 const {events,shot,block}=useMemo(()=>{
   const shot=game.events.find(e=>e.at>origin.at&&e.seat===0)
   const block=shot?.result==='shield'&&!shieldBefore(origin,game,shot)?game.events.find(e=>e.at>=shot.at&&e.target===0&&e.result==='blocked'):undefined
   const events=shot?[{...shot,at:0}]:[]
   if(block)events.push({...block,at:160})
   return {events,shot,block}
 },[game,origin])
 useEffect(()=>{
   let handle=0,release=false,impact=false
   const start=performance.now(),shield=shot?.result==='shield',offset=block?160:0
   if(shield)tap('shield')
   const tick=()=>{
     const ms=performance.now()-start
     if(ms>IMPACT+offset+360){callback.current();return}
     if((!shield||block)&&!impact&&ms>=IMPACT+offset){
       impact=true
       tap(block||shot?.result==='blocked'?'shield':shot?.result==='hit'?'wall-hit':'miss')
     }else if((!shield||block)&&!release&&!impact&&ms>=RELEASE+offset){
       release=true;tap('catapult-fires')
     }
     frame(ms)
     handle=requestAnimationFrame(tick)
   }
   handle=requestAnimationFrame(tick)
   return ()=>cancelAnimationFrame(handle)
 },[shot,block,tap])
 return <Battlefield state={{...game,events}} height={height} now={age}/>
}

// A second shield cannot stack with one already on the wall.
function shieldBefore(cut:SiegeState,game:SiegeState,shot:SiegeEvent){
 let up=cut.shields[0]
 for(const e of game.events){
   if(e.id>=shot.id)break
   if(e.at<=cut.at||e.target!==0)continue
   if(e.result==='blocked')up=false
   if(e.result==='shield')up=true
 }
 return up
}
export function LastVolley({locale,exit}:Props){
 const screen=useScreen(),{w,h,large,calm,reduced,tap}=screen
 const [scene,set]=useState<Scene>(()=>({index:0,game:startVolley(0)}))
 const {game,index,previous,origin}=scene
 const player=game.players[0],round=!game.ended&&player.round
 const c=siegeWords[locale],d=words[locale]
 const review=useMemo(()=>volleyReview(game),[game])
 const wide=w>=550&&h<530
 const slim=wide||h<680
 const fieldW=wide?Math.min(Math.round(w*.42),w-316):w,controlsW=w-(wide?fieldW:0)
 const fieldH=wide?Math.max(96,h-89):Math.max(60,Math.round(Math.min(w*.69,h*.36,h-(slim?363:424))))
 const cut=useMemo(()=>startVolley(index),[index])
 const scout=useMemo(()=>scoutVolley(index),[index])
 const forecast=scout.kind==='threat'?d.threat+' −'+scout.damage+' · '+seconds(scout.time,locale):
   scout.kind==='window'?d.window+' · '+decimal(scout.from,locale)+'–'+seconds(scout.to,locale):
   d.forecast+' · '+score(scout.hp)
 const last=game.events.filter(e=>e.at>cut.at&&e.seat===0).at(-1)
 const busy=!!origin&&!calm&&!reduced
 const current=useRef(scene)
 const change=(next:Scene)=>{
   if(scene!==current.current)return
   current.current=next;set(next)
 }
 useEffect(()=>{
   if(origin&&!busy)change({...scene,origin:undefined})
 },[busy,origin])
 function choose(action:SiegeAction){
   if(round||review||origin||current.current!==scene)return
   const next=playVolley(game,{type:'choose',seq:player.seq,action})
   if(next===game)return
   tap(next.ended?'miss':'catapult-loads')
   change({...scene,game:next})
 }
 function answer(value:number|number[]){
   if(!round||current.current!==scene)return
   const next=playVolley(game,{type:'answer',seq:player.seq,value})
   if(next===game)return
   const shot=next.events.find(e=>e.at>game.at&&e.seat===0)
   if(calm||reduced||!shot){
     tap(!shot||shot.result==='miss'?'miss':shot.result==='hit'?'wall-hit':'shield')
     change({...scene,game:next})
   }else change({...scene,game:next,origin:game})
 }
 useEffect(()=>{
   if(Platform.OS!=='web')return
   const key=(e:KeyboardEvent)=>{
     if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
     if(e.repeat&&(e.key==='Enter'||e.key===' ')){e.preventDefault();return}
     if(e.repeat)return
     if(e.key==='Escape'){e.preventDefault();exit();return}
     if(!origin&&!round&&!review&&/^[123]$/.test(e.key)){
       e.preventDefault();choose(actions[Number(e.key)-1])
     }
   }
   window.addEventListener('keydown',key,true)
   return ()=>window.removeEventListener('keydown',key,true)
 },[scene,exit])
 const header=origin??game
 const health=(i:0|1)=><View style={{flex:1,...row,gap:4}}>
   {header.shields[i]&&<Pic name="siege/shield" size={19}/>}
   <T title size={slim?16:20} color={i?pale:'#FFC1AD'} lines={1} style={{flexShrink:1}}>{i?c.foe:c.squad}</T>
   <T testID={'volley-wall-'+i} title size={slim?19:23} color={white}>{header.hp[i]}</T>
 </View>
 const board=<View style={{width:fieldW}}>
   <View style={{...spread,height:slim?44:58,paddingHorizontal:5}}>
     <Back onPress={exit} testID="volley-back"/>
     <T title size={wide?16:slim?21:25} color={white} style={{flexShrink:1}}>{d.title}</T>
     <T testID="volley-stage" title size={17} color={gold} style={{width:42}}>{index+1+'/3'}</T>
   </View>
   <View style={{...spread,height:slim?42:52,backgroundColor:'#102949'}}>
     {health(0)}
     <T title size={wide?16:20} testID="volley-time" color={gold}>{seconds(SIEGE_MS-header.at,locale)}</T>
     {health(1)}
   </View>
   <Screen.Provider value={{...screen,w:fieldW}}>
     {origin&&busy?<Exchange game={game} height={fieldH} origin={origin} done={()=>change({...scene,origin:undefined})}/>:
       <Battlefield state={game} height={fieldH} now={game.at} sinceId={game.events.at(-1)?.id}/>}
   </Screen.Provider>
 </View>

 const result=(e:SiegeEvent)=>e.result==='shield'?shieldBefore(cut,game,e)?d.shield:c.guarded:
   e.result==='blocked'?c.blocked:e.result==='hit'?c.hit+' −'+e.damage:c.miss+' · '+d.miss+' −'+e.damage
 const label=(a:SiegeAction)=>c[a]+' · '+seconds(volleyCost(a),locale)
 const until=SIEGE_MS-game.at
 const choices=<View style={{flex:1,justifyContent:'space-evenly',paddingHorizontal:slim?7:14,gap:4}}>
   <T title color={mint} size={slim?16:21}>{last?c[last.action]+' · '+result(last):d.drill}</T>
   <T testID="volley-scout" size={slim?15:18} color={white}>{last?c.load:forecast}</T>
   <View style={{...row,gap:6}}>
     {actions.map((action,i)=>{
       const late=volleyCost(action)>=until
       const purpose=i===2?c.block:d.hit+' '+((i===0?1:3)+Number(player.streak===3))
       return <Tap key={action} quiet label={[label(action),purpose,late?d.late:''].filter(Boolean).join(', ')}
         testID={'volley-'+action} style={{flex:1}} onPress={()=>choose(action)}>
         <View style={{...center,paddingTop:slim?6:11,paddingBottom:slim?14:19}}>
           <CastingFace name="stone-bone"/>
           <Pic name={'siege/'+action} size={slim?36:Math.min(74,w*.16)}/>
           <T title size={slim?17:20}>{c[action]}</T>
           <T size={15} color={late?'#922121':ink} title>{seconds(volleyCost(action),locale)}</T>
           <T size={15} color={late?'#922121':'#543110'}>{late?d.late:purpose}</T>
         </View>
       </Tap>
     })}
   </View>
   <T size={15} color={pale}>{d.reload+' · '+seconds(RELOAD_MS,locale)}</T>
 </View>
 const rewind=(r:VolleyReview)=>change({game:startVolley(index),index,previous:r})
 const next=()=>{
   const n=((index+1)%3) as VolleyIndex
   change({game:startVolley(n),index:n})
 }
 const report=review&&<View testID="volley-review" style={{flex:1,paddingHorizontal:10,paddingBottom:6}}>
   <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',gap:5,paddingVertical:4}}>
     <View accessibilityLiveRegion="polite" style={{...row,gap:12}}>
       <T title size={slim?21:27} color={review.outcome==='win'?mint:review.outcome==='loss'?red:gold}>{c[review.outcome]}</T>
       <T title size={slim?21:27} color={white} testID="volley-hp">{score(review.hp)}</T>
     </View>
     {review.shots.map(e=><View key={e.id} style={{...row,gap:7}}>
       <Pic name={'siege/'+e.action} size={27}/>
       <T color={white} style={{flexShrink:1}} size={slim?15:17}>{c[e.action]+' · '+result(e)}</T>
     </View>)}
     {review.blocks.map(e=><T key={e.id} title size={15} color={mint}>{d.saved+' · '+c[e.action]}</T>)}
     {review.late&&<T title color={red} size={16}>{c[review.late]+' · '+d.late+' · '+seconds(volleyCost(review.late),locale)}</T>}
     {previous?<View style={{...row,padding:6,gap:9,borderRadius:12,backgroundColor:'#19375C'}}>
       <T size={15} color={pale} style={{flexShrink:1}}>{d.previous+' · '+[...previous.shots.map(e=>c[e.action]),...(previous.late?[c[previous.late]]:[])].join(' → ')}</T>
       <T testID="volley-previous" title size={16} color={white}>{score(previous.hp)}</T>
     </View>:<T size={15} color={pale}>{d.explain}</T>}
   </ScrollView>
   <View style={{...row,gap:8}}>
     <Tap raised testID="volley-retry" feedback="primary" label={d.retry} style={{flex:1,minHeight:52}} onPress={()=>rewind(review)}>
       <T title size={18}>{d.retry}</T>
     </Tap>
     <Tap face="blue" testID="volley-next" label={d.next} style={{flex:1,minHeight:52}} onPress={next}>
       <T title color={white} size={18}>{d.next+' ›'}</T>
     </Tap>
   </View>
 </View>
 return <View testID="volley-practice" style={{flex:1,backgroundColor:navy,flexDirection:wide?'row':'column'}}>
   {board}
   <Screen.Provider value={{...screen,w:controlsW}}>
     <View style={{flex:1,backgroundColor:navy}}>
       {busy?<View style={{flex:1,...center}}><Pic name={'siege/'+last?.action} size={66}/></View>:
         report|| (round?<Challenge key={index+'-'+player.seq} drill practice c={c} round={round} connected={false}
           compact={slim||h<750||large} late={false} elapsed={0} answer={answer}/>:choices)}
     </View>
   </Screen.Provider>
 </View>
}
