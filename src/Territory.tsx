import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {Platform,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {scheduleOnRN} from 'react-native-worklets'
import Animated,{useAnimatedReaction,useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated'
import {GestureDetector,usePanGesture} from 'react-native-gesture-handler'
import {ids,type GameId} from '../packages/game-core/common'
import {nextHex,canScout,canAttack,scout,inspectHex,defense,HOUR,DAY,IMMUNITY,type World} from '../packages/game-core/world'
import type {Focus} from './Camera'
import {current,crewNames,local} from './campaign'
import {titles,games} from './Arcade'
import {SkyWorld,WorldTitle,realms} from './Realms'
import {Screen,useScreen,Pic,T,Tap,fill,white,ink,row,gold,spread,center} from './ui'
import {Island,FlightOnMap,focusFor,crewColors,symbols,type Plot} from './Island'
import {useTimeline} from './Motion'
import {Compass,navy} from './Chrome'
import {fx,landmarkView} from './sound'
import {towerPreviews} from './watchtower'
import {translate} from './words'

const towerText={
 en:['Compare','Next preview','Show preview'],
 bs:['Uporedi','Sljedeći pregled','Prikaži pregled'],
 hr:['Usporedi','Sljedeći pregled','Prikaži pregled'],
 sr:['Упореди','Следећи преглед','Прикажи преглед']
}

export type MapActions={
 status?:React.ReactNode,
 unfinished?:import('../server/contract').Answers['hello']['war'],
 state:World,update:(w:World)=>void,world:number,setWorld:(n:number)=>void,go:(v:string)=>void,
 start:(id:number,kind:'attack'|'boss'|'practice',from?:Focus)=>void,highlight?:number,notice:string,victory:boolean,preference?:GameId,
 liveScout?:(id:number)=>void,share?:()=>void,skin?:string,founder?:boolean
}
const distance=(q:number,r:number)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))
function fullDefense(capturedAt:number,w:World){
 const drops=capturedAt+DAY
 if(drops>=w.end)return '100 · until season end'
 const left=drops-w.now
 return '100 · drops in '+(left>=HOUR?Math.ceil(left/HOUR)+'h':Math.max(1,Math.ceil(left/60000))+'min')
}

export function Territory({state:w,update,world,setWorld,go,start,highlight,notice,victory,preference,skin,founder,share,liveScout,unfinished,status}:MapActions){
 const screen=useScreen(),{h,reduced,large,calm}=screen
 const split=screen.w>=550&&h<530
 const panel=split?Math.max(300,Math.round(screen.w*.48)):0
 const width=screen.w-panel
 const short=h<740,me=w.players[local],c=w.crews[me.crew]
 const [detail,setDetail]=useState(notice)
 const [far,zoom]=useState(false)
 const frontier=useMemo(()=>nextHex(w,local),[w])
 const candidate=useMemo(()=>preference?w.tiles.find(t=>inspectHex(w,c.id,t.id).game===preference&&canAttack(w,local,t.id)):undefined,[w,c.id,preference])
 const open=unfinished&&w.tiles[unfinished.hex]?unfinished:undefined
 // The tower can compare only the previews already granted by inspectHex.
 // Keep a known target, a live board and an outstanding ticket on the usual path.
 const previews=useMemo(()=>{
   if(liveScout||open||frontier===null||c.visible.includes(frontier))return []
   const choices=towerPreviews(w,local)
   return choices.some(x=>x.id===frontier)?choices:[]
 },[w,!!liveScout,!!open,frontier,c.visible])
 const next=previews[0]?.id??frontier
 const [selected,select]=useState(highlight??open?.hex??candidate?.id??next??c.capital)
 const t=w.tiles[selected]??w.tiles[c.capital]
 const known=inspectHex(w,c.id,t.id)
 const atk=canAttack(w,local,t.id),boss=known.feature==='ruins'&&!c.cleared.includes(t.id)
 const showCloud=!known.visible
 const canClear=canScout(w,local,t.id)
 const canPlay=!!games[t.game]
 const still=calm||reduced
 const title=known.game?titles[known.game]:'Unexplored'
 // Reserve the two-line action and the wrapping status strip on narrow phones.
 // Close-up and overview use the same world and transform about this safe center.
 // The board, its gesture surface and its departure camera share a width.
 // Leave the realm selector and the ownership badge outside the overview.
 const top=split?44:short?155:177
 const bottom=split?h-32:h-(short?180:212)-(large?(width<400?74:45):width<370?31:0)
 const centerY=(top+bottom)*.5,span=Math.max(136,bottom-top)
 const radius=w.small?5:7
 const size=Math.max(82,Math.min(width*.30,span/2.1,149))
 const stepX=size*.887,stepY=size*.412
 const bW=(radius*2+1)*stepX+size*.15,bH=radius*2*stepY+size*1.23
 const overview=Math.min((width-12)/bW,(span-4)/bH)
 const project=(q:number,r:number)=>({x:bW/2+(q+r*.5)*stepX,y:bH/2+r*stepY})
 const shift=()=>{
   const a=project(t.q,t.r)
   // Follow explored edges only. A remote, newly scouted island should stay
   // centered rather than sharing the shot with an unrelated cluster.
   const seen=new Set([t.id]),visible=new Set(c.visible)
   const nearby=[a]
   for(const id of seen){
     for(const n of w.adj[id]){
       if(seen.has(n)||!visible.has(n))continue
       const u=w.tiles[n]
       if(distance(u.q-t.q,u.r-t.r)>4)continue
       seen.add(n)
       nearby.push(project(u.q,u.r))
     }
   }
   // Fit the whole group when possible, otherwise keep the target in reach.
   // Reserve a half badge plus 12 points at each edge, including three digits.
   function fit(points:number[],at:number,space:number,padding:number){
     const lo=Math.min(...points),hi=Math.max(...points),mid=(lo+hi)*.5
     const limit=Math.max(0,space/2-padding)
     const travel=hi-lo<=2*limit?limit:Math.min(limit,space*.28)
     return Math.max(at-travel,Math.min(at+travel,mid))
   }
   return {x:bW/2-fit(nearby.map(p=>p.x),a.x,width,47),
           y:bH/2-fit(nearby.map(p=>p.y),a.y,span,size*.18+21)}
 }
 const [initial]=useState(shift)
 const x=useSharedValue(initial.x),y=useSharedValue(initial.y),scale=useSharedValue(1)
 const originX=useSharedValue(0),originY=useSharedValue(0),drag=useSharedValue(false)
 const pan=usePanGesture({minDistance:8,enabled:!far,
  onBegin:()=>{drag.value=false},
  onActivate:()=>{drag.value=true;originX.value=x.value;originY.value=y.value},
  onUpdate:e=>{
    // A hexagonal constraint prevents the empty corners of the rectangular
    // canvas from replacing the entire map during a long diagonal drag.
    const limitY=radius*stepY
    y.value=Math.min(limitY,Math.max(-limitY,originY.value+e.translationY))
    const limitX=(radius-Math.abs(y.value/stepY)*.5)*stepX
    x.value=Math.min(limitX,Math.max(-limitX,originX.value+e.translationX))
  }})
 // The acoustic origin is always our own known capital. Neither the selected
 // target nor a hidden tile's type, strength or ownership enters the mixer.
 const capital=w.tiles[c.capital],home=project(capital.q,capital.r)
 const localX=home.x-bW/2,localY=home.y-bH/2
 const developed=c.buildings.length>0||c.cleared.length>0
 const web=Platform.OS==='web'
 const locate=useCallback((u:number,v:number,s:number)=>{
   landmarkView(world,u/24,v/24,s/32,developed)
 },[world,developed])
 useAnimatedReaction(()=>{
   const s=scale.value
   return [
     Math.round(48*(x.value+localX*s)/width),
     Math.round(48*(y.value+localY*s)/span),
     Math.round(32*s),world,developed?1:0
   ]
 },(n,last)=>{
   if(last&&n[0]===last[0]&&n[1]===last[1]&&n[2]===last[2]&&n[3]===last[3]&&n[4]===last[4])return
   if(web)locate(n[0],n[1],n[2])
   else scheduleOnRN(locate,n[0],n[1],n[2])
 },[x,y,scale,localX,localY,width,span,locate,world,developed])
 const moved=useAnimatedStyle(()=>({transform:[{translateX:x.value},{translateY:y.value},{scale:scale.value}]}))
 function recenter(){
   const to=shift(),config={duration:265}
   const tx=far?0:to.x,ty=far?0:to.y,s=far?overview:1
   x.value=still?tx:withTiming(tx,config)
   y.value=still?ty:withTiming(ty,config)
   scale.value=still?s:withTiming(s,config)
 }
 useEffect(()=>{recenter()},[t.id,far,width,h,large,still])
 useEffect(()=>{setDetail(notice)},[notice])
 const captured=highlight==null?undefined:w.tiles[highlight]
 // Freeze the ripple when this capture opens. A later snapshot or another
 // player's move must not re-order the tiles and replay notes mid-flight.
 const [pulse]=useState(()=>{
   const delay=new Map<number,number>()
   if(victory&&captured){
     const at=(u:World['tiles'][number])=>distance(u.q-captured.q,u.r-captured.r)
     w.tiles.filter(u=>u.id!==captured.id&&u.owner===c.id&&c.visible.includes(u.id))
       .sort((a,b)=>at(a)-at(b)||a.id-b.id).forEach((u,i)=>delay.set(u.id,515+i*35))
   }
   return delay
 })
 const duration=Math.max(1140,815+pulse.size*35)
 const phase=useTimeline(duration,victory&&!still),ms=phase*duration
 useEffect(()=>{
  if(!victory)return
  const timers=[setTimeout(()=>fx('hex-flips'),still?0:375)]
  for(const at of pulse.values()){
    const pitch=.90+.85*(1-Math.exp(-(at-515)/465))
    timers.push(setTimeout(()=>fx('territory-ripple',pitch),at))
  }
  return ()=>timers.forEach(clearTimeout)
 },[victory,highlight])
 const plots=useMemo(()=>w.tiles.map((u):Plot=>{
   const shown=c.visible.includes(u.id)
   const land=ids.indexOf(u.game)
   const plain=!u.water&&!u.capital&&!u.feature&&u.id%3===0?world*4+land%4:undefined
   const owner=shown?u.owner??undefined:undefined
   const crew=owner==null?undefined:owner===c.id?'Your land':crewNames[owner]+(liveScout?'':' · bot')
   return {id:u.id,...project(u.q,u.r),land:u.water?3:land,variant:u.water?0:world?realms[world].page:u.id%3,
     cloud:!shown,owner,crew,active:t.id===u.id,plain,
     score:shown&&!u.water?defense(w,u.id,w.now):undefined,capital:u.capital,golden:w.golden===u.id,
     name:shown?u.water?'Water':titles[u.game]:'Scout',skin:u.id===c.capital?skin:undefined}
 }),[w,c,world,t.id,size,skin,!!liveScout])
 const tiles=!victory||still||!captured||phase===1?plots:plots.map(p=>{
   const ring=p.id!==captured.id,delay=ring?pulse.get(p.id):180
   if(delay==null||ring&&p.owner!==c.id)return p
   const wave=(ms-delay)/(ring?275:390)
   if(wave<=0||wave>=1)return p
   return {...p,flip:ring?1:Math.abs(Math.cos(Math.PI*wave)),
     lift:Math.sin(Math.PI*wave)*Math.min(size*(ring?.085:.20),ring?10:25)}
 })
 // Only connect known, legal approaches. A hidden tile never reveals its
 // terrain, owner, feature, or score through the approach indicator.
 const friendly=(id:number)=>c.visible.includes(id)&&w.tiles[id].owner===c.id
 const via=w.adj[t.id].find(friendly)
 let route:number[]|undefined
 if((atk||showCloud)&&via!=null)route=[via,t.id]
 else if(victory&&!still&&t.id===highlight&&via!=null&&phase>.42&&phase<.91)route=[t.id,via]
 else if(atk&&!showCloud&&c.buildings.includes('harbor')){
   const lake=w.adj[t.id].find(id=>c.visible.includes(id)&&w.tiles[id].water&&w.adj[id].some(friendly))
   if(lake!=null)route=[w.adj[lake].find(friendly)!,lake,t.id]
 }
 function fly(id:number,kind:'attack'|'boss'|'practice'){
   if(open&&kind!=='practice'&&id!==open.hex){focus(open.hex);return}
   const from=focusFor(tiles[id],size)
   const point={...from,x:width/2+x.value+(from.x-bW/2)*scale.value,
     y:centerY+y.value+(from.y-bH/2)*scale.value,side:size*scale.value}
   // A player can pan away and use the persistent action button.
   const inView=point.x>=0&&point.x<=width&&point.y>=top-25&&point.y<=(split?bottom:h-160)
   start(id,kind,inView?point:undefined)
 }
 function focus(id:number){
   if(id===t.id&&!far)recenter()
   select(id);zoom(false);setDetail('');fx('key-plot')
 }
 function pick(p:Plot){
   if(drag.value&&!far)return
   if(p.id===t.id&&!far&&open?.hex===t.id)fly(t.id,open.kind==='raid'?'boss':'attack')
   else if(p.id===t.id&&!far&&atk&&!showCloud&&canPlay)fly(t.id,boss?'boss':'attack')
   else focus(p.id)
 }
 // The camera animation updates the moving plots only. Keep other controls
 // mounted with the latest committed action when a snapshot arrives.
 const handler=useRef(pick)
 useEffect(()=>{handler.current=pick})
 const choose=useCallback((p:Plot)=>handler.current(p),[])
 const resume=open?.hex===t.id
 const full=known.score===100&&t.owner!=null&&t.owner!==c.id&&!t.protected
 // With a watchtower preview and a road the player can attack this
 // particular hex now, even if there are no scouts left. Keep the old
 // action on completely hidden hexes and when an open ticket takes priority.
 const roadHere=!open&&!far&&showCloud&&known.score!=null&&me.scouts===0&&atk&&!!(canPlay||liveScout)
 const label=far?'Zoom to hex':resume?'Resume round':roadHere?'Road attack · 1 banner':showCloud?canClear?'Use a scout':'Earn a scout':
   t.water?'Find land':open&&(boss||atk)?'Find open round':boss&&canPlay?'Challenge the ruins':
   atk&&canPlay?'Attack · 1 banner':t.capital&&t.owner===c.id?'Open capital':
   t.owner===c.id&&canPlay?'Practice here':next===null?'Play':'Find the frontier'
 const info=showCloud?(full?fullDefense(t.capturedAt,w):known.score!=null?'Beat '+known.score:me.scouts?'Scout to reveal':'Finish a round'):
   boss?'Boss · Beat 65':t.water?'Harbor crossing':atk?'Beat '+known.score:t.protected?'Permanent':
   t.owner===c.id?'Held · '+known.score:me.banners===0?'No banners left':
   t.owner!=null&&w.now<t.capturedAt+IMMUNITY?'Safe for '+Math.ceil((t.capturedAt+IMMUNITY-w.now)/HOUR)+'h':
   full?fullDefense(t.capturedAt,w):'Out of reach'
 function act(){
   if(far){zoom(false);return}
   if(open&&resume){fly(t.id,open.kind==='raid'?'boss':'attack');return}
   if(roadHere){fly(t.id,'attack');return}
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
 const shortcut=(label:string,onPress:()=>void,id:string)=><Tap label={label} face="blue" feedback={id==='overview'?'toggle':undefined} onPress={onPress} testID={id} style={split?{...center,flexShrink:1,minWidth:56}:center}>
  <View style={{paddingHorizontal:split?7:11}}><T title color={white} size={15}>{label}</T></View>
 </Tap>
 const index=previews.findIndex(x=>x.id===t.id)
 const count=previews.length
 const offer=previews[count?(index+1)%count:0]
 const locale=screen.locale??'en'
 const [compare,cycle,show]=towerText[locale]
 const position=index<0?compare:(index+1)+'/'+count
 const tower=offer&&<Tap face="blue" testID="frontier" quiet verbatim onPress={()=>focus(offer.id)}
   label={translate(locale,'Watchtower')+' · '+position}
   hint={[(count>1&&index>=0?cycle:show),translate(locale,titles[offer.game]),translate(locale,'Beat '+offer.score)].join(' · ')}
   style={{...center,flexShrink:1,minWidth:70,borderWidth:1,borderColor:'#52C7B6'}}>
   <View style={{...row,paddingHorizontal:split?5:8,gap:4}}>
     <Pic name="realm/1" size={short?23:27}/>
     <T testID="tower-position" verbatim title size={short?14:15} color="#8DF6DF" style={{flexShrink:1}}>{position}</T>
     {count>1&&index>=0&&<T verbatim size={18} title color={white}>›</T>}
   </View>
 </Tap>
 const name=t.water&&known.visible?'Water':t.id===w.golden&&!known.game?'Golden hex':title
 const selectedPlot=plots[t.id]
 const team=selectedPlot.owner
 const pulled=victory&&!still?Math.max(0,1-ms/390)**3:0
 const origin=project(t.q,t.r)
 const realm=<WorldTitle world={world} set={setWorld} status={status}/>
 const owner=team!=null&&<View testID="land-owner" style={{...row,alignSelf:'center',borderRadius:12,gap:5,paddingHorizontal:11,paddingVertical:2,
      backgroundColor:crewColors[team],borderWidth:1,borderColor:gold}} pointerEvents="none">
     <T title color={gold} size={15}>{symbols[team]}</T>
     <T title color={white} size={15}>{selectedPlot.crew}</T>
    </View>
 return <View testID="map" style={{flex:1}}>
  <Compass panel={panel||undefined} name={realms[world].name} sky={<SkyWorld world={world} flight={!split}/>} phase="noon" tiles={tiles} size={size} banners={me.banners} scouts={me.scouts} coins={c.gold}
   heading={<>{!split&&realm}
    <View style={{...spread,paddingHorizontal:split?5:11,gap:split?4:0}}>
     {shortcut(far?'Close up':'All '+w.tiles.length,()=>zoom(!far),'overview')}
     {open?shortcut('Resume',()=>fly(open.hex,open.kind==='raid'?'boss':'attack'),'resume-war'):
      share&&detail?shortcut('Share',share,'share-war'):
      roadHere?shortcut('Earn a scout',()=>go('Play'),'earn-scout'):
      showCloud&&atk&&(canPlay||liveScout)?shortcut('Road attack',()=>fly(t.id,'attack'),'road-attack'):
      tower??shortcut(next===null?'Capital':'Frontier',()=>focus(next??c.capital),'frontier')}
     {shortcut('Home',()=>go('Islands'),'islands')}
    </View></>}
   actionIcon={far?undefined:resume?'ui/play':roadHere?'icons/banner':showCloud?'icons/scout':
     t.water||open&&(boss||atk)?undefined:atk&&canPlay?'icons/banner':canPlay&&t.owner===c.id&&!t.capital?'ui/play':undefined}
   land={name} score={known.score??0} details={detail||info} primary={label} start={act} go={go}
   content={<>
    <Island tiles={tiles} side={size} select={choose} badges={!far} route={route} viewport={(board,notice)=><>
      <GestureDetector gesture={pan} touchAction="none"><Animated.View style={split?{position:'absolute',width,height:h,overflow:'hidden'}:fill}>
        <Animated.View testID="war-board" style={[{width:bW,height:bH,left:(width-bW)/2,top:centerY-bH/2},moved]}>
          <View style={{...fill,transform:[{translateX:(bW/2-origin.x)*pulled},{translateY:(bH/2-origin.y)*pulled},{scale:1+pulled}]}}>
            {board}
          </View>
        </Animated.View>
        {!far&&!split&&<LinearGradient pointerEvents="none" colors={['#081936C7','#08193661','#08193600']}
          locations={[0,.46,1]} style={{position:'absolute',width:'100%',height:top}}/>}
      </Animated.View></GestureDetector>
      {notice&&<View pointerEvents="box-none" style={{position:'absolute',left:0,width,top:centerY-span/2,height:span,paddingHorizontal:8,...center}}>
        {notice}
      </View>}
    </>}>
      {founder&&!far&&<FlightOnMap side={size} base={tiles.find(p=>p.id===c.capital)} target={victory?tiles.find(p=>p.id===highlight):undefined}/>}
    </Island>
    {split&&<Screen.Provider value={{...screen,w:width}}>
     <View style={{position:'absolute',top:0,width,height:top,backgroundColor:'#071830E3'}}>{realm}</View>
     <View style={{position:'absolute',bottom:2,width}} pointerEvents="none">{owner}</View>
    </Screen.Provider>}
   </>}>
   {!split&&owner}
  </Compass>
 </View>
}
