import React,{useEffect,useRef,useState} from 'react'
import {Image,Platform,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {CLUE_SET,CLUE_VALUES,dealClue,playClue,type ClueAction} from '../packages/game-core/cluefall'
import type {Locale} from '../packages/game-core/common'
import {chain} from '../packages/game-core/scale'
import {translate} from './words'
import {Back} from './Chrome'
import {horizonSource} from './Realms'
import {T,Tap,Pic,fill,center,row,spread,useScreen,ink,white} from './ui'

const terms={
 en:{name:'Cluefall',more:'Next clue',last:'Pick a picture',next:'Next riddle',again:'New set',points:'pts',right:'Correct',wrong:'Your pick'},
 bs:{name:'Tragovi',more:'Novi trag',last:'Odaberi sliku',next:'Nova zagonetka',again:'Novi set',points:'bod.',right:'Tačno',wrong:'Tvoj izbor'},
 hr:{name:'Tragovi',more:'Novi trag',last:'Odaberi sliku',next:'Nova zagonetka',again:'Novi set',points:'bod.',right:'Točno',wrong:'Tvoj izbor'},
 sr:{name:'Трагови',more:'Нови траг',last:'Одабери слику',next:'Нова загонетка',again:'Нов сет',points:'бод.',right:'Тачно',wrong:'Твој избор'}
}
const amber='#FFDC7C',jade='#72F5D7'
type Props={seed:number,locale:Locale,onExit:()=>void}

export function Cluefall({seed,locale,onExit}:Props){
 const {w,h,large,tap}=useScreen()
 const t=terms[locale],split=w>=550&&h<530
 const width=split?w:Math.min(w,520),height=Math.min(h,920)
 const tight=split?h<310:h<660
 const pad=split?7:w<360?10:16,gap=tight?7:12
 const rail=split?Math.round(width*.45):width-pad*2
 const boardW=split?width-rail-2*pad-gap:rail
 const header=tight?44:56,foot=tight?46:56
 const copy=split?height-header-foot-2*(pad+gap):tight?large?148:132:large?174:162
 const boardH=height-2*pad-(split?0:header+copy+foot+3*gap)
 const tileW=(boardW-gap)/2,tileH=(boardH-gap)/2
 const labelSize=tileW<184?15:18
 const twoLines=tileW<(large?242:209)
 const labelH=(twoLines?2:1)*Math.ceil(labelSize*(large?1.47:1.28))
 const size=Math.floor(Math.min(tileW-18,tileH-labelH-16,172))
 const [turn,setTurn]=useState(()=>dealClue(seed))
 const current=useRef(turn),changed=useRef(0)
 const done=turn.pick!==undefined,number=turn.index%CLUE_SET+1
 const {card,step}=turn
 const word=(id:string)=>translate(locale,chain.find(o=>o.id===id)!.name)
 // Reject stale callbacks before they can cross a turn boundary. The two
 // actions sharing the bottom control also ignore a second physical tap.
 function act(action:ClueAction,press=false){
   if(current.current!==turn)return
   if(press&&action.type!=='answer'&&Date.now()<changed.current)return
   const next=playClue(turn,action)
   if(next===turn)return
   current.current=next
   changed.current=press&&action.type!=='answer'?Date.now()+240:0
   tap(action.type==='answer'?next.score?'good-hit':'key-card':action.type==='more'?'key-review':'key-primary')
   setTurn(next)
 }
 useEffect(()=>{
   if(Platform.OS!=='web')return
   const key=(e:KeyboardEvent)=>{
     if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
     const k=e.key.toLowerCase()
     if(k==='enter'&&e.target instanceof Element&&e.target.closest('[role="button"],button')){
       if(e.repeat)e.preventDefault()
       return
     }
     if(!['1','2','3','4','h','escape','enter'].includes(k))return
     e.preventDefault()
     if(e.repeat)return
     if(k==='escape'){tap('key-dismiss');onExit()}
     else if(k==='h')act({type:'more'})
     else if(k==='enter')act({type:'next'})
     else act({type:'answer',id:turn.options[Number(k)-1]})
   }
   window.addEventListener('keydown',key)
   return ()=>window.removeEventListener('keydown',key)
 })
 const title=<View style={{...spread,height:header,width:rail}}>
   <Back testID="clue-back" onPress={onExit}/>
   <View style={{...row,gap:6}}>
     {(!split||rail>340)&&<T verbatim title size={tight?19:24} color={white}>{t.name}</T>}
     <T title size={16} color="#C8E9FF">{number}/{CLUE_SET}</T>
   </View>
   <View style={{...row,backgroundColor:'#0C2046',borderRadius:18,paddingHorizontal:10,height:34}}>
     <T title size={16} color={amber} testID="clue-total">{turn.total} / {CLUE_SET*100}</T>
   </View>
 </View>
 const prompt=<View accessibilityLiveRegion="polite" style={{...center,width:rail,height:copy,paddingHorizontal:tight?7:14,
    borderRadius:tight?18:24,borderWidth:1,borderColor:'#74EBE363',backgroundColor:'#0A2042DD',gap:tight?4:9}}>
   <View style={{...row,gap:8}}>
     {done?<T verbatim title size={15} style={{flexShrink:1}} color={turn.score?jade:amber}>{word(card.answer)}</T>:
      <View style={{...row,gap:7}}>{CLUE_VALUES.map((v,i)=><View key={v} style={{height:9,width:9,transform:[{rotate:'45deg'}],
        backgroundColor:i<=step?amber:'#36537B',borderWidth:1,borderColor:i<=step?'#FFF2BE':'#86A5CD',borderRadius:2}}/>)}</View>}
     <T verbatim title size={tight?17:20} color={amber} testID="clue-value">{turn.score??CLUE_VALUES[step]} {t.points}</T>
   </View>
   <View testID="clue-line">{!done?<T verbatim size={tight?large?17:20:24} title color={white}>{card.lines[locale][step]}</T>:
    <T testID="clue-why" verbatim size={tight?15:18} color={white}>{card.why[locale]}</T>}</View>
 </View>
 const panel=<View style={{width:boardW,height:boardH,gap}}>
   {[0,2].map(start=><View key={start} style={{...row,gap}}>
    {turn.options.slice(start,start+2).map((id,i)=>{
     const correct=done&&id===card.answer,wrong=done&&!correct&&id===turn.pick
     const marker=correct?'✓':wrong?'×':String(start+i+1)
     const name=word(id),rank=correct?t.right:wrong?t.wrong:marker
     const color=correct?'#07584A':wrong?'#86374C':ink
     return <Tap key={id} testID={'clue-option-'+(start+i)} quiet verbatim label={rank+' · '+name} disabled={done}
       onPress={()=>act({type:'answer',id},true)}
       style={{...center,width:tileW,height:tileH,borderRadius:tight?17:23,backgroundColor:correct?'#069C89':wrong?'#A94F60':'#659BBD',
        paddingBottom:4,...(done?{opacity:correct||wrong?1:.62}:{})}}>
       <LinearGradient colors={correct?['#EAFFF4','#92F2D9']:wrong?['#FFF1E5','#FFD3CC']:['#FCFDFF','#CFE8FD']}
         style={{...center,borderRadius:tight?16:22,width:tileW,height:tileH-4,borderColor:correct?'#4CFFCF':white,borderWidth:1.4}}>
         <Pic size={size} name={'scale/'+id}/>
         <View style={{...center,position:'absolute',top:5,left:5,width:24,height:24,borderRadius:12,backgroundColor:correct||wrong?color:'#E1EFFA'}}>
           <T title size={16} color={correct||wrong?white:'#3B6080'}>{marker}</T>
         </View>
         <View style={{...center,width:tileW-10,height:labelH}}>
           <T verbatim title size={labelSize} color={color}>{name}</T>
         </View>
       </LinearGradient>
     </Tap>
    })}
   </View>)}
 </View>
 const cta=done?number===CLUE_SET?t.again:t.next:step===2?t.last:t.more+'  ·  '+CLUE_VALUES[step+1]+' '+t.points
 const button=!done&&step===2?<View style={{...center,width:rail,height:foot}}>
   <T verbatim title size={18} color={white}>{cta}</T>
 </View>:<Tap testID={done?'clue-next':'clue-more'} verbatim quiet raised={done} face={done?undefined:'slate'} label={cta}
   onPress={()=>act({type:done?'next':'more'},true)} style={{width:rail,height:foot}}>
   <T verbatim title size={tight?17:20} color={done?ink:white}>{cta}</T>
 </Tap>
 return <View style={{...center,flex:1,backgroundColor:'#0B1D3D'}}>
   <Image accessible={false} fadeDuration={0} source={horizonSource(2,'noon')} style={{...fill,width:w,height:h}}/>
   <LinearGradient colors={['#07325697','#11316ECD','#05152FEF']} style={fill}/>
   <View style={{width,height,padding:pad,flexDirection:split?'row':'column',gap}}>
     {split?<View style={{width:rail,gap}}>{title}{prompt}{button}</View>:<>{title}{prompt}</>}
     {panel}{!split&&button}
   </View>
 </View>
}
