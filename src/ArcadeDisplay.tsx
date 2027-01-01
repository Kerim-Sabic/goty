import React,{useEffect,useRef} from 'react'
import {Animated,Easing,Platform,View} from 'react-native'
import type {GameId} from '../packages/game-core/common'
import {Pic,T,center,ink,useScreen} from './ui'
import {Frame,useTimeline} from './Motion'

export const gameProps:Record<GameId,string>={
 nobody:'icons/hand',lockpick:'games/locked',scale:'scale/cat',touchdown:'games/parachute',
 lasso:'games/rope',line:'games/chalk',perfect:'games/stopwatch',top:'games/scales'
}

// Keep the stage in the realm from which the player entered. The grass is
// centered 60% down each frame. Art and game controls never share hit targets.
export function TerraceBase({size,world}:{size:number,world:number}){
 const cell=world*4
 return <Frame name={'realm/atlas/valley-'+Math.floor(cell/8)} rows={2} size={size}
   index={cell%8} style={{position:'absolute',top:0,left:0}}/>
}

export function TerraceClock({size}:{size:number}){
 const {calm,reduced}=useScreen()
 const turn=useRef(new Animated.Value(0)).current
 useEffect(()=>{
   if(calm||reduced)return
   const loop=Animated.loop(Animated.timing(turn,{toValue:1,duration:10500,easing:Easing.linear,useNativeDriver:Platform.OS!=='web'}))
   loop.start()
   return ()=>loop.stop()
 },[calm,reduced,turn])
 const face={position:'absolute' as const,left:.225*size,top:.292*size,width:size*.55,height:size*.55,alignItems:'center' as const}
 return <>
   <Pic name="games/stopwatch" size={size}/>
   <View style={{...face,transform:[{rotate:'-53deg'}]}}><View style={{width:size*.044,height:size*.21,marginTop:size*.09,backgroundColor:ink,borderRadius:4}}/></View>
   <Animated.View style={{...face,transform:[{rotate:turn.interpolate({inputRange:[0,1],outputRange:['45deg','405deg']})}]}}>
    <View style={{width:size*.029,height:size*.34,backgroundColor:'#C22337',borderRadius:4}}/>
   </Animated.View>
   <View style={{position:'absolute',width:size*.08,height:size*.08,borderRadius:size,left:.46*size,top:.528*size,backgroundColor:ink}}/>
 </>
}
function Ovation({size}:{size:number}){
 const t=useTimeline(2600,true,true,12)
 return <>{['bravo','respect','wow'].map((name,i)=>{
   const n=i===2?.51:.38,at=i===2?.5:i===0?.26:.74
   const frame=Math.max(0,Math.min(11,Math.floor((t*2.6-i*.28)*12)))
   return <Frame key={name} name={'divine/'+name} size={n*size} index={frame}
    style={{position:'absolute',left:(at-n/2)*size,top:(i===2?.172:.19)*size}}/>
 })}</>
}
function Puzzle({game,size:s}:{game:GameId,size:number}){
 const {locale}=useScreen()
 const example=locale==='sr'?'КРУНА':locale==='bs'||locale==='hr'?'KRUNA':'CROWN'
 const item=(name:string,size:number,x:number,y:number)=><Pic name={name} size={s*size}
  style={{position:'absolute',left:(x-size/2)*s,top:(y-size/2)*s}}/>
 switch(game){
  case 'nobody':return <Ovation size={s}/>
  case 'scale':return <>{item('scale/ball',.29,.29,.5)}{item('scale/cat',.46,.61,.407)}</>
  case 'perfect':return <View style={{position:'absolute',top:.08*s,left:.21*s}}><TerraceClock size={s*.58}/></View>
  case 'touchdown':return <>{item('games/parachute',.49,.5,.3)}{item('touchdown/pin',.19,.5,.555)}</>
  case 'lockpick':return <>
   {item('games/vault',.604,.5,.355)}
   <View style={{position:'absolute',top:s*.299,left:s*.25,width:s*.5,height:s*.151,flexDirection:'row'}}>
    {[...example].map((letter,i)=><View key={letter} style={{...center,width:s*.10}}>
     {item(i===0||i===4?'games/locked':'games/dial',.159,.05,.075)}
     <T verbatim title size={s*.062} color={ink} style={{fontSize:s*.078,lineHeight:s*.13}}>{letter}</T>
    </View>)}
   </View>
  </>
  case 'line':return <>
    {item('games/slate',.57,.5,.37)}
    {[0,1,2,5,4,3,6,7,8].map((cell,i)=>{
     const x=cell%3,y=Math.floor(cell/3),end=i===8,bend=i===2||i===5
     return <View key={cell} style={{...center,position:'absolute',left:s*(.315+x*.135),top:s*(.182+y*.135),height:s*.10,width:s*.10}}>
       {!end&&<View style={{position:'absolute',backgroundColor:'#F4F4D6',width:s*(bend?.025:.14),height:s*(bend?.14:.025),left:s*(bend?.037:y===1?-.084:.05),top:s*(bend?.05:.037)}}/>}
       <View style={{...center,width:s*.089,height:s*.089,borderRadius:s,backgroundColor:i%4===0?'#FFE887':'#56CAB1'}}>
        {s>197&&i%4===0&&<T title size={s*.063}>{1+i/4}</T>}
       </View>
     </View>
    })}
    {item('games/chalk',.24,.742,.522)}
   </>
  case 'lasso':return item('games/rope',.61,.51,.368)
  case 'top':return <>{item('games/scales',.61,.5,.36)}{item('scale/duck',.15,.294,.333)}{item('scale/mug',.148,.707,.337)}</>
 }
}
export function ArcadeDisplay({game,size,world}:{game:GameId,size:number,world:number}){
 const {reduced}=useScreen()
 const arrive=useRef(new Animated.Value(reduced?1:0)).current
 useEffect(()=>{
  if(reduced){arrive.setValue(1);return}
  const anim=Animated.spring(arrive,{toValue:1,speed:29,bounciness:6,useNativeDriver:Platform.OS!=='web'})
  anim.start()
  return ()=>anim.stop()
 },[arrive,reduced])
 return <Animated.View pointerEvents="none" style={{width:size,height:size*.914,transform:[
   {translateY:arrive.interpolate({inputRange:[0,1],outputRange:[9,0]})},
   {scale:arrive.interpolate({inputRange:[0,1],outputRange:[.9,1]})}]}}>
   <TerraceBase size={size} world={world}/>
   <View style={{position:'absolute',top:size*.554,left:size*.233,width:size*.534,height:size*.102,borderRadius:size,backgroundColor:'#16112745'}}/>
   <Puzzle game={game} size={size}/>
 </Animated.View>
}
