import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Platform,Pressable,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {along,type TouchdownMoves} from '../packages/game-core/touchdown'
import {startFlight,reviewFlight,nextFlight,retryFlight,type FlightChoice,type FlightReview} from '../packages/game-core/nextFlight'
import type {Locale} from '../packages/game-core/common'
import cities from '../content/touchdown/places.json'
import {Earth} from './Touchdown'
import {useGlobeImages} from './globeTextures'
import {Back} from './Chrome'
import {T,Tap,center,fill,gold,ink,row,spread,useScreen,white} from './ui'

const terms={
 en:{title:'Next flight',from:'From',pick:'Which pin is your destination?',yes:'Correct',answer:'Answer',again:'Retry',next:'Fly on',restart:'New trip',north:'N',unit:'km',ready:'Loading the globe…',fail:'Globe unavailable',heading:'Initial bearing',chosen:'Your choice'},
 bs:{title:'Sljedeći let',from:'Polazak',pick:'Koja oznaka pokazuje odredište?',yes:'Tačno',answer:'Odgovor',again:'Opet',next:'Dalje',restart:'Novi put',north:'S',unit:'km',ready:'Učitavanje globusa…',fail:'Globus nije dostupan',heading:'Početni smjer',chosen:'Tvoj izbor'},
 hr:{title:'Sljedeći let',from:'Polazak',pick:'Koja oznaka pokazuje odredište?',yes:'Točno',answer:'Odgovor',again:'Ponovi',next:'Dalje',restart:'Novi put',north:'S',unit:'km',ready:'Učitavanje globusa…',fail:'Globus nije dostupan',heading:'Početni smjer',chosen:'Tvoj izbor'},
 sr:{title:'Следећи лет',from:'Полазак',pick:'Која ознака показује одредиште?',yes:'Тачно',answer:'Одговор',again:'Опет',next:'Даље',restart:'Нови пут',north:'С',unit:'км',ready:'Учитавање глобуса…',fail:'Глобус није доступан',heading:'Почетни смер',chosen:'Твој избор'},
}
const StarField=React.memo(({width,height}:{width:number,height:number})=><View style={fill} pointerEvents="none">
  {Array.from({length:64},(_,i)=>{
    const d=i%9?1.5:2.5
    return <View key={i} style={{position:'absolute',left:width*((i*127+41)%173/173),top:height*((i*i*17+37)%199/199),
      width:d,height:d,borderRadius:d,backgroundColor:i%5?white:'#ffdda4',opacity:i%4?.35:.8}}/>
  })}
</View>)

const keys=['a','b'] as const
const both=[0,1] as const
const mint='#83F2DC',pale='#c9def7',sky='#081c36'

function Wing({flip=false}:{flip?:boolean}){
 return <View pointerEvents="none" style={{gap:3,alignItems:'flex-end',transform:[{scaleX:flip?-1:1}]}}>
   {[21,15,9].map((width,i)=><View key={i} style={{height:3,width,borderRadius:2,backgroundColor:'#b3d1ee',opacity:1-i*.23}}/>)}
 </View>
}

export function NextFlight({seed,locale,origin,onExit}:{seed:number,locale:Locale,origin?:string,onExit:()=>void}){
 const c=terms[locale],letters=locale==='sr'?'АБ':'AB'
 const {w,h,large,calm,reduced,tap}=useScreen()
 const {map,overview,failed,retry}=useGlobeImages()
 const current=useRef(seed)
 // An old atlas entry may have disappeared from the current city list.
 const [leg,setLeg]=useState(()=>startFlight(seed,locale,cities.find(x=>x.qid===origin)?.qid))
 const [review,setReview]=useState<FlightReview|null>(null)
 const [route,line]=useState(0)
 const [departure,lift]=useState<TouchdownMoves|null>(null)
 const [crossing,move]=useState(0)
 const sounded=useRef<FlightReview|null>(null)
 const committed=useRef(false),guard=useRef(0),returnTo=useRef('')
 const still=calm||reduced
 const wide=w>=550&&h<530
 const small=h<670
 const tight=wide&&h<300
 const panel=wide?Math.min(420,Math.max(298,Math.round(w*.5))):w
 const size=wide?w-panel:w
 const stage=wide?h:h-(small?282:320)
 const x=size/2,y=stage/2
 const radius=Math.floor(Math.min(x-13,y-10,285))
 const dot=Math.round(Math.max(19,Math.min(34,radius*.223)))
 const ready=!!map&&!!overview
 const travelling=!!departure&&!still
 const camera=departure&&travelling?along(departure,leg.origin,crossing):leg.origin
 const keyboard=()=>Platform.OS==='web'&&!!document.activeElement?.matches(':focus-visible')
 function choose(i:FlightChoice,focus=keyboard()){
   if(!ready||travelling||committed.current||performance.now()<guard.current)return
   committed.current=true
   guard.current=performance.now()+290
   const answer=reviewFlight(leg,i)
   if(focus)returnTo.current='flight-next'
   setReview(answer)
   tap('pin-lands')
 }
 function advance(repeat:boolean){
   if(!review||!committed.current||performance.now()<guard.current)return
   const next=repeat?retryFlight(review):nextFlight(review)
   tap(repeat?'key-review':'key-primary')
   if(keyboard())returnTo.current='flight-a'
   guard.current=performance.now()+200
   committed.current=false
   if(next&&!repeat&&!still){lift(leg.origin);move(0)}
   setLeg(next??startFlight(++current.current,locale))
   setReview(null)
   line(0)
 }
 useLayoutEffect(()=>{
   if(Platform.OS!=='web'||travelling||!returnTo.current)return
   document.querySelector<HTMLElement>('[data-testid="'+returnTo.current+'"]')?.focus({preventScroll:true})
   returnTo.current=''
 },[review,travelling])
 useEffect(()=>{
   if(!departure)return
   if(still){lift(null);return}
   // Rotate along the same great circle as the marked route. Pull away
   // slightly over the middle of the crossing, then settle at the new city.
   const start=performance.now()
   let id=0
   const step=()=>{
     const t=Math.max(0,Math.min(1,(performance.now()-start)/510))
     if(t===1){lift(null);return}
     move(t*t*(3-2*t))
     id=requestAnimationFrame(step)
   }
   id=requestAnimationFrame(step)
   return ()=>cancelAnimationFrame(id)
 },[departure,still])
 useEffect(()=>{
   if(!review||still||sounded.current===review)return
   const start=performance.now()
   let id=0
   const tick=()=>{
     const t=Math.max(0,Math.min(1,(performance.now()-start-80)/420))
     line(1-(1-t)**2)
     if(t<1)id=requestAnimationFrame(tick)
     else{
       sounded.current=review
       if(performance.now()-start<650)tap('distance-line')
     }
   }
   id=requestAnimationFrame(tick)
   return ()=>cancelAnimationFrame(id)
 },[review,still])
 useEffect(()=>{
   if(Platform.OS!=='web')return
   const key=(e:KeyboardEvent)=>{
     if(e.defaultPrevented||e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return
     const k=e.key.toLowerCase()
     if(k==='escape'){e.preventDefault();if(!e.repeat){tap('key-dismiss');onExit()};return}
     const i=/^[aа1]$/.test(k)?0:/^[bб2]$/.test(k)?1:null
     if(i==null||review||!ready||travelling)return
     e.preventDefault()
     if(!e.repeat)choose(i,true)
   }
   window.addEventListener('keydown',key)
   return ()=>window.removeEventListener('keydown',key)
 })
 const pins=both.map(i=>({x:x+leg.markers[i].x*radius,y:y+leg.markers[i].y*radius}))
 // Two 44px squares can intersect even when their centers are farther
 // apart. Move only the touch rectangles along the larger separation.
 const axis=Math.abs(pins[1].x-pins[0].x)>Math.abs(pins[1].y-pins[0].y)?'x':'y'
 const delta=pins[1][axis]-pins[0][axis]
 const inset=Math.sign(delta)*Math.max(0,45-Math.abs(delta))/2
 const badge=(i:FlightChoice,d:number)=>{
   const goal=review?.correct===i,miss=review?.choice===i&&!goal
   return <View pointerEvents="none" style={{...center,width:d,height:d,borderRadius:d/2,
     backgroundColor:goal?mint:miss?'#ffb89d':review?'#bed1eb':'#ffe28f',
     borderWidth:2,borderColor:'#12263f',boxShadow:'0 2px 3px #02102688'}}>
      <T verbatim title size={15} style={{fontSize:Math.max(14,d*.59),lineHeight:d-3}}>{letters[i]}</T>
   </View>
 }
 const globe=<View testID="flight-globe" style={{width:size,height:stage,overflow:'hidden'}}>
   <LinearGradient colors={['#0a1a34','#13335a','#0b1c35']} style={fill}/>
   <StarField width={size} height={stage}/>
   {map&&overview&&<>
     <Earth map={map} overview={overview} lens={{x,y,r:radius*(travelling?1-.085*Math.sin(Math.PI*crossing):1),camera:{...camera,zoom:1}}}
       route={travelling?1:review?(still?1:route):0} landing={travelling?departure:review?leg.origin:null}
       destination={review?review.landings[review.correct]:leg.origin}/>
     <View testID="flight-start" pointerEvents="none" style={{position:'absolute',left:x-7,top:y-7,
       width:14,height:14,borderRadius:7,borderWidth:3,borderColor:ink,backgroundColor:white}}/>
     {!travelling&&both.map(i=>{
       const p=pins[i]
       const dx=axis==='x'?(i?inset:-inset):0,dy=axis==='y'?(i?inset:-inset):0
       return <Pressable key={i} testID={'flight-pin-'+keys[i]} disabled={!!review} accessible={false}
           accessibilityElementsHidden importantForAccessibility="no-hide-descendants" focusable={false} tabIndex={-1}
           onPress={()=>choose(i,false)} style={({pressed})=>({...center,position:'absolute',width:44,height:44,
             left:p.x-22+dx,top:p.y-22+dy,opacity:pressed?.85:1})}>
         <View pointerEvents="none" style={{left:-dx,top:-dy}}>{badge(i,dot)}</View>
       </Pressable>
     })}
   </>}
   <View pointerEvents="none" style={{...center,position:'absolute',top:9,right:10}}>
     <T verbatim title color={white} size={15}>{c.north}</T>
     <View style={{borderBottomWidth:12,borderLeftWidth:5,borderRightWidth:5,borderBottomColor:'#ff8768',borderColor:'transparent'}}/>
   </View>
   {!ready&&<View style={{...fill,...center,gap:8}}>
     <T verbatim color={white}>{failed?c.fail:c.ready}</T>
     {failed&&<Tap testID="flight-reload" label={c.again} verbatim face="slate" onPress={retry} style={{width:128}}>
       <T verbatim title color={white}>{c.again}</T>
     </Tap>}
   </View>}
 </View>
 const ok=review&&review.choice===review.correct
 const header=<View style={{...spread,paddingHorizontal:5,height:tight?44:50}}>
    <Back onPress={onExit} testID="flight-back"/>
    <View accessibilityLiveRegion="polite">
     <T verbatim title size={small?20:24} testID="flight-caption" color={review?ok?mint:gold:white}>
       {review?(ok?c.yes:c.answer)+' · '+letters[review.correct]:c.title}
     </T>
    </View>
    <View style={{...row,width:44,gap:4}}>
     {[1,2,3].map(n=><View key={n} style={{width:8,height:8,borderRadius:4,backgroundColor:leg.leg>=n?gold:'#466789'}}/>)}
    </View>
 </View>
 const originLine=<T verbatim size={small?15:17} color={pale} testID="flight-origin">{c.from+' · '+leg.origin.name}</T>
 const ask=<View style={{...center,gap:small?1:5,...(wide?{flex:1}:{height:small?66:82})}}>
   {originLine}
   <T title verbatim lines={1} testID="flight-target" size={Math.min(small?25:32,(panel-22)/Math.max(1,leg.target.length*.86))} color={gold}>{leg.target}</T>
 </View>
 const prompt=<View style={{paddingHorizontal:12,...center,flex:1,gap:tight?5:12}}>
   <T verbatim size={small?15:18} color={pale}>{c.pick}</T>
   <View style={{...row,gap:12,width:'100%',maxWidth:385}}>
    {both.map(i=><Tap quiet key={i} testID={'flight-'+keys[i]} verbatim label={letters[i]+' · '+leg.target}
       disabled={!ready||travelling} face="slate" style={{flex:1,height:small?52:63}} onPress={()=>choose(i)}>
       <View style={{...row,gap:8}}>
         <Wing/>
         {badge(i,small?36:41)}
         <Wing flip/>
       </View>
    </Tap>)}
   </View>
 </View>
 const result=review&&<View testID="flight-review" style={{flex:1,justifyContent:'space-evenly',paddingHorizontal:9,gap:2}}>
   {wide&&originLine}
   {review.landings.map((landing,i)=>{
     const chosen=i===review.choice,right=i===review.correct
     const course=String(Math.round(landing.bearing)%360).padStart(3,'0')+'°'
     const distance=landing.km+' '+c.unit
     const label=[letters[i],landing.name,chosen?c.chosen:'',right?c.answer:'',distance,c.heading+' '+course].filter(Boolean).join(', ')
     return <View key={i} accessible accessibilityLabel={label} testID={'flight-arrival-'+keys[i]}
       style={{...row,backgroundColor:right?'#164556':'#192f4d',paddingHorizontal:7,borderRadius:13,
         minHeight:small?48:54,gap:7}}>
       {badge(i as FlightChoice,28)}
       <View style={{flex:1}}>
         <T verbatim title color={right?mint:white} size={small?15:17} style={{textAlign:'left'}}>{landing.name}</T>
         {chosen&&<T testID={'flight-picked-'+keys[i]} verbatim color={pale} size={15} style={{textAlign:'left'}}>{c.chosen}</T>}
       </View>
       <View style={{alignItems:'flex-end'}}>
        <T title verbatim color={white} size={small?15:17}>{distance}</T>
        <View style={{...row,gap:6}}>
         <View style={{width:0,height:0,borderBottomWidth:13,borderLeftWidth:4,borderRightWidth:4,borderColor:'transparent',borderBottomColor:gold,transform:[{rotate:course.slice(0,-1)+'deg'}]}}/>
         <T verbatim color={pale} size={15}>{course}</T>
        </View>
       </View>
     </View>
   })}
   <View style={{...row,gap:9}}>
    <Tap label={c.again} verbatim face="slate" testID="flight-retry" quiet onPress={()=>advance(true)} style={{flex:1,height:small?46:55}}>
     <T title verbatim size={17} color={white}>{c.again}</T>
    </Tap>
    <Tap label={review.hasNext?c.next:c.restart} verbatim raised testID="flight-next"
       quiet onPress={()=>advance(false)} style={{flex:1.25,height:small?46:55}}>
     <T title verbatim size={17}>{review.hasNext?c.next:c.restart}</T>
    </Tap>
   </View>
 </View>
 return <View testID="next-flight" style={{flex:1,backgroundColor:sky}}>
   <LinearGradient colors={['#08152b','#122f54','#0b1b34']} style={fill}/>
   {wide?<View style={{flexDirection:'row'}}>
     {globe}
     <View style={{width:panel,height:h,paddingBottom:tight?4:10}}>
       {header}{result??<>{ask}{prompt}</>}
     </View>
   </View>:<>
     {header}
     {ask}
     {globe}
     {result??prompt}
   </>}
 </View>
}
