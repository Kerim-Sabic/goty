import React,{useEffect,useRef,useState} from 'react'
import {View,AccessibilityInfo,AppState,ScrollView,Switch,Platform} from 'react-native'
import {newComparison,nextScale,scale,chain,type ScaleRound} from '../packages/game-core'
import {useScreen,Screen,Pic,T,CTA,Tap,Sky,fill,white,ink,row,center,gold,spread} from './ui'
import {ScaleView} from './ScaleView'
import {fx,warm,ambient,configureAudio} from './sound'
import {Compass,Back,navy} from './Chrome'
import {Island,type Plot} from './Island'
import {useTimeline,Tally} from './Motion'
import {parseTicket,PlaySession,type Ticket,type Finished} from './Arcade'
import {art} from './art'
import {SkyWorld,WorldTitle,realms} from './Realms'

type Profile={best:number,captured:boolean,attempts:number,sound:boolean,haptics:boolean,reduced:boolean,calm:boolean,large:boolean}
const fresh:Profile={best:0,captured:false,attempts:0,sound:true,haptics:true,reduced:false,calm:false,large:false}
const storeKey='witlands.save.1'
function read(){
 try{return {...fresh,...JSON.parse(localStorage.getItem(storeKey)??'{}')} as Profile}catch{return fresh}
}
export function Game(){
 const screen=useScreen(),[profile,save]=useState(read)
 const [systemReduced,setReduced]=useState(false)
 const [ticket,enter]=useState<Ticket|undefined>(()=>parseTicket(new URLSearchParams(Platform.OS==='web'?window.location.search:'')))
 const [result,showResult]=useState<Finished>()
 const [page,setPage]=useState(ticket?'session':profile.captured?'map':'round')
 const [intro,first]=useState(!profile.captured)
 const [round,setRound]=useState<ScaleRound>(()=>scale.generate(0,'easy'))
 const [nonce,rerun]=useState(0)
 const [score,setScore]=useState<number|null>(null)
 const [replay,runCapture]=useState(false)
 const [warning,warn]=useState(false)
 const [diving,dive]=useState(false)
 const reduced=systemReduced||profile.reduced
 function change(patch:Partial<Profile>){save(p=>({...p,...patch}))}
 useEffect(()=>{
   try{localStorage.setItem(storeKey,JSON.stringify(profile));warn(false)}catch{warn(true)}
   configureAudio(profile.sound,profile.haptics)
   if(profile.sound)ambient(page==='round'?'land-scale':page==='session'?'land-'+ticket?.id:'sky')
 },[profile,page])
 useEffect(()=>{
   warm()
   void AccessibilityInfo.isReduceMotionEnabled().then(setReduced)
   const a=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduced)
   const b=AppState.addEventListener('change',s=>{if(s!=='active')ambient('')})
   return ()=>{a.remove();b.remove();ambient('')}
 },[])
 function start(piece=round.piece){
    if(!chain[piece]||!art['scale/'+chain[piece].id])piece=0
    first(false);runCapture(false);dive(true);fx('camera-dive')
    setRound(newComparison(piece,piece===0?0:Date.now(),'easy','endless'))
    setScore(null);rerun(n=>n+1);setPage('round')
 }
 function finish(guess:number){
    const n=scale.score({round,moves:{guess},elapsedMs:performance.now()})
    const win=n>42
    setScore(n)
    change({attempts:profile.attempts+1,captured:profile.captured||win,best:Math.max(n,profile.best)})
    if(!intro&&round.piece>0&&art['scale/'+chain[round.piece+1]?.id]){first(false);setRound(nextScale(round,Date.now()));rerun(n=>n+1);return}
    if(win){fx('camera-out');runCapture(true);dive(false);setPage('map')}
    else{fx('miss');setPage('miss')}
 }
 const motion=useTimeline(280,diving)
 return <Screen.Provider value={{...screen,tap:fx,calm:profile.calm,large:profile.large,reduced}}>
  <View style={{flex:1}} key={nonce}>
   {page==='session'&&ticket?<PlaySession ticket={ticket} report={(prompt,text)=>{if(ticket.id==='nobody'){
       const key='witlands.disputes.1'
       try{const queue=JSON.parse(localStorage.getItem(key)??'[]');localStorage.setItem(key,JSON.stringify([...queue.slice(-499),{prompt,text,locale:ticket.locale,time:Date.now()}]))}catch{warn(true)}
     }}} exit={()=>setPage('map')} complete={result=>{showResult(result);setPage('results')}}/>:
    page==='results'&&result?<View style={{flex:1,padding:20,justifyContent:'space-between'}}>
     <Back onPress={()=>setPage('map')}/><Tally end={result.score} size={75}/>
     <CTA testID="retry" label="Play again" onPress={()=>{rerun(n=>n+1);setPage('session')}}/>
    </View>:page==='round'?<View style={{flex:1,opacity:diving?.65+motion*.35:1,transform:[{scale:diving&&!reduced?.77+.23*(1-(1-motion)**3):1}]}}>
    <ScaleView intro={intro} step={round.piece} round={round} finish={finish} exit={()=>{setPage('map');dive(false)}}/>
   </View>:page==='map'?<FirstMap key={profile.attempts} best={profile.best} score={score} replay={replay} start={()=>start(round.piece===0?1:0)} go={v=>{runCapture(false);if(v==='Play')start();else setPage(v)}}/>:
   <View style={{flex:1,backgroundColor:navy,padding:18}}>
    <View style={spread}><Back onPress={()=>setPage('map')}/><T title size={28} color={white}>{page==='miss'?'A whisker off':page}</T><View style={{width:44}}/></View>
    {page==='Settings'?<ScrollView>{(['sound','haptics','calm','large','reduced'] as const).map((key,i)=><View key={key} style={{...spread,paddingVertical:17,borderBottomColor:'#324D68',borderBottomWidth:1}}>
     <T color={white}>{['Sound','Vibration','Calm mode','Large text','Reduced motion'][i]}</T><Switch accessibilityLabel={key} value={profile[key]} onValueChange={v=>change({[key]:v})}/>
    </View>)}</ScrollView>:<View style={{...center,flex:1,gap:14}}>
      <Pic name={page==='miss'?'scale/cat':'wardrobe/knight-0'} size={220}/>
      {page==='miss'&&<><Tally end={score??0}/><T color={white}>Pip is 30 cm tall. Beat 42 to claim the grove.</T></>}
      {page==='Hero'&&<T color={white}>To Scale   ·   Best {profile.best}   ·   {profile.attempts} rounds</T>}
      {page==='Crew'&&<T color={white}>Solo campaign   ·   {profile.captured?1:0} grove claimed</T>}
    </View>}
    <CTA label={page==='miss'?'Retry':'Back to map'} testID={page==='miss'?'retry':'back-map'} onPress={()=>page==='miss'?start():setPage('map')}/>
   </View>}
   {warning&&<View style={{position:'absolute',bottom:0,backgroundColor:ink,width:'100%'}}><T color={gold}>Storage unavailable. Session only.</T></View>}
  </View>
 </Screen.Provider>
}
function FirstMap({best,replay,score,start,go}:{best:number,replay:boolean,score:number|null,start:()=>void,go:(v:string)=>void}){
 const {w,h,reduced}=useScreen(),t=useTimeline(1150,replay),phase=t*1150,short=h<735
 const [world,setWorld]=useState(1)
 const side=Math.min(w*.343,(h-(short?265:349))/3.61)
 const rows=[[2],[6,3],[1,7,4],[5,2],[0,3,6],[4,7],[1]],tiles:Plot[]=[]
 for (const [r,arr] of rows.entries())for(const [c,land] of arr.entries()){
   const id=tiles.length,home=id===7
   const x=w*.5+(c-(arr.length-1)/2)*side*.887,y=h*.5-(short?15:5)+(r-3)*side*.412
   const pulse=Math.max(0,Math.min(1,(phase-500-Math.round(Math.hypot(x-w*.65,y-h*.46)/side)*35)/440))
   const flip=Math.max(0,Math.min(1,(phase-240)/385))
   tiles.push({id,x,y,land,plain:[0,2,3,10,11,12].includes(id)?world*4+(id%4):undefined,score:home?best:[63,74,52,48,68,71,61,42,73,56,58,49,80,55][id],
    variant:world>0?realms[world].page:[1,0,0,0,2,1,0,0,0,2,2,2,0,1][id],active:home,owner:home||id===6||id===8?0:id===3?1:undefined,capital:id===8,
    lift:!reduced?Math.sin(Math.PI*(home?flip:pulse))*(home?27:10):0,flip:home&&!reduced?Math.abs(Math.cos(flip*Math.PI)):1})
 }
 useEffect(()=>{
  if(!replay)return
  const timers=[setTimeout(()=>fx('hex-flips'),reduced?0:410),...[0,1,2].map(i=>setTimeout(()=>fx('territory-ripple',1+i*.09),545+i*35))]
  return ()=>timers.forEach(clearTimeout)
 },[])
 const zoom=1+3.5*(1-Math.min(1,phase/645))**3
 return <View style={{flex:1}} testID="map"><Compass name={realms[world].name} sky={<SkyWorld world={world}/>} heading={<WorldTitle world={world} set={setWorld}/>} phase="noon" tiles={tiles} size={side} banners={5} scouts={1} coins={0} land="To Scale" score={best} details={score==null?'Best '+best:'Grove captured  ·  '+score} primary="Play again" start={start} go={go} content={<View style={{...fill,transform:[{scale:replay&&!reduced?zoom:1}],opacity:1}}><Island tiles={tiles} side={side} select={p=>{if(p.id===7)start()}}/></View>}/></View>
}
