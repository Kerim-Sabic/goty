import React,{useEffect,useMemo,useState} from 'react'
import {View} from 'react-native'
import Animated,{useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated'
import {GestureDetector,usePanGesture} from 'react-native-gesture-handler'
import {ids,type GameId} from '../packages/game-core/common'
import {nextHex,canScout,canAttack,scout,inspectHex,defense,type World} from '../packages/game-core/world'
import type {Focus} from './Camera'
import {current,crewNames,local} from './campaign'
import {titles,games} from './Arcade'
import {SkyWorld,WorldTitle,realms} from './Realms'
import {useScreen,Pic,T,Tap,fill,white,ink,row,gold,spread,center} from './ui'
import {Island,type Plot} from './Island'
import {useTimeline} from './Motion'
import {Compass,navy} from './Chrome'
import {fx} from './sound'

export type MapActions={
 state:World,update:(w:World)=>void,world:number,setWorld:(n:number)=>void,go:(v:string)=>void,
 start:(id:number,kind:'attack'|'boss'|'practice',from?:Focus)=>void,highlight?:number,notice:string,victory:boolean,preference?:GameId,
 liveScout?:(id:number)=>void,share?:()=>void,skin?:string
}
const distance=(q:number,r:number)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))
export function Territory({state:w,update,world,setWorld,go,start,highlight,notice,victory,preference,skin,share,liveScout}:MapActions){
 const {w:width,h,reduced}=useScreen()
 const short=h<745,me=w.players[local],c=w.crews[me.crew]
 const [detail,setDetail]=useState(notice)
 const [far,zoom]=useState(false)
 const next=nextHex(w,local)
 const candidate=preference?w.tiles.find(t=>inspectHex(w,c.id,t.id).game===preference&&canAttack(w,local,t.id)):undefined
 const [selected,select]=useState(highlight??candidate?.id??next??c.capital)
 const t=w.tiles[selected]??w.tiles[c.capital]
 const known=inspectHex(w,c.id,t.id)
 const atk=canAttack(w,local,t.id),boss=known.feature==='ruins'&&!c.cleared.includes(t.id)
 const showCloud=!known.visible
 const canClear=canScout(w,local,t.id)
 const canPlay=!!games[t.game]
 const size=far?(width-7)/(w.small?9.96:13.47):Math.min(width*.316,(h-(short?263:360))/3.6,156)
 const bW=(w.small?10.15:13.78)*size,bH=(w.small?5.38:7.05)*size
 const project=(q:number,r:number)=>({x:bW/2+(q+r*.5)*size*.887,y:bH/2+r*size*.412})
 const title=known.game?titles[known.game]:'Unexplored'
 const aims=(n:number)=>project(w.tiles[n].q,w.tiles[n].r)
 const shift=(n:number)=>{
  const a=aims(n),near=c.visible.map(id=>w.tiles[id]).filter(u=>distance(u.q-w.tiles[n].q,u.r-w.tiles[n].r)<=2)
  const av=near.reduce((p,t)=>({x:p.x+project(t.q,t.r).x,y:p.y+project(t.q,t.r).y}),{x:0,y:0})
  const spreadX=near.map(u=>project(u.q,u.r).x)
  const middle=near.length?(Math.max(...spreadX)+Math.min(...spreadX))/2:a.x
  const cx=near.length&&Math.max(...spreadX)-Math.min(...spreadX)+size*.91<width?middle:near.length?(a.x*.45+.55*av.x/near.length):a.x
  const cy=near.length?(a.y*.45+.55*av.y/near.length):a.y
  return {x:far?0:bW/2-cx,y:far?0:bH/2-cy}
 }
 const x=useSharedValue(shift(selected).x),y=useSharedValue(shift(selected).y),originX=useSharedValue(0),originY=useSharedValue(0)
 const boundX=bW/2-size*.45,boundY=bH/2-size*.56
 const pan=usePanGesture({minDistance:8,enabled:!far,onBegin:()=>{originX.value=x.value;originY.value=y.value},
  onUpdate:e=>{x.value=Math.min(boundX,Math.max(-boundX,originX.value+e.translationX));y.value=Math.min(boundY,Math.max(-boundY,originY.value+e.translationY))}})
 const moved=useAnimatedStyle(()=>({transform:[{translateX:x.value},{translateY:y.value}]}))
 useEffect(()=>{
   const to=shift(selected)
   x.value=withTiming(to.x,{duration:reduced?0:265});y.value=withTiming(to.y,{duration:reduced?0:265})
 },[selected,far,width,h])
 const phase=useTimeline(1210,victory),ms=phase*1210
 useEffect(()=>{
  if(!victory)return
  const timers=[setTimeout(()=>fx('hex-flips'),reduced?0:330),...[0,1,2,3,4].map(n=>setTimeout(()=>fx('territory-ripple',1+n*.075),485+n*35))]
  return ()=>timers.forEach(clearTimeout)
 },[])
 const tiles=w.tiles.map((u):Plot=>{
  const shown=c.visible.includes(u.id)
  const delay=distance(u.q-t.q,u.r-t.r)*35
  const home=u.id===highlight
  const wave=Math.max(0,Math.min(1,(ms-(home?165:490+delay))/395))
  const land=ids.indexOf(u.game)
  const plain=!u.water&&!u.capital&&!u.feature&&u.id%3===0?world*4+land%4:undefined
  return {id:u.id,...project(u.q,u.r),land:u.water?3:land,variant:u.water?0:world?realms[world].page:u.id%3,
    cloud:!shown,owner:shown?u.owner??undefined:undefined,active:selected===u.id,plain,
    score:shown&&!u.water?defense(w,u.id,w.now):undefined,capital:u.capital,golden:w.golden===u.id,
    name:shown?u.water?'Water':titles[u.game]:'Scout',skin:u.id===c.capital?skin:undefined,
    flip:victory&&!reduced&&home?Math.abs(Math.cos(Math.PI*wave)):1,
    lift:victory&&!reduced&&u.owner===c.id?Math.sin(Math.PI*wave)*(home?25:10):0}
 })
 function fly(id:number,kind:'attack'|'boss'|'practice'){
   const p=tiles[id]
   start(id,kind,{x:p.x+(width-bW)/2+x.value,y:p.y+(h-bH)/2-12+y.value,side:size,art:p.cloud?'icons/cloud1':'realm/'+((p.variant??0)*8+p.land)})
 }
 function focus(id:number){
   if(id===selected&&!far){
    if(atk&&!showCloud&&canPlay){fly(id,boss?'boss':'attack');return}
    const to=shift(id)
    x.value=withTiming(to.x);y.value=withTiming(to.y)
   }
   select(id);zoom(false);setDetail('');fx('button')
 }
 const label=far?'Zoom to hex':showCloud?canClear?'Use a scout':'Earn a scout':t.water?'Find land':boss&&canPlay?'Challenge the ruins':atk&&canPlay?'Attack · 1 banner':t.capital&&t.owner===c.id?'Open capital':t.owner===c.id&&canPlay?'Practice here':'Find the frontier'
 const info=showCloud?(known.score!=null?'Beat '+known.score:me.scouts?'Scout to reveal':'Finish a round'):boss?'Boss · Beat 65':t.water?'Harbor crossing':atk?'Beat '+known.score:t.protected?'Permanent':t.owner===c.id?'Held · '+known.score:me.banners===0?'No banners left':t.owner!=null&&w.now-t.capturedAt<43200000?'Safe for '+Math.ceil(12-(w.now-t.capturedAt)/3600000)+'h':'Out of reach'
 function act(){
   if(far){zoom(false);return}
   if(showCloud){
    if(!canClear){go('Play');return}
    if(liveScout){liveScout(t.id);return}
    const now=current(w)
    const after=scout(now,local,t.id,now.now)
    fx('cloud-clears');update(after)
    setDetail(t.feature==='relic'?'Relic +'+(after.crews[c.id].gold-c.gold)+' gold':t.feature==='shortcut'?'Shortcut':'')
   }else if(boss&&canPlay)fly(t.id,'boss')
   else if(atk&&canPlay)fly(t.id,'attack')
   else if(t.capital&&t.owner===c.id)go('Capital')
   else if(t.owner===c.id&&canPlay)fly(t.id,'practice')
   else if(next!==null&&next!==selected)focus(next)
   else go('Play')
 }
 const shortcut=(label:string,onPress:()=>void,id:string)=><Tap label={label} onPress={onPress} testID={id} style={center}>
  <View style={{backgroundColor:navy,borderWidth:1,borderColor:'#F9E0A4',borderRadius:14,paddingHorizontal:10,paddingVertical:6}}><T title color={white} size={15}>{label}</T></View>
 </Tap>
 const name=t.id===w.golden?'Golden hex':t.water&&known.visible?'Water':title
 return <View testID="map" style={{flex:1}}>
  <Compass name={realms[world].name} sky={<SkyWorld world={world}/>} phase="noon" tiles={tiles} size={size} banners={me.banners} scouts={me.scouts} coins={c.gold}
   heading={<><WorldTitle world={world} set={setWorld}/>
    <View style={{...spread,paddingHorizontal:11}}>
     {shortcut(far?'Close up':'All '+w.tiles.length,()=>zoom(!far),'overview')}
     {share&&detail?shortcut('Share',share,'share-war'):showCloud&&atk&&(canPlay||liveScout)?shortcut('Road attack',()=>start(t.id,'attack'),'road-attack'):shortcut('Frontier',()=>focus(next??c.capital),'frontier')}
     {shortcut('Home',()=>go('Islands'),'islands')}
    </View></>}
   land={name} score={t.score} details={detail||info} primary={label} start={act} go={go}
   content={<GestureDetector gesture={pan}><Animated.View style={fill}>
    <Animated.View style={[{width:bW,height:bH,left:(width-bW)/2,top:(h-bH)/2-12},moved]}>
     <Island tiles={tiles} side={size} select={p=>focus(p.id)} badges={!far}/>
    </Animated.View>
   </Animated.View></GestureDetector>}>
    {t.owner!=null&&known.visible&&!short&&<View style={{...row,alignSelf:'center',borderRadius:13,paddingHorizontal:10,paddingVertical:3,backgroundColor:ink}} pointerEvents="none">
     <T color={gold} size={15}>{t.owner===c.id?'Your land':crewNames[t.owner]+(liveScout?'':' · bot')}</T>
    </View>}
  </Compass>
 </View>
}
