import type {GestureResponderEvent,LayoutRectangle} from 'react-native'
import React,{useLayoutEffect,useEffect,useMemo,useRef,useState} from 'react'
import {AccessibilityInfo,Animated,Easing,Image,Keyboard,Platform,Pressable,Text,TextInput,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {PlayProps} from './play'
import {Back,navy} from './Chrome'
import {PuzzleCount} from './PuzzleCount'
import {art} from './art'
import {fx} from './sound'
import {Mark as InterfaceMark} from './Mark'
import {CastingFace,CTA,Tap,IconFace,Pic,Sky,T,center,fill,gold,ink,row,spread,useScreen,white} from './ui'
import {canReviewClues,clueRow} from '../packages/game-core/lockpickClues'
import type {Locale} from '../packages/game-core/common'
import {LOCKPICK_DIALS,lockpickGlyph,lockpickJoin,lockpickKey,lockpickKeys,lockpickLetters,lockpickRefusal,lockpickView,
  type LockpickMoves,type LockpickRound,type LockpickView,type Mark} from '../packages/game-core/lockpick'

// Anchors in art/games/build.py: vault.webp is 1170 x 1260 and takes 192 x 300
// drums at (89+200*i, 518). A drum sprite is 256 x 400 with a clear letter
// plate at (56,120) to (200,280).
const VAULT={w:1170,h:1260}
const DRUM={w:192,h:300,x:89,y:518,pitch:200}
const PLATE={x:56/256,y:120/400,w:144/256,h:160/400}
const KEYHOLE={x:585,y:243,r:81}
// The framed dial window alone, used once per lock in the four-lock rack.
const BAND={x:22,y:462,w:1126,h:410,r:46}
// The same window without its frame, for a rack that has little height: the dials come out a quarter larger.
const GLASS={x:62,y:506,w:1046,h:324,r:34}
const native=Platform.OS!=='web'
const violet='#6C4DF6'

type Copy={
  title:string,hint:string,hintFour:string,go:string,erase:string,next:string
  heard:(locked:number,loose:number)=>string,still:string,open:string,lost:string
  was:(word:string)=>string,tryOf:(n:number,max:number)=>string,goal:(n:number)=>string,worth:(n:number)=>string
  dial:(n:number)=>string,lock:(n:number)=>string,marks:Record<Mark|'empty'|'opened',string>
}
const copy:Record<Locale,Copy>={
  en:{title:'LOCKPICK',hint:'Type five letters. Gold stays. Move violet.',hintFour:'One word turns all four locks. Open them all.',
    go:'Try',erase:'Erase',next:'Continue',heard:(a,b)=>`Locked ${a} · Rattling ${b}`,still:'Nothing moved. Try other letters.',
    open:'The vault is open!',lost:'Out of tries.',was:w=>`The word was ${w}.`,tryOf:(n,max)=>`Try ${n} of ${max}`,
    goal:n=>`Goal ${n}`,worth:n=>`Worth ${n} points now`,dial:n=>`Dial ${n}`,lock:n=>`Lock ${n}`,
    marks:{lock:'locked',rattle:'rattles, belongs on another dial',none:'not in the lock',empty:'empty',opened:'open'}},
  bs:{title:'BRAVA',hint:'Upiši pet slova. Zlatno ostaje, ljubičasto premjesti.',hintFour:'Jedna riječ okreće sve četiri brave. Otvori ih sve.',
    go:'Probaj',erase:'Obriši',next:'Nastavi',heard:(a,b)=>`Zaključano ${a} · Zvecka ${b}`,still:'Ništa se nije pomjerilo. Probaj druga slova.',
    open:'Trezor je otvoren!',lost:'Nema više pokušaja.',was:w=>`Riječ je bila ${w}.`,tryOf:(n,max)=>`Pokušaj ${n} od ${max}`,
    goal:n=>`Cilj ${n}`,worth:n=>`Sada vrijedi ${n} bodova`,dial:n=>`Valjak ${n}`,lock:n=>`Brava ${n}`,
    marks:{lock:'zaključano',rattle:'zvecka, ide na drugi valjak',none:'nije u bravi',empty:'prazno',opened:'otvorena'}},
  hr:{title:'BRAVA',hint:'Upiši pet slova. Zlatno ostaje, ljubičasto premjesti.',hintFour:'Jedna riječ okreće sve četiri brave. Otvori ih sve.',
    go:'Probaj',erase:'Obriši',next:'Nastavi',heard:(a,b)=>`Zaključano ${a} · Zvecka ${b}`,still:'Ništa se nije pomaknulo. Probaj druga slova.',
    open:'Trezor je otvoren!',lost:'Nema više pokušaja.',was:w=>`Riječ je bila ${w}.`,tryOf:(n,max)=>`Pokušaj ${n} od ${max}`,
    goal:n=>`Cilj ${n}`,worth:n=>`Sada vrijedi ${n} bodova`,dial:n=>`Valjak ${n}`,lock:n=>`Brava ${n}`,
    marks:{lock:'zaključano',rattle:'zvecka, ide na drugi valjak',none:'nije u bravi',empty:'prazno',opened:'otvorena'}},
  sr:{title:'БРАВА',hint:'Унеси пет слова. Златно остаје, љубичасто помери.',hintFour:'Једна реч окреће све четири браве. Отвори их све.',
    go:'Пробај',erase:'Обриши',next:'Настави',heard:(a,b)=>`Закључано ${a} · Звецка ${b}`,still:'Ништа се није померило. Пробај друга слова.',
    open:'Трезор је отворен!',lost:'Нема више покушаја.',was:w=>`Реч је била ${w}.`,tryOf:(n,max)=>`Покушај ${n} од ${max}`,
    goal:n=>`Циљ ${n}`,worth:n=>`Сада вреди ${n} поена`,dial:n=>`Ваљак ${n}`,lock:n=>`Брава ${n}`,
    marks:{lock:'закључано',rattle:'звецка, иде на други ваљак',none:'није у брави',empty:'празно',opened:'отворена'}}
}

type Face={letter:string|null,state:'idle'|Mark}
const word=(letters:readonly string[])=>letters.map(lockpickGlyph).join('')

/** One brass drum. The gold sleeve drops over it like a pin when it locks. */
function Dial({width,face,turn,hop,cursor,tags,motion,label,testID,review}:{
  review?:boolean
  width:number,face:Face,turn:number,hop:number,cursor:boolean,tags?:readonly string[],motion:boolean,label:string,testID?:string
}){
  const height=width*DRUM.h/DRUM.w
  const v=useRef({drop:new Animated.Value(face.state==='lock'?0:-1),violet:new Animated.Value(face.state==='rattle'?1:0),
    ink:new Animated.Value(face.state==='none'?.34:1),roll:new Animated.Value(0),punch:new Animated.Value(1),
    shake:new Animated.Value(0),flash:new Animated.Value(0),jump:new Animated.Value(0),caret:new Animated.Value(cursor?1:0)}).current
  const was=useRef({state:face.state,letter:face.letter,turn,hop})
  const go=(value:Animated.Value,toValue:number,duration:number,easing?:(n:number)=>number)=>
    Animated.timing(value,{toValue,duration,easing,useNativeDriver:native})
  useEffect(()=>{
    const before=was.current
    was.current={state:face.state,letter:face.letter,turn,hop}
    if(turn!==before.turn&&motion&&before.state==='idle'){
      // One full turn of the drum: the letter leaves upward and comes back from below.
      Animated.sequence([go(v.roll,-1,105,Easing.in(Easing.quad)),go(v.roll,1,0),go(v.roll,0,135,Easing.out(Easing.back(1.4)))]).start()
    }else if(face.letter!==before.letter&&face.letter&&face.state==='idle'&&motion){
      v.roll.setValue(.42)
      go(v.roll,0,90,Easing.out(Easing.quad)).start()
    }
    if(hop!==before.hop&&motion){
      Animated.sequence([go(v.jump,1,120,Easing.out(Easing.quad)),Animated.spring(v.jump,{toValue:0,speed:16,bounciness:12,useNativeDriver:native})]).start()
    }
    if(face.state===before.state)return
    if(face.state==='lock'){
      v.violet.setValue(0);v.ink.setValue(1)
      if(!motion){v.drop.setValue(0);return}
      Animated.sequence([go(v.drop,0,150,Easing.in(Easing.quad)),Animated.parallel([
        Animated.sequence([go(v.punch,1.08,55),Animated.spring(v.punch,{toValue:1,speed:26,bounciness:11,useNativeDriver:native})]),
        Animated.sequence([go(v.flash,.85,35),go(v.flash,0,260)])])]).start()
    }else if(face.state==='rattle'){
      v.drop.setValue(-1);v.ink.setValue(1)
      if(!motion){v.violet.setValue(1);return}
      Animated.parallel([go(v.violet,1,110),
        Animated.sequence([-1,1,-.75,.75,-.4,.4,0].map((x,i)=>go(v.shake,x,i?48:30)))]).start()
    }else if(face.state==='none'){
      v.drop.setValue(-1);v.violet.setValue(0)
      if(motion)go(v.ink,.34,170).start();else v.ink.setValue(.34)
    }else{
      v.drop.setValue(-1);v.violet.setValue(0);v.ink.setValue(1)
    }
  })
  useEffect(()=>{
    if(!cursor){v.caret.setValue(0);return}
    if(!motion){v.caret.setValue(1);return}
    const pulse=Animated.loop(Animated.sequence([go(v.caret,1,460),go(v.caret,.3,560)]))
    pulse.start()
    return ()=>pulse.stop()
  },[cursor,motion])
  const glyph=face.letter?lockpickGlyph(face.letter):''
  const size=width*106/DRUM.w*(glyph.length>1?.6:1)
  const plate={position:'absolute' as const,left:width*PLATE.x,top:height*PLATE.y,width:width*PLATE.w,height:height*PLATE.h}
  // A small drum has room for two letters at a readable size.
  const tagSize=15,pill=tagSize+5,tagRoom=width<46?2:3
  return <Animated.View testID={testID} accessible accessibilityLabel={label} style={{width,height,transform:[
    {translateY:v.jump.interpolate({inputRange:[0,1],outputRange:[0,-height*.09]})},
    {translateX:v.shake.interpolate({inputRange:[-1,1],outputRange:[-width*.06,width*.06]})},
    {rotate:v.shake.interpolate({inputRange:[-1,1],outputRange:['-3.5deg','3.5deg']})},{scale:v.punch}]}}>
    <Image accessible={false} source={art['games/dial']} fadeDuration={0} style={{position:'absolute',width,height}}/>
    <Animated.Image accessible={false} source={art['games/rattle']} fadeDuration={0} style={{position:'absolute',width,height,opacity:v.violet}}/>
    <View pointerEvents="none" style={{position:'absolute',width,height,overflow:'hidden'}}>
      <Animated.Image accessible={false} source={art['games/locked']} fadeDuration={0}
        style={{width,height,transform:[{translateY:v.drop.interpolate({inputRange:[-1,0],outputRange:[-height,0]})}]}}/>
    </View>
    <View pointerEvents="none" style={{...plate,...center,overflow:'hidden'}}>
      <Animated.Text allowFontScaling={false} style={{fontFamily:'Black',fontSize:size,lineHeight:size*1.16,color:ink,textAlign:'center',
        includeFontPadding:false,opacity:review&&face.state==='none'?.68:v.ink,transform:[{translateY:v.roll.interpolate({inputRange:[-1,1],outputRange:[-plate.height,plate.height]})}]}}>{glyph}</Animated.Text>
    </View>
    <Animated.View pointerEvents="none" style={{...plate,borderRadius:width*.07,backgroundColor:white,opacity:v.flash}}/>
    <Animated.View pointerEvents="none" style={{position:'absolute',left:plate.left-3,top:plate.top-3,width:plate.width+6,height:plate.height+6,
      borderRadius:width*.1,borderWidth:Math.max(2,width*.045),borderColor:gold,opacity:v.caret}}/>
    {!!tags?.length&&<View pointerEvents="none" style={{position:'absolute',left:0,right:0,top:height*.805-pill/2,alignItems:'center'}}>
      <View style={{...row,height:pill,borderRadius:pill/2,paddingHorizontal:5,gap:3,backgroundColor:'#24125A',borderWidth:1,borderColor:'#B9A6FF'}}>
        <Text allowFontScaling={false} numberOfLines={1} style={{fontFamily:'Onest',fontWeight:'700',fontSize:tagSize,lineHeight:tagSize+3,color:'#EDE7FF',includeFontPadding:false}}>
          {tags.slice(0,tagRoom).map(lockpickGlyph).join(' ')+(tags.length>tagRoom?'…':'')}</Text>
      </View>
    </View>}
  </Animated.View>
}

const burst=Array.from({length:12},(_,i)=>({angle:i/12*Math.PI*2+.26,reach:.24+(i%3)*.09,size:.02+(i%4)*.006,late:(i%4)*40}))
function Vault({width,faces,labels,turn,hop,cursor,tags,open,motion}:{
  width:number,faces:Face[],labels:string[],turn:number[],hop:number,cursor:number,tags:readonly (readonly string[])[],open:boolean,motion:boolean
}){
  const s=width/VAULT.w,height=VAULT.h*s,d=KEYHOLE.r*2*s
  const plug=useRef(new Animated.Value(0)).current,spark=useRef(new Animated.Value(0)).current
  useEffect(()=>{
    if(!open)return
    if(!motion){plug.setValue(1);return}
    Animated.parallel([Animated.timing(plug,{toValue:1,duration:620,delay:140,easing:Easing.out(Easing.back(1.5)),useNativeDriver:native}),
      Animated.timing(spark,{toValue:1,duration:900,delay:420,easing:Easing.out(Easing.cubic),useNativeDriver:native})]).start()
  },[open])
  return <View style={{width,height,boxShadow:'0 12px 26px rgba(3,9,22,0.6)'}}>
    <Image accessible={false} source={art['games/vault']} fadeDuration={0} style={{position:'absolute',width,height}}/>
    {faces.map((face,i)=><View key={i} style={{position:'absolute',left:(DRUM.x+DRUM.pitch*i)*s,top:DRUM.y*s}}>
      <Dial width={DRUM.w*s} face={face} turn={turn[i]} hop={hop} cursor={cursor===i} tags={tags[i]} motion={motion} label={labels[i]} testID={'dial-0-'+i}/>
    </View>)}
    {open&&<Animated.View pointerEvents="none" style={{position:'absolute',left:(KEYHOLE.x-KEYHOLE.r)*s,top:(KEYHOLE.y-KEYHOLE.r)*s,width:d,height:d,
      borderRadius:d/2,overflow:'hidden',transform:[{rotate:plug.interpolate({inputRange:[0,1],outputRange:['0deg','90deg']})}]}}>
      <Image accessible={false} source={art['games/vault']} fadeDuration={0} style={{position:'absolute',left:-(KEYHOLE.x-KEYHOLE.r)*s,top:-(KEYHOLE.y-KEYHOLE.r)*s,width,height}}/>
    </Animated.View>}
    {open&&motion&&burst.map((p,i)=><Animated.View key={i} pointerEvents="none" style={{position:'absolute',left:KEYHOLE.x*s-width*p.size/2,top:KEYHOLE.y*s-width*p.size/2,
      width:width*p.size,height:width*p.size,backgroundColor:i%3?gold:'#FFF6C8',opacity:spark.interpolate({inputRange:[0,.12,.7,1],outputRange:[0,1,.9,0]}),transform:[
        {translateX:spark.interpolate({inputRange:[0,1],outputRange:[0,Math.cos(p.angle)*width*p.reach]})},
        {translateY:spark.interpolate({inputRange:[0,1],outputRange:[0,Math.sin(p.angle)*width*p.reach+width*.05]})},
        {rotate:'45deg'},{scale:spark.interpolate({inputRange:[0,.25,1],outputRange:[.3,1.15,.5]})}]}}/>)}
  </View>
}

function Strip({width,band,index,faces,labels,turn,hop,motion,opened}:{width:number,band:typeof BAND,index:number,faces:Face[],labels:string[],turn:number[],hop:number,motion:boolean,opened:boolean}){
  const s=width/band.w,height=band.h*s
  // Only the picture is cropped. The dials sit beside the crop, not inside it.
  return <View style={{width,height,borderRadius:band.r*s,boxShadow:opened?'0 0 0 2px #FFD95A':'0 5px 10px rgba(3,9,22,0.5)'}}>
    <View pointerEvents="none" style={{position:'absolute',width,height,borderRadius:band.r*s,overflow:'hidden'}}>
      <Image accessible={false} source={art['games/vault']} fadeDuration={0} style={{position:'absolute',left:-band.x*s,top:-band.y*s,width:VAULT.w*s,height:VAULT.h*s}}/>
    </View>
    {faces.map((face,i)=><View key={i} style={{position:'absolute',left:(DRUM.x+DRUM.pitch*i-band.x)*s,top:(DRUM.y-band.y)*s}}>
      <Dial width={DRUM.w*s} face={face} turn={turn[i]} hop={hop} cursor={false} motion={motion} label={labels[i]} testID={'dial-'+index+'-'+i}/>
    </View>)}
    {/* The bare glass gets a brass edge in place of the frame that was cut away. */}
    {band===GLASS&&<View pointerEvents="none" style={{position:'absolute',width,height,borderRadius:band.r*s,borderWidth:1.5,borderColor:'#D9A441'}}/>}
  </View>
}

const tones={
  idle:{casting:'key-ivory',text:ink},
  lock:{casting:'key-gold',text:ink},
  rattle:{casting:'key-amethyst',text:white},
  none:{casting:'key-slate',text:'#B0BDD2'}
} as const
// Android sends subsequent fingers to the initial target. Anchor the grid
// once from that target, then use page deltas even if the first thumb moves.
// Layout events cache Yoga's actual row offsets, key sizes and gaps.
function useThumbs(disabled:boolean,width:number,height:number){
  const keys=useRef(new Map<string,{view:React.ComponentRef<typeof View>,land:()=>void,lift:()=>void}>()).current
  const rows=useRef(new Map<number,LayoutRectangle>()).current
  const cells=useRef(new Map<string,{row:number,rect:LayoutRectangle}>()).current
  const origin=useRef<{x:number,y:number}|null>(null)
  const fingers=useRef(new Map<number,string|undefined>()).current
  function bounds(letter:string){
    const cell=cells.get(letter),line=cell&&rows.get(cell.row)
    if(cell&&line)return {...cell.rect,x:line.x+cell.rect.x,y:line.y+cell.rect.y}
  }
  function start(event:GestureResponderEvent,targetKey?:string){
    if(disabled)return
    const e=event.nativeEvent
    if(native&&!origin.current){
      // A gap can target the grid itself. Never use a child's local offset
      // as the grid origin when that child's event bubbles.
      if(!targetKey&&event.target!==event.currentTarget)return
      const box=targetKey?bounds(targetKey):{x:0,y:0}
      const first=e.changedTouches.find(t=>t.identifier===e.identifier)??e.changedTouches[0]
      if(!box||!first)return
      origin.current={x:first.pageX-first.locationX-box.x,y:first.pageY-first.locationY-box.y}
    }
    for(const {identifier:id,pageX,pageY,target} of e.changedTouches){
      if(fingers.has(id))continue
      let letter:string|undefined
      if(native&&origin.current){
        const x=pageX-origin.current.x,y=pageY-origin.current.y
        for(const key of keys.keys()){
          const b=bounds(key)
          if(b&&x>=b.x&&x<b.x+b.width&&y>=b.y&&y<b.y+b.height){letter=key;break}
        }
      }else if(targetKey){
        // A browser may report several changed contacts to each target.
        const el=keys.get(targetKey)?.view as unknown as HTMLElement
        if(e.changedTouches.length>1&&!el?.contains(target as unknown as Node))continue
        letter=targetKey
      }
      fingers.set(id,letter)
      if(letter)keys.get(letter)?.land()
    }
  }
  function end({nativeEvent:e}:GestureResponderEvent){
    for(const {identifier:id} of e.changedTouches){
      const letter=fingers.get(id)
      fingers.delete(id)
      if(letter&&![...fingers.values()].includes(letter))keys.get(letter)?.lift()
    }
    if(native&&!e.touches.length)cancel()
    else if(!fingers.size)origin.current=null
  }
  function cancel(){
    for(const letter of fingers.values())if(letter)keys.get(letter)?.lift()
    fingers.clear()
    origin.current=null
  }
  useLayoutEffect(cancel,[disabled,width,height])
  return {keys,rows,cells,start,end,cancel}
}

function Key({letter,width,height,tone,pips,label,onPress,disabled,thumbs,line}:{
  letter:string,width:number,height:number,tone:Mark|'idle',pips?:(Mark|null|undefined)[],label:string,onPress:()=>void,disabled:boolean
  thumbs:ReturnType<typeof useThumbs>,line:number
}){
  const {reduced}=useScreen()
  const sink=useRef(new Animated.Value(0)).current
  const button=useRef<React.ComponentRef<typeof View>>(null)
  const c=tones[tone],glyph=lockpickGlyph(letter)
  const land=()=>{
    if(disabled)return
    onPress()
    if(!reduced)Animated.timing(sink,{toValue:2.5,duration:70,useNativeDriver:native}).start()
  }
  const lift=()=>{
    Animated.spring(sink,{toValue:0,speed:40,bounciness:6,useNativeDriver:native}).start()
  }
  useLayoutEffect(()=>{
    if(!button.current)return
    thumbs.keys.set(letter,{view:button.current,land,lift})
    return ()=>{thumbs.keys.delete(letter)}
  })
  // A compatibility mousedown after a touch has no new mouse pointerdown.
  // Pressability can also re-enter on a move, even seconds later.
  useLayoutEffect(()=>{
    if(native||!button.current)return
    const el=button.current as unknown as HTMLElement
    const down=(e:PointerEvent)=>{
      if(e.pointerType==='mouse'&&e.button===0)thumbs.keys.get(letter)?.land()
    }
    el.addEventListener('pointerdown',down)
    return ()=>el.removeEventListener('pointerdown',down)
  },[letter,thumbs.keys])
  return <Pressable ref={button} testID={'key-'+letter} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} focusable={false}
    {...(!native?{dataSet:{dialLetter:'true'}}:{})}
    onLayout={native?e=>{thumbs.cells.set(letter,{row:line,rect:e.nativeEvent.layout})}:undefined}
    onTouchStart={e=>thumbs.start(e,letter)}
    onTouchEnd={native?undefined:thumbs.end} onTouchCancel={native?undefined:thumbs.end}
    // Keyboard and assistive clicks have zero detail.
    onPress={e=>{
      const event=e?.nativeEvent as {changedTouches?:readonly unknown[],detail?:number}
      if(!disabled&&!event?.changedTouches?.length&&!event?.detail)onPress()
    }}
    onPressOut={lift}
    hitSlop={{top:3,bottom:3,left:2,right:2}} style={{width,height}}>
    <Animated.View pointerEvents="none" style={{flex:1,transform:[{translateY:sink.interpolate({inputRange:[0,5],outputRange:[0,2.5]})},{scaleY:sink.interpolate({inputRange:[0,5],outputRange:[1,1-5/height]})}]}}>
      {tone==='idle'?<View pointerEvents="none" style={{...fill,borderRadius:8,backgroundColor:'#9BA9BC'}}>
        <LinearGradient colors={['#FFFDF5','#F1E8D3']} style={{...fill,bottom:2,borderRadius:8,borderTopWidth:1,borderTopColor:'#FFF'}}/>
      </View>:<CastingFace name={c.casting}/>}
      <View style={{flex:1,...center,paddingBottom:pips?10:2}}>
        <T title size={glyph.length>1?Math.min(17,width*.45):Math.min(21,width*.59)} color={c.text} style={{lineHeight:26,...(width<32&&/[ЉЊЖШ]/i.test(glyph)?{fontSize:17}:{})}}>{glyph}</T>
        {/* One pin per lock, on a dark window so gold and violet read on any key colour. */}
        {pips&&<View style={{position:'absolute',bottom:2,...row,gap:2,height:10,paddingHorizontal:3,borderRadius:5,backgroundColor:'rgba(16,26,43,0.78)'}}>
          {pips.map((mark,i)=><View key={i} style={{width:5,height:5,borderRadius:mark==='lock'?1:3,opacity:mark===null?0:1,
            backgroundColor:mark==='lock'?gold:mark==='rattle'?'#B9A6FF':mark==='none'?'#62748E':'transparent',
            borderWidth:mark?0:1,borderColor:'#62748E'}}/>)}
        </View>}
      </View>
    </Animated.View>
  </Pressable>
}

// When a letter is still held, mobile browsers can omit the click for a second
// thumb. Keep ordinary presses (including keyboard and assistive clicks) with
// Pressable. Only take over an overlapping touch, on release inside its button.
function useSecondThumb(action:(()=>void)|undefined){
  const button=useRef<React.ComponentRef<typeof View>>(null),current=useRef(action)
  useLayoutEffect(()=>{current.current=action})
  useLayoutEffect(()=>{
    if(native||!button.current)return
    const el=button.current as unknown as HTMLElement
    let id:number|undefined
    const start=(e:TouchEvent)=>{
      if(e.touches.length>1&&id===undefined&&current.current)id=e.changedTouches[0]?.identifier
    }
    const finish=(e:TouchEvent)=>{
      if(id===undefined)return
      const touch=Array.from(e.changedTouches).find(t=>t.identifier===id)
      if(!touch)return
      id=undefined
      if(e.type==='touchcancel')return
      // Suppress any compatibility click for this touch only.
      if(e.cancelable)e.preventDefault()
      const r=el.getBoundingClientRect()
      if(touch.clientX>=r.left&&touch.clientX<r.right&&touch.clientY>=r.top&&touch.clientY<r.bottom)current.current?.()
    }
    el.addEventListener('touchstart',start,{passive:true})
    el.addEventListener('touchend',finish,{passive:false})
    el.addEventListener('touchcancel',finish)
    return ()=>{
      el.removeEventListener('touchstart',start)
      el.removeEventListener('touchend',finish)
      el.removeEventListener('touchcancel',finish)
    }
  },[])
  return button
}

const clues={
  en:{loose:'Still loose',history:'Review tries',extra:'extra copy',previous:'Previous try',close:'Close review'},
  bs:{loose:'Još zvecka',history:'Pregled pokušaja',extra:'višak',previous:'Prethodni pokušaj',close:'Zatvori pregled'},
  hr:{loose:'Još zvecka',history:'Pregled pokušaja',extra:'višak',previous:'Prethodni pokušaj',close:'Zatvori pregled'},
  sr:{loose:'Још звецка',history:'Преглед покушаја',extra:'вишак',previous:'Претходни покушај',close:'Затвори преглед'}
}

export function OpeningDials({letters,marks,width,locale,id}:{
  letters:readonly string[],marks?:readonly Mark[],width:number,locale:Locale,id:string
}){
  const c=copy[locale]
  return <View style={{...row,gap:2}}>
    {letters.map((letter,i)=>{
      const mark=marks?.[i]
      const extra=mark==='none'&&letters.some((x,j)=>letter===x&&marks?.[j]!=='none')
      return <Dial key={i} width={width} face={{letter,state:mark??'idle'}} turn={0} hop={0}
        cursor={false} motion={false} review={!!marks} testID={id+'-'+i}
        label={c.dial(i+1)+': '+lockpickGlyph(letter)+(mark?', '+(extra?clues[locale].extra:c.marks[mark]):'')}/>
    })}
  </View>
}

type LockpickProps=PlayProps<LockpickRound,LockpickMoves>&{practice?:{opening:readonly string[],compare:string}}
function Play({round,mode,locale,exit,finish,target,progress,practice}:LockpickProps){
  const {w:frame,h,reduced,calm,large,tap}=useScreen()
  const still=reduced||calm
  const eraseShift=useRef(new Animated.Value(0)).current
  const landscape=frame>=550&&h<530
  const low=landscape&&h<306
  const w=landscape?Math.max(294,Math.round(frame*.54)):frame
  const c=copy[locale]??copy.en,short=h<750,motion=!reduced&&!(practice&&calm)
  const four=round.locks>1
  const [guesses,setGuesses]=useState<string[][]>([])
  const [entry,setEntry]=useState<(string|null)[]>(()=>practice?[...practice.opening]:Array(LOCKPICK_DIALS).fill(null))
  // reading: the last word is still on the dials. typing: a new word is being entered.
  const [phase,setPhase]=useState<'typing'|'turning'|'reading'|'done'>('typing')
  const [shown,setShown]=useState(LOCKPICK_DIALS)
  const [turn,setTurn]=useState<number[]>(()=>Array(LOCKPICK_DIALS).fill(0))
  const [hop,setHop]=useState(0)
  const [stage,setStage]=useState({w,h:h-(short?48:56)-(short?270:300)})
  // The first hint can need a third line on a narrow phone. The row keeps the tallest height it
  // has had at this width, so the vault never changes size in the middle of a round.
  const [line,setLine]=useState({w,h:0})
  const timers=useRef<ReturnType<typeof setTimeout>[]>([]),ended=useRef(0)
  const view=useMemo(()=>lockpickView(round,guesses)!,[round,guesses])
  const before=useMemo(()=>lockpickView(round,guesses.slice(0,-1))!,[round,guesses])
  const last=guesses.at(-1)
  const [review,setReview]=useState(0)
  const recap=mode==='endless'&&canReviewClues(round,target)&&!!last&&(phase==='typing'||phase==='reading')
  const clue=clues[locale]??clues.en
  const history=useMemo(()=>{
    if(!recap||!review)return null
    const lock=lockpickView(round,guesses.slice(0,review))!.locks[0]
    return clueRow(guesses[review-1],lock)
  },[recap,review,round,guesses])
  useEffect(()=>()=>timers.current.forEach(clearTimeout),[])

  // With one lock, a locked dial is part of every later word and cannot be typed over.
  const fixed=(i:number)=>four?null:view.locks[0].dials[i]
  const slots=[0,1,2,3,4].filter(i=>fixed(i)===null)
  const typed=phase==='typing'?entry:Array<string|null>(LOCKPICK_DIALS).fill(null)
  const next=slots.find(i=>typed[i]===null)
  const full=phase==='typing'&&next===undefined

  function faces(n:number):Face[]{
    const lock=view.locks[n],old=before.locks[n]
    return [0,1,2,3,4].map(i=>{
      if(phase==='typing')return lock.dials[i]!==null?{letter:lock.dials[i],state:'lock'}:{letter:entry[i],state:'idle'}
      // While the dials turn, a dial keeps its old face until its own turn has landed.
      const settled=i<shown
      if(old.dials[i]!==null||(old.opened&&!settled))return {letter:old.dials[i],state:'lock'}
      if(!settled)return {letter:last![i],state:'idle'}
      if(lock.dials[i]!==null)return {letter:lock.dials[i],state:'lock'}
      return {letter:last![i],state:lock.marks?lock.marks[i]:'none'}
    })
  }
  const labels=(n:number,list:Face[])=>list.map((face,i)=>(four?c.lock(n+1)+', ':'')+c.dial(i+1)+': '+
    (face.letter?lockpickGlyph(face.letter)+(face.state==='idle'?'':', '+c.marks[face.state]):c.marks.empty))

  // Multiple touch events or a whole hardware-keyboard string may arrive before React renders.
  function edit(now:(string|null)[]){
    controls.current.last=now
    controls.current.phase='typing'
    setEntry(now)
    setPhase('typing')
  }
  function press(letter:string,joined=false){
    if(practice&&!guesses.length)return
    const active=controls.current
    if(active.phase==='turning'||active.phase==='done')return
    const now=[...active.last]
    if(joined){
      const at=slots.filter(i=>now[i]!==null).at(-1)
      if(at===undefined)return
      now[at]=letter
    }else{
      const at=slots.find(i=>now[i]===null)
      if(at===undefined)return
      now[at]=letter
    }
    fx('dial-turn',joined?1.08:1)
    edit(now)
  }
  function erase(){
    if(practice&&!guesses.length)return
    if(controls.current.phase!=='typing')return
    const current=controls.current.last
    const at=slots.filter(i=>current[i]!==null).at(-1)
    if(at===undefined)return
    fx('dial-turn',.8)
    edit(current.with(at,null))
  }
  function submit(){
    if(controls.current.phase!=='typing')return
    const tried=controls.current.last.map((x,i)=>fixed(i)??x!)
    if(lockpickRefusal(round,guesses,tried))return
    const all=[...guesses,tried],after=lockpickView(round,all)!
    // The loudest thing that happens on each dial, over all locks.
    const sound=[0,1,2,3,4].map(i=>{
      const marks=after.locks.map((lock,n)=>view.locks[n].opened||view.locks[n].dials[i]!==null?undefined:lock.marks![i])
      return marks.includes('lock')?'dial-locks':marks.includes('rattle')?'dial-rattles':marks.some(Boolean)?'':null
    })
    const end=()=>{
      setShown(LOCKPICK_DIALS)
      progress?.(after.count)
      if(after.over)ended.current=Date.now()
      if(after.solved){
        setPhase('done');setHop(n=>n+1)
        fx('vault-opens')
        timers.current.push(setTimeout(()=>fx(after.score>=85?'great-hit':'good-hit'),motion?520:60))
      }else if(after.over){setPhase('done');fx('miss')}
      else setPhase('reading')
    }
    controls.current.phase='turning'
    setReview(0)
    setGuesses(all)
    setEntry(Array(LOCKPICK_DIALS).fill(null))
    setPhase('turning')
    if(!motion){
      setShown(LOCKPICK_DIALS)
      const best=sound.includes('dial-locks')?'dial-locks':sound.includes('dial-rattles')?'dial-rattles':'miss'
      fx(best)
      end()
      return
    }
    setShown(0)
    let at=0
    sound.forEach((name,i)=>{
      if(name===null)return
      timers.current.push(setTimeout(()=>{fx('dial-turn',1+i*.04);setTurn(t=>t.with(i,t[i]+1))},at))
      timers.current.push(setTimeout(()=>{setShown(i+1);if(name)fx(name,1+i*.03)},at+235))
      at+=150
    })
    if(!sound.some(Boolean))timers.current.push(setTimeout(()=>fx('miss'),at+235))
    timers.current.push(setTimeout(end,at+330))
  }

  const canErase=phase==='typing'&&slots.some(i=>entry[i]!==null)
  const eraseButton=useSecondThumb(canErase?erase:undefined)
  const reviewButton=useRef<React.ComponentRef<typeof Pressable>>(null)
  const tryButton=useSecondThumb(full?()=>{tap('button');submit()}:undefined)
  const leave=()=>finish({guesses:guesses.map(g=>[...g])})
  const controls=useRef({press,erase,submit,leave,last:entry,slots,phase,locale})
  controls.current={press,erase,submit,leave,last:entry,slots,phase,locale}
  // Both hardware and touch choices commit once through the ordinary turn path.
  useLayoutEffect(()=>{
    if(!practice||guesses.length)return
    const t=setTimeout(()=>controls.current.submit(),0)
    return ()=>clearTimeout(t)
  },[practice,guesses.length])
  // A physical key: Enter tries the word, Backspace erases, l then j makes one lj dial.
  function key(value:string){
    const now=controls.current
    if(value==='Enter'){
      // After the round Enter continues, but not in the same breath as the last word.
      if(now.phase!=='done')now.submit();else if(Date.now()-ended.current>700)now.leave()
      return true
    }
    if(value==='Backspace'||value==='Delete'){now.erase();return true}
    const at=now.phase==='typing'?now.slots.filter(i=>now.last[i]!==null).at(-1):undefined
    const joined=at===undefined?null:lockpickJoin(now.locale,now.last[at],value)
    if(joined){now.press(joined,true);return true}
    const letter=lockpickKey(now.locale,value)
    if(!letter)return false
    now.press(letter)
    return true
  }
  useLayoutEffect(()=>{
    if(native||typeof window==='undefined')return
    let pointerKey:Element|null=null
    const pointer=(event:PointerEvent)=>{
      pointerKey=event.target instanceof Element?event.target.closest('[data-dial-letter]'):null
    }
    const down=(event:KeyboardEvent)=>{
      if(event.key==='Tab')pointerKey=null
      if(event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return
      // A button reached with Tab keeps its own Enter and Space.
      const held=document.activeElement as HTMLElement|null
      if((event.key==='Enter'||event.key===' ')&&held&&held!==document.body&&held.tabIndex>=0&&
        !(event.key==='Enter'&&held===pointerKey))return
      if(event.repeat&&event.key!=='Backspace'&&(event.key==='Enter'||event.key.length===1)){event.preventDefault();return}
      // Stop a letter key that was clicked before from also taking the same Enter.
      if(key(event.key)){
        if(held&&Object.is(held,reviewButton.current))held.blur()
        event.preventDefault();event.stopPropagation()
      }
    }
    window.addEventListener('pointerdown',pointer,true)
    window.addEventListener('keydown',down,true)
    return ()=>{
      window.removeEventListener('pointerdown',pointer,true)
      window.removeEventListener('keydown',down,true)
    }
  },[])

  // Four locks show the word being typed beside the status. Until the first letter the hint has
  // the row to itself. Beside the boxes only one short sentence fits, on a narrow phone none.
  const blank=phase==='typing'&&!guesses.length&&slots.every(i=>entry[i]===null)
  const boxes=four&&phase!=='done'&&!blank
  const first=(text:string)=>text.slice(0,text.indexOf('.')+1)||text
  const hint=low?({
    en:'Five letters. Gold stays, violet moves.',
    bs:'Pet slova. Zlatno ostaje, ljubičasto seli.',
    hr:'Pet slova. Zlatno ostaje, ljubičasto seli.',
    sr:'Пет слова. Златно остаје, љубичасто се помера.'
  }[locale]??c.hint):c.hint
  const loose=recap?view.locks[0].loose:[]
  const status=history?c.tryOf(review,guesses.length)+'. '+history.cells.map(({letter,extra,mark},i)=>
    c.dial(i+1)+' '+lockpickGlyph(letter)+' '+(extra?clue.extra:c.marks[mark])).join(', '):
    loose.length?clue.loose+' · '+loose.map(lockpickGlyph).join(' '):
    phase==='done'?(view.solved?c.open:four?c.lost:c.was(word(lockpickLetters(round.secrets[0],locale)))):
    phase==='typing'&&!guesses.length?(!four?hint:blank?low?first(c.hintFour):c.hintFour:w<380?' ':first(c.hintFour)):
    phase==='turning'?' ':(()=>{
      const fresh=view.count-before.count,loose=view.locks.reduce((sum,lock)=>sum+(lock.opened||!lock.marks?0:lock.marks.filter(m=>m==='rattle').length),0)
      return fresh+loose?c.heard(view.count,loose):four?first(c.still):c.still
    })()
  useEffect(()=>{if(Platform.OS==='ios'&&status.trim())AccessibilityInfo.announceForAccessibility(status)},[status])

  const keys=useMemo(()=>lockpickKeys(locale),[locale])
  const thumbs=useThumbs(phase==='turning'||phase==='done',frame,h)
  // The keyboard learns what a word did only once the dials have stopped.
  const seen=phase==='turning'?before:view
  const shut=seen.locks.filter(lock=>!lock.opened)
  const tone=(letter:string):Mark|'idle'=>{
    const marks=(shut.length?shut:seen.locks).map(lock=>lock.keys[letter])
    return marks.includes('rattle')?'rattle':marks.includes('lock')?'lock':marks.every(m=>m==='none')?'none':'idle'
  }
  const columns=10,gap=low||w<355?2:w<410?3:5
  // The shortest phones need every row of the screen for the vault: the keys stay finger height
  // and do not grow with large type.
  const cramped=h<600
  const board=Math.min(w-12,560),keyW=(board-(columns-1)*gap)/columns,keyH=(short?44:50)+(large&&!cramped?4:0)
  const top=short?48:56
  const vaultW=Math.max(low?120:150,Math.min(stage.w-12,(stage.h-8)*VAULT.w/VAULT.h,540))
  // The whole rack fits the stage: four windows and the gaps between them.
  const rackGap=cramped?4:6,stripH=(stage.h-(cramped?6:10)-3*rackGap)/4
  // A window too small to read loses its frame, which leaves more of its height to the dials.
  const band=stripH*BAND.w/BAND.h<190?GLASS:BAND
  const stripW=Math.max(110,Math.min(stage.w-92,stripH*band.w/band.h,470))
  const compact=(landscape?frame-w:w)<340
  const tryLabel={en:'Try',bs:'Pokušaj',hr:'Pokušaj',sr:'Покушај'}[locale]
  const attempt=practice?view.tried:Math.min(view.tried+(view.over?0:1),round.tries)
  const worth={en:'Worth',bs:'Vrijedi',hr:'Vrijedi',sr:'Вреди'}[locale]
  const points={en:'Score',bs:'Bodovi',hr:'Bodovi',sr:'Поени'}[locale]
  const opening={en:'First move',bs:'Prvi potez',hr:'Prvi potez',sr:'Први потез'}[locale]
  const single=faces(0)
  const cursor=phase==='turning'||phase==='done'?-1:next??-1

  return <View testID="lockpick" style={{flex:1,backgroundColor:navy,flexDirection:landscape?'row':'column'}}>
    {/* The clouds reach past the screen edge. Cut them here, in a layer that holds nothing
        a tap or a screen reader can bring into view, so nothing can scroll the screen. */}
    <View pointerEvents="none" style={[fill,{overflow:'hidden'}]}><Sky phase="night"/></View>
    <View style={{flex:1}}>
    <View style={{...spread,gap:6,paddingTop:short?2:8,paddingHorizontal:8,minHeight:top}}>
      <Back onPress={exit} testID={practice?'opening-close':undefined}/>
      <PuzzleCount compact={compact} label={practice?opening:view.over?points:worth}
        value={practice?undefined:view.worth} testID="lockpick-worth"
        spoken={!practice&&!view.over?c.worth(view.worth):undefined}>
        <View accessible accessibilityLabel={c.title+'. '+c.tryOf(attempt,round.tries)} testID="lockpick-tries"
          style={{...center,gap:4}}>
          <T title verbatim lines={1} color={white} testID={practice?'opening-turn':undefined}
            style={{fontSize:compact?15:large?17:16,lineHeight:21,letterSpacing:0}}>
            {(practice?'':tryLabel+' ')+attempt+'/'+round.tries}
          </T>
          <View style={{...row,gap:3}}>
            {Array.from({length:round.tries},(_,i)=><View key={i} style={{width:four?8:12,height:4,borderRadius:2,
              backgroundColor:i<view.tried?(practice?'#FFD065':'#9FB7CE'):!practice&&i===view.tried&&!view.over?'#FFD065':'#496383'}}/>)}
          </View>
        </View>
      </PuzzleCount>
    </View>
    {target!==undefined&&<View style={{...row,gap:4,marginTop:-2}}>
      <Pic name="icons/banner" size={18}/><T title color={white} size={15}>{c.goal(target)}</T>
    </View>}

    <View style={{flex:1,...center,overflow:'hidden'}} onLayout={event=>{
      const {width,height}=event.nativeEvent.layout
      if(width>80&&height>80&&(Math.abs(width-stage.w)>1||Math.abs(height-stage.h)>1))setStage({w:width,h:height})
    }}>
      {four?<View style={{gap:rackGap}}>
        {view.locks.map((lock,n)=>{
          const list=faces(n),opened=lock.opened>0&&(phase!=='turning'||before.locks[n].opened>0)
          return <View key={n} style={{...row,gap:8}}>
            <Strip width={stripW} band={band} index={n} faces={list} labels={labels(n,list)} turn={turn} hop={opened?1:0} motion={motion} opened={opened}/>
            <View accessible accessibilityLabel={c.lock(n+1)+(opened?', '+c.marks.opened:lock.loose.length?': '+word(lock.loose):'')}
              style={{width:72,flexDirection:'row',flexWrap:'wrap',gap:3,alignItems:'center'}}>
              {opened?<View style={{...center,width:30,height:30,borderRadius:15,backgroundColor:'#17B890',borderWidth:2,borderColor:'#B8F5DE'}}>
                <T title size={17} color={white} style={{lineHeight:21}}>✓</T></View>:
                phase==='turning'?null:lock.loose.slice(0,6).map((letter,i)=><View key={i} style={{...center,minWidth:21,height:22,paddingHorizontal:3,borderRadius:6,backgroundColor:violet,borderWidth:1,borderColor:'#CFC2FF'}}>
                  <Text allowFontScaling={false} style={{fontFamily:'Onest',fontWeight:'700',fontSize:15,lineHeight:18,color:white,includeFontPadding:false}}>{lockpickGlyph(letter)}</Text>
                </View>)}
            </View>
          </View>
        })}
      </View>:
      <Vault width={vaultW} faces={single} labels={labels(0,single)} turn={turn} hop={hop} cursor={cursor}
        tags={phase==='turning'?before.locks[0].tags:view.locks[0].tags} open={phase==='done'&&view.solved} motion={motion}/>}
    </View>

    </View>
    <LinearGradient colors={['#0D203B00',navy,ink]} locations={[0,.16,1]} style={{width:w,justifyContent:'center',paddingHorizontal:6,paddingTop:low?1:cramped?4:short?8:12,paddingBottom:low?1:cramped?6:short?8:14,gap:low?2:short?6:8}}>
      {/* At 234 high, keep three 44-point key rows and a 48-point action row.
          A taller hint cached before a viewport resize must not move them offscreen. */}
      <View style={{...row,gap:low?6:10,minHeight:low?44:Math.max(large?48:40,line.w===w?line.h:0),paddingHorizontal:6}} onLayout={low?undefined:event=>{
        const tall=Math.ceil(event.nativeEvent.layout.height)
        if(line.w!==w||tall>line.h)setLine({w,h:tall})
      }}>
        {boxes&&<View style={{...row,gap:3}}>
          {[0,1,2,3,4].map(i=><View key={i} style={{...center,width:low?26:30,height:36,borderRadius:7,backgroundColor:typed[i]?'#FFF4D8':'#16294A',
            borderWidth:i===cursor?2:1,borderColor:i===cursor?gold:'#3A5682'}}>
            <T title size={typed[i]&&lockpickGlyph(typed[i]!).length>1?15:19} color={ink} style={{lineHeight:24}}>{typed[i]?lockpickGlyph(typed[i]!):''}</T>
          </View>)}
        </View>}
        {recap?<Pressable ref={reviewButton} testID="lockpick-review" accessibilityRole="button"
          accessibilityLabel={status+'. '+(review===1?clue.close:review?clue.previous:clue.history)} accessibilityLiveRegion="polite"
          onPress={()=>setReview(n=>n===0?guesses.length:n-1)}
          style={({pressed})=>({...row,minHeight:44,gap:8,opacity:pressed?.78:1,flexShrink:1})}>
          {history?<View testID="lockpick-status" style={{...row,gap:4}}>
            <T title size={15} color={white}>{review+'/'+guesses.length}</T>
            {history.cells.map(({letter,mark,extra},i)=><View key={i} style={{...center,width:32,height:32,
              borderRadius:mark==='rattle'?16:7,backgroundColor:mark==='lock'?gold:mark==='rattle'?violet:'#314760',
              borderWidth:1,borderColor:mark==='rattle'?'#CFC2FF':mark==='lock'?'#FFF0B2':'#607895'}}>
              <T title verbatim size={letter.length>1?13:16} color={mark==='lock'?ink:white}
                style={extra?{textDecorationLine:'line-through'}:undefined}>{lockpickGlyph(letter)}</T>
            </View>)}
          </View>:<T verbatim size={15} lines={2} color={loose.length?'#E3D8FF':white} testID="lockpick-status"
            style={{flexShrink:1}}>{status}</T>}
          <View style={{...center,width:36,height:32,borderRadius:12,backgroundColor:'#263E61',borderColor:'#829ABB',borderWidth:1}}>
            <Text style={{color:white,fontSize:21,lineHeight:26}}>{review===1?'×':'↶'}</Text>
          </View>
        </Pressable>:<View aria-live="polite" style={{flexShrink:1}}>
          <T size={15} color={phase==='done'&&view.solved?gold:white} lines={low?2:3} testID="lockpick-status" style={{textAlign:boxes?'left':'center',...(low?{lineHeight:22}:{})}}>{status}</T>
        </View>}
      </View>
      {phase==='done'?<View style={{gap:short?8:12,minHeight:low?0:3*keyH+2*gap+(short?6:8)+64,justifyContent:'center',paddingHorizontal:10}}>
        {four&&!view.solved&&<T title size={19} color={white} lines={2}>{round.secrets.filter((_,n)=>!view.locks[n].opened).map(secret=>word(lockpickLetters(secret,locale))).join(' · ')}</T>}
        {!practice&&<View style={{...row,gap:10}}>
          <Pic name="icons/medal" size={40}/>
          <T title size={46} color={gold} testID="lockpick-score" style={{lineHeight:large?62:52}}>{view.score}</T>
          <T size={16} color="#B6D6EA" style={{textAlign:'left',flexShrink:1}}>{c.tryOf(view.tried,round.tries).replace(/(\d+) (\S+) (\d+)/,'$1\u00A0$2\u00A0$3')}</T>
        </View>}
        <CTA label={practice?.compare??c.next} testID="lockpick-continue" onPress={leave} style={low?{minHeight:48}:undefined} size={low?20:24}/>
      </View>:<View style={{gap:low?2:short?6:8,alignItems:'center'}}>
        <View style={{gap}} onTouchStart={native?thumbs.start:undefined}
          onTouchEnd={native?thumbs.end:undefined} onTouchCancel={native?thumbs.cancel:undefined}>
          {keys.map((line,r)=><View key={r} style={{...row,gap}} pointerEvents="box-none"
            onLayout={native?e=>{thumbs.rows.set(r,e.nativeEvent.layout)}:undefined}>
            {line.map(letter=>{
              const mark=tone(letter)
              // Four locks: one pip per lock still shut, shown once the letter has been tried.
              const heard=four?seen.locks.map(lock=>lock.opened?null:lock.keys[letter]):[]
              return <Key key={letter} thumbs={thumbs} line={r} letter={letter} width={keyW} height={keyH} tone={mark} disabled={phase==='turning'}
                pips={heard.some(Boolean)?heard:undefined}
                label={lockpickGlyph(letter)+(mark==='idle'?'':', '+c.marks[mark])} onPress={()=>press(letter)}/>
            })}
          </View>)}
        </View>
        <View style={{...row,gap:8,width:board}}>
          <View ref={tryButton} style={{flex:1}}>
            <Tap raised verbatim label={c.go} testID="lockpick-try" disabled={!full} onPress={submit} style={{minHeight:low?48:64}}>
              <T title verbatim size={low?19:24} color={full?ink:'#081528'}>{c.go}</T>
            </Tap>
          </View>
          <Pressable ref={eraseButton} testID="lockpick-erase" accessibilityRole="button" accessibilityLabel={c.erase} focusable={false} onPress={erase}
            disabled={!canErase}
            onPressIn={()=>{if(!still)Animated.timing(eraseShift,{toValue:4,duration:40,useNativeDriver:native}).start()}}
            onPressOut={()=>{if(!still)Animated.spring(eraseShift,{toValue:0,speed:42,bounciness:6,useNativeDriver:native}).start();else eraseShift.setValue(0)}}
            style={({pressed})=>({...center,width:64,height:low?48:64,
              opacity:!canErase?.56:pressed&&still?.74:1})}>
            <Animated.View style={{transform:still?undefined:[{translateY:eraseShift}]}}>
              <IconFace size={low?46:58}>
                <InterfaceMark name="erase" size={low?27:31}/>
              </IconFace>
            </Animated.View>
          </Pressable>
        </View>
      </View>}
    </LinearGradient>
    {native&&phase!=='done'&&<Hardware onKey={key}/>}
  </View>
}

// A keyboard plugged into a phone or tablet types through a hidden field. If the
// system keyboard ever opens for it, the field removes itself so it cannot cover the game.
function Hardware({onKey}:{onKey:(value:string)=>boolean}){
  const [on,set]=useState(true)
  useEffect(()=>{
    const shown=Keyboard.addListener('keyboardDidShow',()=>{set(false);Keyboard.dismiss()})
    return ()=>shown.remove()
  },[])
  if(!on)return null
  return <TextInput autoFocus value={'​'} showSoftInputOnFocus={false} caretHidden contextMenuHidden autoCorrect={false} autoCapitalize="none"
    spellCheck={false} submitBehavior="submit" accessible={false} importantForAccessibility="no-hide-descendants"
    onSubmitEditing={()=>{onKey('Enter')}} onChangeText={text=>{
      const letters=text.replace(/​/g,'')
      if(!text.length)onKey('Backspace')
      for(const letter of letters.normalize('NFC'))onKey(letter)
    }} style={{position:'absolute',left:-20,top:0,width:1,height:1,opacity:0}}/>
}

export function Lockpick(props:LockpickProps){
  const {seed,locale,difficulty,locks}=props.round
  return <Play key={[seed,locale,difficulty,locks].join('/')} {...props}/>
}
