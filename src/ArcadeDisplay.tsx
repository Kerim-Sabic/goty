import React,{useCallback,useEffect,useRef,useState} from 'react'
import {Animated,Easing,Image,Platform,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {GameId} from '../packages/game-core/common'
import {T,Pic,center,fill,ink,useScreen} from './ui'
import {art} from './art'
import {miniPreview} from './miniPreview'
import {VaultMark} from './ResourceMark'
import {useTimeline} from './Motion'

export const gameProps:Record<GameId,string>={
 nobody:'dive/sub',lockpick:'games/locked',scale:'scale/cat',touchdown:'games/parachute',
 lasso:'games/rope',line:'games/chalk',perfect:'games/stopwatch',top:'games/scales'
}

// The small game and Room pictures share one light sheet. The full-size
// pieces are requested only for the selected game. No full sheets on boot.
const miniatures={nobody:0,scale:1,touchdown:2,lasso:3,line:4,perfect:5,top:6,respect:7,wow:8}
export function Miniature({game,size}:{game:GameId|'respect'|'wow',size:number}){
 const [failed,fail]=useState(false),[ready,show]=useState(false)
 if(game==='nobody')return <Pic name="dive/sub" size={size}/>
 if(game==='lockpick')return <VaultMark size={size}/>
 if(failed)return <Pic name={game==='respect'||game==='wow'?'icons/hand':gameProps[game]} size={size}/>
 return <Cell name="games/miniatures" size={size} columns={3} rows={3} index={miniatures[game]}
  loaded={()=>show(true)} error={()=>fail(true)} waiting={!ready?miniPreview:undefined}/>
}

type Ready=(name:string)=>void
function Cell({name,size,index,columns=4,rows=3,ratio=1,loaded,error,waiting,hide=false}:{
 name:string,size:number,index:number,columns?:number,rows?:number,ratio?:number,loaded?:Ready,error?:()=>void,waiting?:string,hide?:boolean
}){
 const left=-(index%columns)*size,top=-Math.floor(index/columns)*size*ratio
 const sheet={position:'absolute' as const,width:size*columns,height:size*rows*ratio,left,top}
 return <View pointerEvents="none" style={{width:size,height:size*ratio,overflow:'hidden'}}>
   {waiting&&<Image accessible={false} fadeDuration={0} resizeMode="stretch" source={{uri:waiting}} style={sheet}/>}
   <Image key="sheet" accessible={false} fadeDuration={0} resizeMode="stretch" source={art[name]} onError={error}
    onLoad={()=>loaded?.(name)} style={{...sheet,opacity:hide||waiting?0:1}}/>
 </View>
}

// A shallow enamel stand needs no download. Its bounds stay fixed even
// while the hidden valley sheet is mounted in the square above it.
function Stand({size:s}:{size:number}){
 const disk=(width:number,y:number)=>({position:'absolute' as const,left:(.4-width/2)*s,top:(y-width/2)*s,
   width:s*width,height:s*width,borderRadius:width*s/2,transform:[{scaleY:.215}]})
 return <View testID="terrace-wait" style={{position:'absolute',left:.1*s,top:.5*s,width:.8*s,height:.25*s}}>
  <View style={{...disk(.765,.16),backgroundColor:'#08172B'}}/>
  <LinearGradient colors={['#266072','#3B8392','#102D42']} style={disk(.78,.136)}/>
  <View style={{...disk(.78,.115),backgroundColor:'#B07C32'}}/>
  <LinearGradient colors={['#E1AD61','#FFF5C7','#F7B94E']} style={disk(.78,.102)}/>
  <LinearGradient colors={['#1D4B5B','#367D87','#70B1AD']} style={disk(.73,.1)}/>
  <View style={{...disk(.415,.103),backgroundColor:'#0A2C405E'}}/>
 </View>
}

// The ground stays mounted when choosing another puzzle. The landscape
// already used by the map can stand in on a slow link or a failed request.
export function TerraceBase({size,world,ready}:{size:number,world:number,ready?:()=>void}){
 const [deck,setDeck]=useState<'pending'|'late'|'loaded'|'failed'>('pending')
 const [valley,setValley]=useState<'pending'|'loaded'|'failed'>('pending')
 useEffect(()=>{
   if(deck!=='pending')return
   const timer=setTimeout(()=>setDeck(d=>d==='pending'?'late':d),220)
   return ()=>clearTimeout(timer)
 },[deck])
 return <View testID="terrace" pointerEvents="none" style={{width:size,height:size,position:'absolute',top:0,left:0}}>
   {(deck==='late'||deck==='failed')&&valley!=='failed'&&
    <Cell name={'realm/atlas/valley-'+Math.floor(world/2)} index={world%2*4} rows={2} size={size}
     hide={valley!=='loaded'} loaded={()=>{setValley('loaded');ready?.()}} error={()=>{setValley('failed');ready?.()}}/>}
   {deck!=='loaded'&&valley!=='loaded'&&<Stand size={size}/>}
   {deck!=='failed'&&<Image accessible={false} fadeDuration={0} resizeMode="stretch"
     source={art['realm/deck-'+world]} onError={()=>setDeck('failed')}
     onLoad={()=>{setDeck('loaded');ready?.()}} style={{...fill,width:size,height:size,opacity:deck==='loaded'?1:0}}/>}
 </View>
}

// x,y, horizontal and vertical radii and centre opacity, relative to the deck.
const contacts:Record<GameId|'result',number[][]>={
 lockpick:[[.497,.63,.42,.078,.57],[.5,.654,.435,.023,.82]],
 scale:[[.304,.621,.147,.036,.22],[.29,.627,.085,.014,.72],[.589,.58,.158,.04,.24],
   [.488,.585,.043,.012,.6],[.647,.599,.04,.013,.61],[.566,.57,.042,.013,.49]],
 result:[[.51,.603,.26,.054,.46],[.478,.611,.121,.024,.54],[.426,.621,.054,.015,.74],[.522,.61,.052,.017,.67]],
 perfect:[[.516,.619,.255,.054,.41],[.498,.63,.13,.021,.64]],
 line:[[.506,.64,.401,.057,.47],[.5,.649,.415,.017,.75]],
 lasso:[[.493,.6,.309,.067,.4],[.462,.574,.136,.026,.6],[.66,.65,.097,.016,.62]],
 touchdown:[[.505,.628,.16,.037,.54],[.501,.627,.042,.016,.71]],
 top:[[.513,.609,.29,.059,.5],[.5,.61,.163,.038,.72],[.5,.622,.111,.018,.64]],
 nobody:[[.492,.608,.323,.057,.43],[.5,.625,.145,.024,.59],[.26,.525,.119,.027,.55],[.74,.525,.119,.027,.55]]
}
export function Contact({game,size}:{game:GameId|'result',size:number}){
 return <>{contacts[game].map(([x,y,w,h,a],i)=>
  <Image key={i} accessible={false} source={art['games/contact']} fadeDuration={0} resizeMode="stretch"
   style={{position:'absolute',left:(x-w)*size,top:(y-h)*size,width:2*w*size,height:2*h*size,opacity:a}}/>
 )}</>
}
export function TerraceClock({size,loaded,run=true}:{size:number,loaded?:Ready,run?:boolean}){
 const {calm,reduced}=useScreen()
 const turn=useRef(new Animated.Value(0)).current
 useEffect(()=>{
   if(!run||calm||reduced)return
   const loop=Animated.loop(Animated.timing(turn,{toValue:1,duration:10500,easing:Easing.linear,useNativeDriver:Platform.OS!=='web'}))
   loop.start()
   return ()=>loop.stop()
 },[calm,reduced,run,turn])
 const face={position:'absolute' as const,left:.225*size,top:.292*size,width:size*.55,height:size*.55,alignItems:'center' as const}
 return <>
   <Image accessible={false} source={art['games/stopwatch']} fadeDuration={0} style={{width:size,height:size}} onLoad={()=>loaded?.('games/stopwatch')}/>
   <View style={{...face,transform:[{rotate:'-53deg'}]}}><View style={{width:size*.044,height:size*.21,marginTop:size*.09,backgroundColor:ink,borderRadius:4}}/></View>
   <Animated.View style={{...face,transform:[{rotate:turn.interpolate({inputRange:[0,1],outputRange:['45deg','405deg']})}]}}>
    <View style={{width:size*.029,height:size*.34,backgroundColor:'#C22337',borderRadius:4}}/>
   </Animated.View>
   <View style={{position:'absolute',width:size*.08,height:size*.08,borderRadius:size,left:.46*size,top:.528*size,backgroundColor:ink}}/>
 </>
}

type DisplayProps={size:number,run:boolean,loaded:Ready}
function Ovation({size,run,loaded}:DisplayProps){
 const t=useTimeline(2600,run,true,12)
 return <>{['bravo','respect','wow'].map((name,i)=>{
   const n=i===2?.51:.38,at=i===2?.5:i===0?.26:.74
   const frame=Math.max(0,Math.min(11,Math.floor((t*2.6-i*.28)*12)))
   return <View key={name} style={{position:'absolute',left:(at-n/2)*size,top:(i===2?.172:.19)*size}}>
     <Cell name={'divine/'+name} size={n*size} index={frame} loaded={loaded}/>
   </View>
 })}</>
}

// The original cat and ball face the opposite way. Only use those two
// stills on failure. The new poster matches the first film pose exactly.
function PipAndBall({size,run,loaded}:DisplayProps){
 const {reduced}=useScreen()
 const [request,begin]=useState(false),[decoded,show]=useState(false),[failed,backup]=useState(false)
 const old=useRef(new Set<string>()).current
 useEffect(()=>{
   if(!run||reduced||failed)return
   // Don't spend the player's data on a film during a quick pass through Play.
   const timer=setTimeout(()=>begin(true),210)
   return ()=>clearTimeout(timer)
 },[run,reduced,failed])
 const t=useTimeline(16000/12,run&&decoded&&!reduced,false,12)
 if(failed){
   const ready=(name:string)=>{old.add(name);if(old.size===2)loaded('scale')}
   return <>
     <Contact game="scale" size={size}/>
     <Prop name="scale/ball" size={.29} x={.29} y={.5} unit={size} loaded={ready}/>
     <Prop name="scale/cat" size={.46} x={.61} y={.407} unit={size} loaded={ready}/>
   </>
 }
 const width=size*.75,height=size*.5
 return <View testID="preview-paw" style={{position:'absolute',left:size*.140625,top:size*.1875,width,height}}>
   {(reduced||!decoded)&&<Image accessible={false} resizeMode="stretch" fadeDuration={0}
     source={art[reduced?'games/paw-rest':'games/paw-start']} style={{...fill,width,height}}
     onLoad={()=>loaded('scale')} onError={()=>backup(true)}/>}
   {!reduced&&request&&<Cell key="motion" name="games/paw-tap" hide={!decoded} loaded={()=>show(true)} rows={4} size={width}
    ratio={2/3} index={Math.min(15,Math.floor(t*16))}/>}
 </View>
}

function Balance({size,run,loaded}:DisplayProps){
 const t=useTimeline(16000/12,run,false,12)
 return <View testID="preview-balance" style={{position:'absolute',left:.18*size,top:.023*size}}>
   <Cell name="games/balance" size={.64*size} rows={4} loaded={loaded} index={Math.min(15,Math.floor(t*16))}/>
 </View>
}

function Prop({name,size,x,y,unit,loaded,id}:{name:string,size:number,x:number,y:number,unit:number,loaded:Ready,id?:string}){
 return <Image accessible={false} source={art[name]} resizeMode="contain" fadeDuration={0}
    onLoad={()=>loaded(id??name)} style={{width:unit*size,height:unit*size,
     position:'absolute',left:(x-size/2)*unit,top:(y-size/2)*unit}}/>
}

function Crown({size:s,run,loaded}:DisplayProps){
 const {locale}=useScreen()
 // A display word only. No live board or ticket is consulted.
 const word=locale==='sr'?'КРУНА':locale==='bs'||locale==='hr'?'KRUNA':'CROWN'
 const t=useTimeline(910,run,false,30)
 return <>
   <Prop name="games/display-vault" unit={s} size={.604} x={.5} y={.351} loaded={loaded}/>
   <View style={{position:'absolute',top:s*.294,left:s*.25,width:s*.5,height:s*.151,flexDirection:'row'}}>
    {[...word].map((letter,i)=>{
     const u=Math.max(0,Math.min(1,(t*910-i*106)/435))
     const offset=(1-u)**3*2
     return <View key={i} style={{...center,width:s*.10}}>
       <Prop name={i===0||i===4?'games/locked':'games/dial'} unit={s} size={.159} x={.05} y={.075} id={'wheel'+i} loaded={loaded}/>
       <View style={{...center,width:s*.098,height:s*.112,overflow:'hidden'}}>
         {[0,1,2].map(j=>j&&offset<j-1?null:<View key={j} style={{...center,position:'absolute',width:s*.098,height:s*.112,
           top:s*.115*(j-offset),opacity:1-.6*Math.min(1,Math.abs(j-offset))}}>
           <T verbatim title size={s*.062} color={ink} style={{fontSize:s*.077,lineHeight:s*.105}}>{j?word[(i+j)%5]:letter}</T>
         </View>)}
       </View>
     </View>
    })}
   </View>
 </>
}

// Follow the same numbered route on every visit, with a brief pause to read
// the completed line. The chalk tip stays at the advancing end of the mark.
const route=[0,1,2,5,4,3,6,7,8]
function Slate({size:s,run,loaded}:DisplayProps){
 const t=useTimeline(1680,run,false,30)
 const d=Math.min(8,t*9.6),lift=1-(1-Math.max(0,t*6-5))**2
 const a=route[Math.floor(d)],b=route[Math.ceil(d)],f=d%1
 const col=(a%3)*(1-f)+(b%3)*f,row=Math.floor(a/3)*(1-f)+Math.floor(b/3)*f
 return <>
   <Prop name="games/slate" unit={s} size={.57} x={.5} y={.365} loaded={loaded}/>
   {route.map((cell,i)=>{
     const x=cell%3,y=Math.floor(cell/3),bend=i===2||i===5
     const length=.135*Math.max(0,Math.min(1,d-i))
     return <View key={cell} style={{...center,position:'absolute',left:s*(.315+x*.135),top:s*(.182+y*.135),height:s*.10,width:s*.10}}>
       {length>0&&<View style={{position:'absolute',backgroundColor:'#F4F4D6',width:s*(bend?.025:length),height:s*(bend?length:.025),left:s*(bend?.037:y===1?.05-length:.05),top:s*(bend?.05:.037)}}/>}
       <View style={{...center,width:s*.089,height:s*.089,borderRadius:s,backgroundColor:i%4===0?'#FFE887':d>=i?'#56CAB1':'#62928E'}}>
        {s>197&&i%4===0&&<T title size={s*.063}>{1+i/4}</T>}
       </View>
     </View>
   })}
   <Prop name="games/chalk" unit={s} size={.226} x={.45+col*.135+lift*.05} y={.151+row*.135+lift*.07} loaded={loaded}/>
 </>
}

function Puzzle({game,...props}:DisplayProps&{game:GameId}){
 const {size,loaded}=props
 const item=(name:string,width:number,x:number,y:number)=>
   <Prop name={name} unit={size} size={width} x={x} y={y} loaded={loaded}/>
 switch(game){
  case 'nobody':return <Ovation {...props}/>
  case 'scale':return <PipAndBall {...props}/>
  case 'perfect':return <View style={{position:'absolute',top:.08*size,left:.21*size}}><TerraceClock {...props} size={size*.58}/></View>
  case 'touchdown':return <>{item('games/parachute',.49,.5,.3)}{item('touchdown/pin',.155,.5,.574)}</>
  case 'lockpick':return <Crown {...props}/>
  case 'line':return <Slate {...props}/>
  case 'lasso':return item('games/rope',.61,.51,.368)
  case 'top':return <Balance {...props}/>
 }
}

const pieces:Record<GameId,number>={nobody:3,scale:1,perfect:1,touchdown:2,lockpick:6,line:2,lasso:1,top:1}
const DisplayPiece=React.memo(function DisplayPiece({game,size,ground,active,remember}:{
 game:GameId,size:number,ground:boolean,active:boolean,remember:(game:GameId)=>void
}){
 const {reduced}=useScreen()
 const seen=useRef(new Set<string>()).current
 const [complete,show]=useState(false)
 const loaded=useCallback((name:string)=>{
   seen.add(name)
   if(seen.size===pieces[game])show(true)
 },[game,seen])
 const ready=complete&&ground&&active
 useEffect(()=>{
   if(ready&&Platform.OS==='web')remember(game)
 },[ready,remember,game])
 const arrive=useRef(new Animated.Value(reduced?1:0)).current
 useEffect(()=>{
  if(!ready)return
  if(reduced){arrive.setValue(1);return}
  const anim=Animated.timing(arrive,{toValue:1,duration:180,easing:Easing.out(Easing.cubic),useNativeDriver:Platform.OS!=='web'})
  anim.start()
  return ()=>anim.stop()
 },[arrive,reduced,ready])
 return <>
   {active&&!ready&&<View testID="preview-symbol" style={{position:'absolute',left:size*.305,top:size*.207}}>
     <Miniature game={game} size={size*.39}/>
   </View>}
   <Animated.View testID={active?'preview-pieces':undefined} style={{...fill,display:active?'flex':'none',opacity:ready?1:0,transform:[
    {translateY:arrive.interpolate({inputRange:[0,1],outputRange:[-size*.032,0]})},
    {scale:arrive.interpolate({inputRange:[0,1],outputRange:[.965,1]})}]}}>
     {game!=='scale'&&<Contact game={game} size={size}/>}
     <Puzzle game={game} size={size} run={ready} loaded={loaded}/>
   </Animated.View>
 </>
})

export function ArcadeDisplay({game,size,world}:{game:GameId,size:number,world:number}){
 const [base,setBase]=useState<number>()
 // A loaded display lives only for this Play visit. A hidden display has no
 // active clocks. A rapid pass through a pending game retains no pieces.
 const [shown,setShown]=useState<GameId[]>([])
 const remember=useCallback((id:GameId)=>setShown(items=>items.includes(id)?items:items.concat(id)),[])
 const mounted=shown.includes(game)?shown:shown.concat(game)
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
  aria-hidden style={{width:size,height:size*.914}}>
   <TerraceBase key={world} size={size} world={world} ready={()=>setBase(world)}/>
   {mounted.map(id=><DisplayPiece key={id} game={id} size={size} active={id===game} remember={remember} ground={world===base}/>)}
 </View>
}
