import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Image,Modal,Platform,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {CLUE_SET,CLUE_VALUES,beginClueSession,playClue,type clueBook,type ClueAction,type ClueDeck} from '../packages/game-core/cluefall'
import {knowledgeLabel,knowledgeTopic,knowledgeSources} from '../packages/game-core/clueKnowledge'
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
const decks={
 en:{pictures:'Pics',knowledge:'Quiz',pick:'Pick an answer',answer:'Answer',miss:'Miss',rule:'Each extra clue costs 30 points. A miss scores zero.'},
 bs:{pictures:'Slike',knowledge:'Kviz',pick:'Odaberi odgovor',answer:'Odgovor',miss:'Netačno',rule:'Novi trag košta 30 bodova. Greška donosi nulu.'},
 hr:{pictures:'Slike',knowledge:'Kviz',pick:'Odaberi odgovor',answer:'Odgovor',miss:'Netočno',rule:'Novi trag košta 30 bodova. Pogreška donosi nulu.'},
 sr:{pictures:'Слике',knowledge:'Квиз',pick:'Одабери одговор',answer:'Одговор',miss:'Нетачно',rule:'Нови траг кошта 30 бодова. Грешка доноси нулу.'}
}
const trail={
 en:{review:'Review clues',short:'Clues',source:'Sources',close:'Close'},
 bs:{review:'Pregled tragova',short:'Tragovi',source:'Izvori',close:'Zatvori'},
 hr:{review:'Pregled tragova',short:'Tragovi',source:'Izvori',close:'Zatvori'},
 sr:{review:'Преглед трагова',short:'Трагови',source:'Извори',close:'Затвори'}
}
type Props={seed:number,locale:Locale,onExit:()=>void,initialDeck?:ClueDeck,book?:ReturnType<typeof clueBook>}

export function Cluefall(props:Props){
 return <Session key={props.seed+'-'+props.initialDeck+'-'+props.locale} {...props}/>
}
function Session({seed,locale,onExit,book,initialDeck='pictures'}:Props){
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
 const [session,setSession]=useState(()=>book?.read(locale,seed,initialDeck)??beginClueSession(seed,initialDeck))
 const [review,setReview]=useState(false)
 const notes=trail[locale]
 const current=useRef(session),changed=useRef(0)
 useLayoutEffect(()=>{book?.keep(locale,session)},[book,locale,session])
 const turn=session[session.active],quiz=session.active==='knowledge',d=decks[locale]
 function switchTo(active:ClueDeck){
   if(review||current.current!==session||active===session.active)return
   current.current={...session,active}
   changed.current=0
   tap('key-card')
   setSession(current.current)
 }
 const done=turn.pick!==undefined,number=turn.index%CLUE_SET+1
 const {card,step}=turn
 const showRule=quiz&&!split&&boardH>=280
 const smallCopy=tight||quiz&&copy<150
 const optionH=showRule?tileH-(52+gap)/2:tileH
 const word=(id:string)=>quiz?knowledgeLabel(id,locale):translate(locale,chain.find(o=>o.id===id)!.name)
 // Reject stale callbacks before they can cross a turn boundary. The two
 // actions sharing the bottom control also ignore a second physical tap.
 function act(action:ClueAction,press=false){
   if(review||current.current!==session)return
   if(press&&action.type!=='answer'&&Date.now()<changed.current)return
   const next=playClue(turn,action)
   if(next===turn)return
   current.current={...session,[session.active]:next}
   changed.current=press&&action.type!=='answer'?Date.now()+240:0
   tap(action.type==='answer'?next.score?'good-hit':'key-card':action.type==='more'?'key-review':'key-primary')
   setSession(current.current)
 }
 useEffect(()=>{
   if(Platform.OS!=='web'||review)return
   const key=(e:KeyboardEvent)=>{
     if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
     const k=e.key.toLowerCase()
     if(k==='enter'&&e.target instanceof Element&&e.target.closest('[role="button"]:not([aria-disabled="true"]),button:not(:disabled)')){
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
   <View style={{...row,backgroundColor:'#0C2046',borderRadius:15}}>
     {(['pictures','knowledge'] as const).map(deck=>{
       const selected=deck===session.active
       return <Tap key={deck} quiet verbatim selected={selected} testID={'clue-'+deck} label={t.name+' · '+d[deck]}
         onPress={()=>switchTo(deck)} style={{...center,height:44,width:Math.min(102,(rail-138)/2),borderRadius:15,backgroundColor:selected?jade:'transparent'}}>
         <T verbatim title size={rail<300?15:17} color={selected?ink:white}>{d[deck]}</T>
       </Tap>
     })}
   </View>
   <View style={{...row,backgroundColor:'#0C2046',borderRadius:18,paddingHorizontal:6,height:34}}>
     <T title size={15} color={amber} testID="clue-total">{turn.total}/{CLUE_SET*100}</T>
   </View>
 </View>
 const prompt=<View accessibilityLiveRegion="polite" style={{...center,width:rail,height:copy,paddingHorizontal:tight?7:14,
    borderRadius:tight?18:24,borderWidth:1,borderColor:'#74EBE363',backgroundColor:'#0A2042DD',gap:tight?4:9}}>
   <View style={{...row,gap:8}}>
     <T title size={15} color="#C8E9FF">{number}/{CLUE_SET}</T>
     {done?<T verbatim title size={15} style={{flexShrink:1}} color={turn.score?jade:amber}>{quiz?(turn.score?t.right:d.miss):word(card.answer)}</T>:
      quiz?<T verbatim title size={15} style={{flexShrink:1}} color={jade}>{knowledgeTopic(card.answer,locale)}</T>:
      <View style={{...row,gap:7}}>{CLUE_VALUES.map((v,i)=><View key={v} style={{height:9,width:9,transform:[{rotate:'45deg'}],
        backgroundColor:i<=step?amber:'#36537B',borderWidth:1,borderColor:i<=step?'#FFF2BE':'#86A5CD',borderRadius:2}}/>)}</View>}
     <T verbatim title size={tight?17:20} color={amber} testID="clue-value">{turn.score??CLUE_VALUES[step]} {t.points}</T>
   </View>
   <View testID="clue-line" accessibilityLabel={quiz&&done?d.answer+' · '+word(card.answer)+'. '+card.why[locale]:undefined}>
    {!done?<T verbatim size={smallCopy?large?17:20:24} title color={white}>{card.lines[locale][step]}</T>:
    <T testID="clue-why" verbatim size={smallCopy?15:18} color={white}>{card.why[locale]}</T>}</View>
 </View>
 const panel=<View style={{width:boardW,height:boardH,gap}}>
   {[0,2].map(start=><View key={start} style={{...row,gap}}>
    {turn.options.slice(start,start+2).map((id,i)=>{
     const correct=done&&id===card.answer,wrong=done&&!correct&&id===turn.pick
     const marker=correct?'✓':wrong?'×':String(start+i+1)
     const name=word(id),rank=correct?t.right:wrong?t.wrong:marker
     const color=correct?'#07584A':wrong?'#86374C':ink
     return <Tap key={turn.index+'-'+id} testID={'clue-option-'+(start+i)} quiet verbatim label={rank+' · '+name} disabled={done}
       onPress={()=>act({type:'answer',id},true)}
       style={{...center,width:tileW,height:optionH,borderRadius:tight?17:23,backgroundColor:correct?'#069C89':wrong?'#A94F60':'#659BBD',
        paddingBottom:4,...(done?{opacity:correct||wrong?1:.62}:{})}}>
       <LinearGradient colors={correct?['#EAFFF4','#92F2D9']:wrong?['#FFF1E5','#FFD3CC']:['#FCFDFF','#CFE8FD']}
         style={{...center,borderRadius:tight?16:22,width:tileW,height:optionH-4,borderColor:correct?'#4CFFCF':white,borderWidth:1.4}}>
         {!quiz&&<Pic size={size} name={'scale/'+id}/>}
         <View style={{...center,...(quiz?{marginBottom:4}:{position:'absolute' as const,top:5,left:5}),width:24,height:24,borderRadius:12,backgroundColor:correct||wrong?color:'#E1EFFA'}}>
           <T title size={16} color={correct||wrong?white:'#3B6080'}>{marker}</T>
         </View>
         <View style={{...center,width:tileW-10,height:quiz?undefined:labelH}}>
           <T verbatim title size={quiz&&optionH>160?20:labelSize} color={color}>{name}</T>
         </View>
       </LinearGradient>
     </Tap>
    })}
   </View>)}
   {showRule&&<View style={{...center,width:boardW,height:52}}>
     <T testID="clue-tip" verbatim size={15} color={done?jade:white}>
       {done?d.answer+' · '+word(card.answer):d.rule}
     </T>
   </View>}
 </View>
 const cta=done?number===CLUE_SET?t.again:t.next:step===2?quiz?d.pick:t.last:t.more+'  −30  →  '+CLUE_VALUES[step+1]+' '+t.points
 const canReview=done||step>0,shown=done?3:step+1
 const buttonW=canReview?rail-gap-Math.min(112,Math.round(rail*.33)):rail
 const action=!done&&step===2?<View style={{...center,width:buttonW,height:foot}}>
   <T verbatim title size={18} color={white}>{cta}</T>
 </View>:<Tap key={session.active+'-'+turn.index+'-'+String(done)} testID={done?'clue-next':'clue-more'} verbatim quiet raised={done} face={done?undefined:'slate'} label={cta} hint={done?undefined:d.rule}
   onPress={()=>act({type:done?'next':'more'},true)} style={{width:buttonW,height:foot}}>
   <T verbatim title size={buttonW<300?15:tight?17:20} color={done?ink:white}>{cta}</T>
 </Tap>
 const button=<View style={{...row,gap,width:rail,height:foot}}>
   {canReview&&<Tap testID="clue-history" quiet verbatim label={notes.review+' · '+shown}
     onPress={()=>{if(current.current===session){tap('key-review');setReview(true)}}}
     style={{...center,width:rail-buttonW-gap,height:foot,borderWidth:1.3,borderColor:jade,borderRadius:16,backgroundColor:'#0A2042DD'}}>
     <T verbatim title size={15} color={jade}>{notes.short}</T>
   </Tap>}
   {action}
 </View>
 // The notebook has no stake-changing actions and never shows an unbought clue
 // or the source of a question in progress. The solved card unlocks all three.
 const close=()=>{setReview(false);tap('key-dismiss')}
 const notebook=review&&<Modal transparent visible onRequestClose={close} animationType="none">
   <View style={{...center,flex:1,backgroundColor:'#04162DCA'}}>
     <View accessibilityViewIsModal style={{width:Math.min(w-24,490),maxHeight:h-20,padding:12,gap:10,
       backgroundColor:'#0C2046',borderRadius:22,borderWidth:1.5,borderColor:jade}}>
       <ScrollView style={{flexShrink:1}} contentContainerStyle={{gap:11,padding:4}}>
         <T verbatim title color={amber} size={20}>{done?word(card.answer):notes.review}</T>
         {card.lines[locale].slice(0,shown).map((line,i)=><View key={i} style={{...row,gap:10,alignItems:'center'}}>
           <View style={{...center,borderRadius:16,width:30,height:30,backgroundColor:'#204475'}}>
             <T title size={16} color={jade}>{i+1}</T>
           </View>
           <T testID={'clue-note-'+i} verbatim style={{flex:1,textAlign:'left'}} size={16} color={white}>{line}</T>
         </View>)}
         {done&&<T verbatim color={amber} size={16}>{card.why[locale]}</T>}
         {quiz&&done&&<T testID="clue-sources" verbatim size={15} color="#C8E9FF">{notes.source+' · '+
           [...new Set(knowledgeSources(card.answer).map(url=>url.split('/')[2].replace(/^www\./,'')))].join(' · ')}</T>}
       </ScrollView>
       <Tap testID="clue-close" quiet raised verbatim label={notes.close} onPress={close} style={{height:46}}>
         <T title verbatim color={ink}>{notes.close}</T>
       </Tap>
     </View>
   </View>
 </Modal>
 return <View style={{...center,flex:1,backgroundColor:'#0B1D3D'}}>
   <Image accessible={false} fadeDuration={0} source={horizonSource(2,'noon')} style={{...fill,width:w,height:h}}/>
   <LinearGradient colors={['#07325697','#11316ECD','#05152FEF']} style={fill}/>
   <View style={{width,height,padding:pad,flexDirection:split?'row':'column',gap}}>
     {split?<View style={{width:rail,gap}}>{title}{prompt}{button}</View>:<>{title}{prompt}</>}
     {panel}{!split&&button}
   </View>
   {notebook}
 </View>
}
