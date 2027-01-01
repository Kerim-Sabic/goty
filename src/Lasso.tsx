import React,{forwardRef,memo,useLayoutEffect,useEffect,useImperativeHandle,useMemo,useRef,useState} from 'react'
import {AccessibilityInfo,Animated,Easing,Image,PanResponder,Platform,Pressable,Text,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {PlayProps} from './play'
import {Back,navy} from './Chrome'
import {art} from './art'
import {fx,prepareContacts} from './sound'
import {CastingFace,CTA,Pic,T,Tap,center,fill,gold,ink,mint,row,spread,useScreen,white} from './ui'
import {lassoRecall} from '../packages/game-core/lassoLearn'
import type {Locale} from '../packages/game-core/common'
import {LASSO_FAST_MS,LASSO_ROPES,LASSO_SLOW_MS,lassoNear,lassoRefusal,lassoScore,lassoSpeed,lassoView,
  type LassoMoves,type LassoRound,type LassoView} from '../packages/game-core/lasso'

// Tile units from art/lasso/build.py: a tile is 100 x 80, tiles in a row are 7 apart,
// and ring.webp and band.webp reach 8 past the plate they are tied round.
const UNIT={w:100,h:80,gap:7,reach:8}
const native=Platform.OS!=='web'
const webPointers=!native&&typeof window!=='undefined'&&'PointerEvent' in window
// The art index lists these once it is generated again. Until then the files are used directly.
const pictures={
  sand:art['lasso/sand']??require('../assets/lasso/sand.webp'),
  strand:art['lasso/strand']??require('../assets/lasso/strand.webp'),
  shade:art['lasso/shade']??require('../assets/lasso/shade.webp'),
  ring:art['lasso/ring']??require('../assets/lasso/ring.webp'),
  band:art['lasso/band']??require('../assets/lasso/band.webp')
}
/** A timed round is handed to the shell this long after the last pull, for everyone alike:
 * the shell's clock runs until then, so the bundle is shown for a fixed moment and no longer. */
const HOLD=1300
/** How long the rope strains before it holds or snaps. */
const TUG=170
/** Pieces of rope are laid this far apart, as a share of the rope's thickness. */
const LAY=.32

type Copy={
  title:string,hint:string,count:(n:number)=>string,four:string,none:string,wrong:string,near:string,repeat:string
  right:(name:string)=>string,won:string,lost:string,pull:string,drop:string,next:string,ropes:(n:number)=>string
  worth:(n:number)=>string,goal:(n:number)=>string,speed:(n:number)=>string,scored:(n:number)=>string,roped:string
}
const latin:Copy={title:'LASO',hint:'Uhvati užetom četiri riječi koje idu zajedno, pa povuci.',count:n=>n<4?`Uhvaćeno ${n} od 4`:'Četiri uhvaćene. Povuci!',
  four:'Uže drži četiri riječi.',none:'Zaokruži riječ ili je dodirni.',wrong:'Nije grupa. Uže je puklo.',near:'Blizu! Tri od te četiri idu zajedno.',
  repeat:'Te četiri su već isprobane.',right:name=>`${name}!`,won:'Sve četiri grupe su uhvaćene!',lost:'Nema više užadi.',pull:'Povuci',drop:'Pusti',next:'Nastavi',
  ropes:n=>`Preostalo užadi: ${n}`,worth:n=>`Sada vrijedi ${n} bodova`,goal:n=>`Cilj ${n}`,speed:n=>`Bonus za brzinu ${n}`,scored:n=>`${n} bodova`,roped:'uhvaćena'}
const copy:Record<Locale,Copy>={
  en:{title:'LASSO',hint:'Rope four words that belong together, then pull.',count:n=>n<4?`${n} of 4 roped`:'Four roped. Pull!',
    four:'A rope holds four words.',none:'Circle a word, or tap it.',wrong:'Not a group. The rope snapped.',near:'So close! Three of those belong together.',
    repeat:'You already tried those four.',right:name=>`${name}!`,won:'All four bundled!',lost:'Out of rope.',pull:'Pull',drop:'Drop',next:'Continue',
    ropes:n=>n===1?'1 rope left':`${n} ropes left`,worth:n=>`Worth ${n} points now`,goal:n=>`Goal ${n}`,speed:n=>`Speed bonus ${n}`,scored:n=>`${n} points`,roped:'roped'},
  bs:latin,
  hr:latin,
  sr:{title:'ЛАСО',hint:'Ухвати ужетом четири речи које иду заједно, па повуци.',count:n=>n<4?`Ухваћено ${n} од 4`:'Четири ухваћене. Повуци!',
    four:'Уже држи четири речи.',none:'Заокружи реч или је додирни.',wrong:'Није група. Уже је пукло.',near:'Близу! Три од те четири иду заједно.',
    repeat:'Те четири су већ испробане.',right:name=>`${name}!`,won:'Све четири групе су ухваћене!',lost:'Нема више ужади.',pull:'Повуци',drop:'Пусти',next:'Настави',
    ropes:n=>`Преостало ужади: ${n}`,worth:n=>`Сада вреди ${n} поена`,goal:n=>`Циљ ${n}`,speed:n=>`Бонус за брзину ${n}`,scored:n=>`${n} поена`,roped:'ухваћена'}
}

// How far each letter advances in the title fonts, in hundredths of an em and rounded up:
// Bricolage for Latin, Black for Cyrillic, measured in a browser. A word is sized from
// these so that it always fits its tile without measuring anything on the device.
const widths='28Iijlј 36J 40ft 44r 46г 50L 52zž 54sšт 56FTZcevćčŽзч 58agkxyавес 60EouГлпух 62PSbdhnpqđŠЈТкнођћџ 64YЕбирц 66BCDKRVĆČд 68AHUXЗРУ 70GOQĐБВ 72КЛХЧ 74NЏАС 76ДНПЦм 78ЂЋИ 80О 82ф 84wжљ 88шњ 90MФ 92m 94М 96W 102ЖШ 104Љ 106Њ'
const advance=new Map(widths.split(' ').flatMap(entry=>{
  const em=parseInt(entry,10)/100
  return [...entry.replace(/^\d+/,'')].map(letter=>[letter,em] as [string,number])
}))
/** Width of a word in em at the title letter spacing. */
function span(word:string){
  const letters=[...word]
  return letters.reduce((sum,letter)=>sum+(advance.get(letter)??.85),0)-.032*(letters.length-1)
}

type Point={x:number,y:number}
type Stamp=Point&{a:number}
type Box=Point&{i:number,w:number,h:number}

/** How many times the closed path winds round the point. */
function turns(path:readonly Point[],x:number,y:number){
  let n=0
  for(let i=0;i<path.length;i++){
    const a=path[i],b=path[(i+1)%path.length]
    const side=(b.x-a.x)*(y-a.y)-(x-a.x)*(b.y-a.y)
    if(a.y<=y){if(b.y>y&&side>0)n++}
    else if(b.y<=y&&side<0)n--
  }
  return n
}
/** The tiles a stroke ropes: the ones it goes round, or, if it goes round none, the ones it runs across. */
function caught(path:readonly Point[],boxes:readonly Box[],step:number){
  if(path.length<3)return []
  const first=path[0],last=path[path.length-1],length=(path.length-1)*step
  const closed=Math.hypot(last.x-first.x,last.y-first.y)<=Math.max(length*.4,step*4)
  const inside=closed?boxes.filter(box=>turns(path,box.x+box.w/2,box.y+box.h/2)!==0):[]
  const found=inside.length?inside:boxes.filter(box=>path.some(p=>Math.abs(p.x-box.x-box.w/2)<box.w*.3&&Math.abs(p.y-box.y-box.h/2)<box.h*.3))
  return found.map(box=>box.i)
}
/** Rope looks the same turned half round, but its shading does not: keep the lit edge to the upper left. */
function lit(angle:number){
  let degrees=angle*180/Math.PI
  while(degrees>=45)degrees-=180
  while(degrees<-135)degrees+=180
  return Math.round(degrees)
}

type RopeHandle={begin:(x:number,y:number)=>void,extend:(x:number,y:number)=>void,path:()=>readonly Stamp[],end:(kept:boolean)=>void}
const RUN=20,LIMIT=420
const Run=memo(function Run({list,from,to,d,shade=false}:{list:readonly Stamp[],from:number,to:number,d:number,shade?:boolean}){
  const size=d*64/56*(shade?1.25:1),half=size/2,pieces:React.ReactElement[]=[]
  for(let i=from;i<to;i+=shade?2:1){
    const p=list[i]
    pieces.push(<Image key={i} accessible={false} source={shade?pictures.shade:pictures.strand} fadeDuration={0} style={shade?
      {position:'absolute',left:p.x-half+d*.1,top:p.y-half+d*.3,width:size,height:size}:
      {position:'absolute',left:p.x-half,top:p.y-half,width:size,height:size,transform:[{rotate:lit(p.a)+'deg'}]}}/>)
  }
  return <>{pieces}</>
})
/** The rope under the finger: pieces of the rendered rope laid along the path, over their shadows.
 * It is driven by hand so that drawing never redraws the board. Finished runs are not touched again. */
const Rope=forwardRef<RopeHandle,{d:number,motion:boolean}>(function Rope({d,motion},ref){
  const [,draw]=useState(0)
  const list=useRef<Stamp[]>([]),fade=useRef(new Animated.Value(1)).current
  const step=d*LAY
  useImperativeHandle(ref,()=>({
    begin(x,y){
      fade.stopAnimation()
      fade.setValue(1)
      list.current=[{x,y,a:0}]
      draw(n=>n+1)
    },
    extend(x,y){
      const items=list.current,last=items[items.length-1]
      if(!last||items.length>=LIMIT)return
      const dx=x-last.x,dy=y-last.y,far=Math.hypot(dx,dy)
      if(far<step)return
      const a=Math.atan2(dy,dx)
      if(items.length===1)items[0].a=a
      for(let s=step;s<=far&&items.length<LIMIT;s+=step)items.push({x:last.x+dx*s/far,y:last.y+dy*s/far,a})
      draw(n=>n+1)
    },
    path:()=>list.current,
    end(kept){
      const done=list.current
      const clear=()=>{if(list.current===done){list.current=[];draw(n=>n+1)}}
      if(!kept||!motion||done.length<2){clear();return}
      Animated.timing(fade,{toValue:0,duration:170,useNativeDriver:native}).start(({finished})=>{if(finished)clear()})
    }
  }),[step,motion])
  const items=list.current,runs=Math.ceil(items.length/RUN)
  return <Animated.View pointerEvents="none" style={[fill,{opacity:fade}]}>
    {Array.from({length:runs},(_,k)=><Run key={'s'+k} shade list={items} from={k*RUN} to={Math.min(items.length,(k+1)*RUN)} d={d}/>)}
    {Array.from({length:runs},(_,k)=><Run key={k} list={items} from={k*RUN} to={Math.min(items.length,(k+1)*RUN)} d={d}/>)}
  </Animated.View>
})

const shards=Array.from({length:6},(_,i)=>({angle:i/6*Math.PI*2+.5,reach:.5+(i%3)*.22,spin:(i%2?1:-1)*(130+i*40)}))
/** A snapped rope: short ends of it fly off each tile it held. */
function Burst({at,d,size}:{at:readonly Point[],d:number,size:number}){
  const v=useRef(new Animated.Value(0)).current
  useEffect(()=>{Animated.timing(v,{toValue:1,duration:600,easing:Easing.out(Easing.quad),useNativeDriver:native}).start()},[])
  return <>{at.flatMap((p,n)=>shards.map((shard,i)=>{
    const lie=Math.round(shard.angle*180/Math.PI)+90
    return <Animated.View key={n+'-'+i} style={{position:'absolute',left:p.x+Math.cos(shard.angle)*size*.44-d*.9,top:p.y+Math.sin(shard.angle)*size*.35-d/2,width:d*1.8,height:d,
      opacity:v.interpolate({inputRange:[0,.6,1],outputRange:[1,.95,0]}),transform:[
        {translateX:v.interpolate({inputRange:[0,1],outputRange:[0,Math.cos(shard.angle)*size*shard.reach]})},
        {translateY:v.interpolate({inputRange:[0,1],outputRange:[0,Math.sin(shard.angle)*size*shard.reach+size*.3]})},
        {rotate:v.interpolate({inputRange:[0,1],outputRange:[lie+'deg',lie+shard.spin+'deg']})}]}}>
      {[0,1,2].map(k=><Image key={k} accessible={false} source={pictures.strand} fadeDuration={0} style={{position:'absolute',left:k*d*.4,top:0,width:d,height:d}}/>)}
    </Animated.View>
  }))}</>
}

// Three turns of waxed thread on the top strand, clear of the word.
// Each loop has its own binding, even when the selected tiles are far apart.
const Binding=memo(function Binding({u}:{u:number}){
  return <View style={{width:18*u,height:14*u,borderRadius:4*u,backgroundColor:'#094849',
    flexDirection:'row',gap:.8*u,transform:[{rotate:'7deg'}],boxShadow:'0 1px 2px #40220699'}}>
    {[0,1,2].map(i=><LinearGradient key={i} colors={['#178785','#A6FFEC','#37CDB8','#087273','#0C4544']}
      locations={[0,.19,.38,.74,1]} style={{flex:1,borderRadius:3*u}}/>)}
  </View>
})

type TileProps={
  index:number,word:string,x:number,y:number,w:number,h:number,u:number,font:number,cyrillic:boolean,layout:string
  state:'free'|'roped'|'bundled',hot:boolean,pull:Point|null,shake:number,z:number,wait:number,motion:boolean,locked:boolean
  label:string,onPress:(index:number)=>void,calm:boolean
}
/** One word on the sand. It carries its own rope once it is caught, and flies to wherever the board puts it. */
const Tile=memo(function Tile({index,word,x,y,w,h,u,font,cyrillic,layout,state,hot,pull,shake,z,wait,motion,locked,label,onPress,calm}:TileProps){
  // Keep the cap height on narrow phones. Only the longest words need a
  // slightly narrower setting, and the tile's hit target stays unchanged.
  const size=Math.max(15,font),condense=font/size
  const v=useRef({at:new Animated.ValueXY({x,y}),pull:new Animated.ValueXY({x:0,y:0}),tight:new Animated.Value(0),
    ring:new Animated.Value(state==='roped'?1:0),close:new Animated.Value(1),body:new Animated.Value(state==='bundled'?0:1),shake:new Animated.Value(0),
    sink:new Animated.Value(0),enter:new Animated.Value(motion?0:1)}).current
  const was=useRef({x,y,layout,state,pull,shake,locked})
  const go=(value:Animated.Value,toValue:number,duration:number,easing?:(n:number)=>number)=>
    Animated.timing(value,{toValue,duration,easing,useNativeDriver:native})
  useEffect(()=>{
    if(!motion){v.enter.setValue(1);return}
    const deal=Animated.timing(v.enter,{toValue:1,duration:210,delay:wait,easing:Easing.out(Easing.back(1.7)),useNativeDriver:native})
    deal.start()
    return ()=>deal.stop()
  },[motion])
  useLayoutEffect(()=>{
    const before=was.current
    was.current={x,y,layout,state,pull,shake,locked}
    // Hit testing and the rope use the same settled positions on the first
    // playable frame, including when a long frame interrupted the slide.
    if(before.locked&&!locked&&state!=='bundled'){
      v.at.setValue({x,y})
      v.pull.setValue({x:0,y:0})
    }else if(x!==before.x||y!==before.y){
      // A resized screen moves the board at once. Only the game makes a tile travel.
      if(!motion||layout!==before.layout)v.at.setValue({x,y})
      else Animated.timing(v.at,{toValue:{x,y},duration:state==='bundled'?220:110,
        easing:state==='bundled'?Easing.out(Easing.back(1.15)):Easing.out(Easing.quad),useNativeDriver:native}).start()
    }
    if(pull!==before.pull){
      if(!motion){v.pull.setValue({x:0,y:0});v.tight.setValue(0)}
      else Animated.parallel([
        Animated.timing(v.pull,{toValue:pull??{x:0,y:0},duration:pull?TUG-30:190,easing:pull?Easing.in(Easing.quad):Easing.out(Easing.quad),useNativeDriver:native}),
        go(v.tight,pull?1:0,pull?TUG-30:120)]).start()
    }
    if(state!==before.state){
      if(!motion){v.close.setValue(1);v.ring.setValue(state==='roped'?1:0);v.body.setValue(state==='bundled'?0:1)}
      else{
        // Seat the loop before the hand-drawn strand fades out (170 ms).
        if(state==='roped'){
          if(calm){v.close.setValue(1);v.ring.setValue(1)}
          else{
            v.close.setValue(0)
            go(v.ring,1,90,Easing.out(Easing.quad)).start()
            go(v.close,1,210,Easing.linear).start()
          }
        }else go(v.ring,0,90).start()
        go(v.body,state==='bundled'?0:1,170).start()
      }
    }
    if(shake!==before.shake&&motion)Animated.sequence([-1,1,-.7,.7,-.35,0].map((to,i)=>go(v.shake,to,i?46:30))).start()
  })
  const radius=14*u,reach=UNIT.reach*u,roped=state==='roped',bundled=state==='bundled'
  return <Animated.View pointerEvents={bundled?'none':'auto'} style={{position:'absolute',left:0,top:0,width:w,height:h,zIndex:z,opacity:v.enter.interpolate({inputRange:[0,.5,1],outputRange:[0,1,1],extrapolate:'clamp'}),transform:[
    {translateX:v.at.x},{translateY:v.at.y},{translateX:v.pull.x},{translateY:v.pull.y},
    {translateX:v.shake.interpolate({inputRange:[-1,1],outputRange:[-w*.055,w*.055]})},
    {scale:v.enter.interpolate({inputRange:[0,1],outputRange:[.82,1]})}]}}>
    <Pressable testID={'tile-'+index} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:roped,disabled:locked||bundled}} {...(!native?{'aria-pressed':roped}:{})}
      aria-hidden={bundled} focusable={!bundled} disabled={locked||bundled} onPress={()=>onPress(index)}
      onPressIn={()=>{if(motion)go(v.sink,2.5,70).start()}}
      onPressOut={()=>Animated.spring(v.sink,{toValue:0,speed:40,bounciness:6,useNativeDriver:native}).start()} style={{flex:1}}>
      <Animated.View style={{flex:1,transform:[{translateY:v.sink},{translateY:v.ring.interpolate({inputRange:[0,1],outputRange:[0,-3*u]})},{scale:hot?1.04:1}]}}>
        <Animated.View style={{...fill,opacity:v.body}}>
          <View style={{flex:1,borderRadius:radius,boxShadow:'0 3px 5px rgba(64,34,6,0.36)'}}>
            <CastingFace name={roped||hot?'tile-gold':'tile-ivory'}/>
          </View>
        </Animated.View>
        {/* While it closes in, the loop is cut at its resting size so it never reaches past the screen. */}
        <View pointerEvents="none" style={{position:'absolute',left:-reach,top:-reach,width:w+2*reach,height:h+2*reach,overflow:'hidden'}}>
          <Animated.View style={{...fill,opacity:v.ring,transform:[{scale:Animated.multiply(
            v.close.interpolate({inputRange:[0,.52,.8,1],outputRange:[1.06,.976,.996,1]}),
            v.tight.interpolate({inputRange:[0,1],outputRange:[1,.93]}))}]}}>
            <Image accessible={false} source={pictures.ring} resizeMode="stretch" fadeDuration={0} style={{width:w+2*reach,height:h+2*reach}}/>
            {roped&&<Animated.View testID={'lasso-binding-'+index} style={{position:'absolute',left:reach+w*.57,top:0,
              transform:[{translateX:v.close.interpolate({inputRange:[0,.52,.8,1],outputRange:[-w*.22,2*u,.4*u,0]})}]}}>
              <Binding u={u}/>
            </Animated.View>}
          </Animated.View>
        </View>
        <View style={{...fill,...center,paddingTop:bundled?Math.max(h*.3,16):0,paddingBottom:bundled?h*.04:4}}>
          <Text allowFontScaling={false} numberOfLines={1} style={{fontFamily:cyrillic?'Black':'Bricolage',fontSize:size,lineHeight:size*1.22,letterSpacing:-size*.032,
            width:w/condense,maxWidth:w/condense,transform:[{scaleX:condense}],
            color:ink,textAlign:'center',includeFontPadding:false}}>{word}</Text>
        </View>
      </Animated.View>
    </Pressable>
  </Animated.View>
})

const hues=[{top:'#FFE98A',base:gold,lip:'#8A4B00',edge:'#FFF4BE'},{top:'#A6F0D8',base:'#2FCBA0',lip:'#0B6B52',edge:'#D2FAEC'},
  {top:'#FFBCB0',base:'#FF7F6E',lip:'#9C2A1C',edge:'#FFDCD5'},{top:'#D6CBFF',base:'#A28EFF',lip:'#3F2AA8',edge:'#EAE4FF'}]
/** A bundle is two layers: a plate under its four tiles, and the rope and the group's name over them. */
function Bundle({layer,x,y,w,h,u,name,hue,wait,motion,cheer,label}:{
  layer:'plate'|'rope',x:number,y:number,w:number,h:number,u:number,name:string,hue:typeof hues[number],wait:number,motion:boolean,cheer:number,label?:string
}){
  const {large}=useScreen()
  const v=useRef(new Animated.Value(motion?0:1)).current,glow=useRef(new Animated.Value(0)).current
  useEffect(()=>{
    if(motion)Animated.sequence([Animated.delay(wait),Animated.spring(v,{toValue:1,speed:22,bounciness:10,useNativeDriver:native})]).start()
  },[])
  useEffect(()=>{
    if(cheer&&motion&&layer==='rope')Animated.sequence([Animated.delay(cheer),Animated.timing(glow,{toValue:.5,duration:90,useNativeDriver:native}),
      Animated.timing(glow,{toValue:0,duration:420,useNativeDriver:native})]).start()
  },[cheer])
  const radius=14*u,reach=UNIT.reach*u
  const style={position:'absolute' as const,left:x,top:y,width:w,height:h,zIndex:layer==='plate'?0:4,
    opacity:v.interpolate({inputRange:[0,.45,1],outputRange:[0,1,1],extrapolate:'clamp'}),transform:[{scale:v.interpolate({inputRange:[0,1],outputRange:[.92,1]})}]}
  if(layer==='plate')return <Animated.View pointerEvents="none" style={style}>
    <View style={{flex:1,borderRadius:radius,backgroundColor:hue.lip,paddingBottom:4,boxShadow:'0 4px 7px rgba(64,34,6,0.45)'}}>
      <LinearGradient colors={[hue.top,hue.base]} style={{flex:1,borderRadius:radius-1,borderWidth:1.5,borderColor:hue.edge}}/>
    </View>
  </Animated.View>
  return <Animated.View pointerEvents="none" accessible accessibilityLabel={label} style={style}>
    <Image accessible={false} source={pictures.band} resizeMode="stretch" fadeDuration={0} style={{position:'absolute',left:-reach,top:-reach,width:w+2*reach,height:h+2*reach}}/>
    <Animated.View style={{...fill,borderRadius:radius,backgroundColor:white,opacity:glow}}/>
    {/* The group's name hangs on the rope like a tag. */}
    <View style={{position:'absolute',left:0,right:0,top:h<56?-8:-5*u,alignItems:'center'}}>
      <View style={{justifyContent:'center',minHeight:22,paddingHorizontal:11,borderRadius:12,backgroundColor:navy,borderWidth:1.5,borderColor:'#FCF4D1'}}>
        <T title size={15} color={gold} lines={1} style={{lineHeight:large&&h>=56?22:19}}>{name}</T>
      </View>
    </View>
  </Animated.View>
}

/** One of the four ropes in the header. A spent one twists and goes dull. */
function Life({spent,motion}:{spent:boolean,motion:boolean}){
  const v=useRef(new Animated.Value(spent?1:0)).current
  useEffect(()=>{
    if(!motion){v.setValue(spent?1:0);return}
    Animated.timing(v,{toValue:spent?1:0,duration:340,easing:Easing.out(Easing.quad),useNativeDriver:native}).start()
  },[spent])
  return <Animated.View style={{opacity:v.interpolate({inputRange:[0,1],outputRange:[1,.26]}),transform:[
    {rotate:v.interpolate({inputRange:[0,.4,1],outputRange:['0deg','-26deg','0deg']})},{scale:v.interpolate({inputRange:[0,.4,1],outputRange:[1,1.25,.84]})}]}}>
    <Pic name="games/rope" size={21}/>
  </Animated.View>
}

/** The clock reading the round would end with if the last bundle were pulled now. */
function useClock(born:number,frozen:number|null,tick:boolean){
  const [,beat]=useState(0)
  useEffect(()=>{
    if(frozen!==null||!tick)return
    const id=setInterval(()=>beat(n=>n+1),250)
    return ()=>clearInterval(id)
  },[frozen,tick])
  return frozen??Date.now()-born+HOLD
}
const solved=(round:LassoRound,view:LassoView):LassoView=>({...view,bundled:round.groups.map((_,g)=>g),solved:true})
const counters={
  en:{max:'Max',score:'Score',groups:'Groups'},
  bs:{max:'Maks.',score:'Bodovi',groups:'Grupe'},
  hr:{max:'Maks.',score:'Bodovi',groups:'Grupe'},
  sr:{max:'Макс.',score:'Поени',groups:'Групе'}
}
function Worth({round,view,born,frozen,tick,label}:{round:LassoRound,view:LassoView,born:number,frozen:number|null,tick:boolean,label:(n:number)=>string}){
  const at=useClock(born,frozen,tick)
  const value=lassoScore(round,solved(round,view),at)
  const caption=counters[round.locale].max
  return <View accessible accessibilityLabel={caption+' · '+label(value)} style={center}>
    <T verbatim color="#BDD1E9" size={15} style={{lineHeight:20}} testID="lasso-caption">{caption}</T>
    <T title color="#FFD15B" size={18} style={{lineHeight:24}} testID="lasso-worth">{value}</T>
  </View>
}
/** Speed points still on offer: all of them while the bar is green, then they run out with it. */
function Speed({born,frozen,lost,label,bar=150}:{bar?:number,born:number,frozen:number|null,lost:boolean,label:(n:number)=>string}){
  const at=useClock(born,frozen,true)
  // A round that ran out of rope earns no speed points.
  const bonus=lost?0:lassoSpeed(at),left=lost?0:Math.max(0,Math.min(1,(LASSO_SLOW_MS-at)/LASSO_SLOW_MS))
  return <View accessible accessibilityLabel={label(bonus)} testID="lasso-speed" style={{...row,alignSelf:'center',gap:7,height:24,paddingHorizontal:9,borderRadius:12,backgroundColor:navy}}>
    <View style={{width:20,height:20}}>
      <Pic name="icons/clock" size={20}/>
      {/* One turn of the hand is the whole two minutes. */}
      <View style={{position:'absolute',width:20,height:20,transform:[{rotate:Math.round(Math.min(1,at/LASSO_SLOW_MS)*360)+'deg'}]}}>
        <View style={{position:'absolute',left:9.1,top:3.4,width:1.8,height:6.8,borderRadius:1,backgroundColor:'#FFF6D8'}}/>
      </View>
    </View>
    <View style={{width:bar,height:8,borderRadius:4,backgroundColor:'#1B3355',overflow:'hidden'}}>
      <View style={{width:left*bar,height:8,borderRadius:4,backgroundColor:at<=LASSO_FAST_MS?mint:gold}}/>
    </View>
    <View style={{minWidth:30}}><T title size={15} color={white} style={{lineHeight:19}}>{'+'+bonus}</T></View>
  </View>
}

type Note={kind:'none'|'four'|'repeat'|'wrong'|'near'|'right'|'won'|'lost',name?:string}
const recovery={
  en:{recall:'Recall',label:'Recall the last available near miss',swap:'Tap a roped word to replace it.'},
  bs:{recall:'Vrati',label:'Vrati zadnji dostupni pokušaj s tri pogotka',swap:'Odaberi uhvaćenu riječ za zamjenu.'},
  hr:{recall:'Vrati',label:'Vrati zadnji dostupni pokušaj s tri pogotka',swap:'Odaberi uhvaćenu riječ za zamjenu.'},
  sr:{recall:'Врати',label:'Врати последњи доступан покушај са три поготка',swap:'Изабери ухваћену реч за замену.'},
}
type LassoProps=PlayProps<LassoRound,LassoMoves>&{workshop?:{
  title:string,review:string,why:(pulls:number[][],group:number)=>string|undefined
}}
function Play({round,mode,locale,exit,finish,target,progress,startedAt,workshop}:LassoProps){
  const {w,h,reduced,large,calm}=useScreen()
  const c=copy[locale]??copy.en,short=h<750,motion=!reduced&&!(workshop&&calm),cyrillic=locale==='sr'
  const clock=round.timed&&!calm
  const [pulls,setPulls]=useState<number[][]>([])
  const [picked,setPicked]=useState<number[]>([])
  // Groups laid open after the last rope has snapped.
  const [shown,setShown]=useState<number[]>([])
  const [phase,setPhase]=useState<'play'|'pulling'|'reveal'|'done'>('play')
  const [note,setNote]=useState<Note|null>(null)
  const [hot,setHot]=useState<number[]>([])
  const [tug,setTug]=useState<(Point|null)[]>(()=>Array(round.words.length).fill(null))
  const [shakes,setShakes]=useState<number[]>(()=>Array(round.words.length).fill(0))
  const [burst,setBurst]=useState<{id:number,at:Point[]}|null>(null)
  const [cheer,setCheer]=useState(false)
  // The clock reading the round ends with, set the moment the last pull is made.
  const [frozen,setFrozen]=useState<number|null>(null)
  // Keep the same sand node across rotation so the input listeners survive.
  const side=!native&&w>=550&&h<530
  const dock=side?Math.max(224,Math.min(300,Math.round(w*.39))):0
  const top=short?48:56
  const [stage,setStage]=useState({w:w-dock,h:side?h:h-top-(clock?28:0)-(short?132:148)-(large?8:0)})
  const born=useRef(startedAt??Date.now()).current
  const timers=useRef<ReturnType<typeof setTimeout>[]>([]),ended=useRef(0)
  const rope=useRef<RopeHandle>(null),sand=useRef<React.ComponentRef<typeof View>>(null),origin=useRef({x:0,y:0})
  const view=useMemo(()=>lassoView(round,pulls)!,[round,pulls])
  const action=recovery[locale]??recovery.en
  const recall=useMemo(()=>mode==='endless'?lassoRecall(round,pulls,target):null,[mode,round,pulls,target])
  const offer=phase==='play'&&!picked.length&&!!recall
  // A restored set is a draft, never a submission. Enter on a roped tile
  // must release that word instead of submitting the old four again.
  const revising=!!recall&&picked.length===4&&recall.every(i=>picked.includes(i))
  const ready=picked.length===4&&!revising
  function restore(){
    if(!offer||!recall)return
    setPicked([...recall])
    setNote(null)
    fx('rope-knot')
  }
  useEffect(()=>{prepareContacts('Lasso')},[])
  useEffect(()=>()=>timers.current.forEach(clearTimeout),[])
  const later=(run:()=>void,ms:number)=>{timers.current.push(setTimeout(run,ms))}

  // The board: bundles fill the top rows, the loose words keep their order below them.
  const rows=[...view.bundled,...shown]
  // The rope round an outer tile reaches 8 units past it and must still end inside the screen.
  const bw=Math.min((stage.w-1)/(1+2*UNIT.reach/(4*UNIT.w+3*UNIT.gap)),side?Math.min(620,(stage.h-52)*2.25):620),tw=bw/(4+3*UNIT.gap/UNIT.w),u=tw/UNIT.w,gapX=UNIT.gap*u
  const th=Math.max(40,Math.min(tw*UNIT.h/UNIT.w,(stage.h-52)/4))
  const gapY=Math.max(8,Math.min(22*u,(stage.h-4*th-36)/3))
  const ox=(stage.w-bw)/2,oy=Math.max(10,(stage.h-4*th-3*gapY)/2)
  const d=Math.max(12,Math.min(18,tw*.16)),step=d*LAY
  const layout=[stage.w,stage.h,large].join('x')
  const rowOf=(i:number)=>rows.findIndex(g=>round.groups[g].members.includes(i))
  const loose=round.words.map((_,i)=>i).filter(i=>rowOf(i)<0)
  const spots=round.words.map((_,i)=>{
    const r=rowOf(i)
    // In a bundle the four tiles are drawn together, clear of the rope round them.
    if(r>=0)return {x:ox+4*u+round.groups[rows[r]].members.indexOf(i)*(tw+gapX-8*u/3),y:oy+r*(th+gapY),row:r}
    const k=loose.indexOf(i)
    return {x:ox+(k%4)*(tw+gapX),y:oy+(rows.length+Math.floor(k/4))*(th+gapY),row:-1}
  })
  const boxes:Box[]=loose.map(i=>({i,x:spots[i].x,y:spots[i].y,w:tw,h:th}))
  const want=Math.max(16,Math.min(21,tw*.2))*(large?1.16:1)
  const font=(word:string)=>Math.min(want,(tw-6)/span(word))

  const bump=(list:readonly number[])=>setShakes(old=>old.map((n,i)=>list.includes(i)?n+1:n))
  function toggle(i:number){
    if(phase!=='play'||view.taken[i])return
    if(picked.includes(i)){setPicked(picked.filter(n=>n!==i));setNote(null);fx('button',.86);return}
    if(picked.length>=4){setNote({kind:'four'});bump([i]);fx('back');return}
    setPicked([...picked,i])
    setNote(null)
    fx('rope-knot')
  }
  function drop(){
    if(phase!=='play'||!picked.length)return
    setPicked([])
    setNote(null)
    fx('back')
  }
  const drawing=useRef(false),start=useRef<Point|null>(null)
  const pointer=useRef<number|null>(null)
  const skipClick=useRef(false)
  function strokeMove(x:number,y:number){
    if(!drawing.current)return
    rope.current?.extend(x,y)
    const next=caught(rope.current?.path()??[],boxes,step).filter(i=>!picked.includes(i))
    setHot(old=>old.length===next.length&&old.every((n,k)=>n===next[k])?old:next)
  }
  function strokeEnd(kept:boolean){
    if(pointer.current!==null&&!kept)skipClick.current=true
    pointer.current=null
    start.current=null
    if(!drawing.current)return
    drawing.current=false
    const path=rope.current?.path()??[]
    if(webPointers)skipClick.current=!kept||path.length>=3
    const all=kept?caught(path,boxes,step):[],fresh=all.filter(i=>!picked.includes(i))
    rope.current?.end(kept)
    setHot([])
    if(!kept||path.length<3||phase!=='play')return
    if(!all.length){setNote({kind:'none'});return}
    if(!fresh.length)return
    if(picked.length+fresh.length>4){setNote({kind:'four'});bump(fresh);fx('back');return}
    setPicked([...picked,...fresh])
    setNote(null)
    fx('rope-knot')
    if(fresh.length>1)fx('rope-circle',1+(picked.length+fresh.length-1)*.06)
  }
  function lose(open:number[]){
    setNote({kind:'lost'})
    setFrozen(Date.now()-born)
    fx('miss')
    const done=()=>{ended.current=Date.now();setPhase('done')}
    // A Workshop retry keeps this deal. Leave the unearned rows closed.
    if(workshop){done();return}
    if(!motion){setShown(open);done();return}
    setPhase('reveal')
    open.forEach((g,k)=>later(()=>{setShown(old=>[...old,g]);fx('object-lands',1+k*.05)},520+k*430))
    later(done,520+open.length*430+220)
  }
  function pull(){
    if(phase!=='play'||!ready)return
    const refusal=lassoRefusal(round,pulls,picked)
    if(refusal==='repeat'){setNote({kind:'repeat'});bump(picked);fx('back');return}
    if(refusal)return
    const tried=[...picked].sort((a,b)=>a-b),all=[...pulls,tried],after=lassoView(round,all)!
    const hit=after.hits[after.hits.length-1]
    const middle={x:tried.reduce((sum,i)=>sum+spots[i].x,0)/4,y:tried.reduce((sum,i)=>sum+spots[i].y,0)/4}
    const held=tried.map(i=>({x:spots[i].x+tw/2,y:spots[i].y+th/2}))
    setPhase('pulling')
    fx('rope-tightens',hit===null?1.08:1)
    if(motion)setTug(old=>old.map((_,i)=>tried.includes(i)?{x:(middle.x-spots[i].x)*.14,y:(middle.y-spots[i].y)*.14}:null))
    if(after.solved&&round.timed){
      // The shell stops its clock when it is handed the round. Say now what it will read then.
      setFrozen(Date.now()-born+HOLD)
      later(()=>finish({pulls:all}),HOLD)
    }
    later(()=>{
      setTug(old=>old.map(()=>null))
      setPulls(all)
      setPicked([])
      if(hit===null){
        fx('rope-breaks')
        bump(tried)
        if(motion){
          setBurst({id:all.length,at:held})
          later(()=>setBurst(old=>old&&old.id===all.length?null:old),700)
        }
        if(after.over){lose(round.groups.map((_,g)=>g).filter(g=>!after.bundled.includes(g)));return}
        setNote({kind:lassoNear(round,tried)===3?'near':'wrong'})
        later(()=>setPhase('play'),motion?120:0)
        return
      }
      progress?.(after.bundled.length)
      setNote({kind:after.solved?'won':'right',name:round.groups[hit].name})
      later(()=>fx(after.solved?'great-hit':'good-hit'),motion?230:0)
      // The next rope may be thrown while the bundle is still landing.
      if(!after.solved){later(()=>setPhase('play'),motion?120:0);return}
      if(!round.timed)setFrozen(Date.now()-born)
      later(()=>{ended.current=Date.now();setCheer(true);setPhase('done')},motion?420:0)
    },motion?TUG:0)
  }
  const leave=()=>finish({pulls:pulls.map(list=>[...list])})
  // A timed win hands itself over. Every other ending waits for the player.
  const auto=view.solved&&round.timed

  // Handlers made once read the board as it is now through this.
  const live=useRef({toggle,strokeMove,strokeEnd,pull,drop,leave,phase,auto})
  live.current={toggle,strokeMove,strokeEnd,pull,drop,leave,phase,auto}
  const press=useRef((i:number)=>live.current.toggle(i)).current
  const measure=()=>sand.current?.measure((_x,_y,_w,_h,pageX,pageY)=>{origin.current={x:pageX,y:pageY}})
  // A finger that starts on the sand draws at once. One that starts on a word draws as soon as it
  // moves, and until then it is a tap on that word.
  const pan=useMemo(()=>{
    const moved=(_:unknown,g:{dx:number,dy:number})=>live.current.phase==='play'&&Math.hypot(g.dx,g.dy)>7
    return PanResponder.create({
      onStartShouldSetPanResponderCapture:e=>{
        // A word gets first refusal for taps. Keep the original contact
        // because the responder may be granted only on the last move.
        const {pageX:x,pageY:y,touches}=e.nativeEvent
        start.current=touches.length===1?{x,y}:null
        return false
      },
      onStartShouldSetPanResponder:()=>live.current.phase==='play',
      onMoveShouldSetPanResponder:moved,
      onMoveShouldSetPanResponderCapture:moved,
      // A rope belongs to one contact and one board layout. A second finger
      // changes the responder centroid. Discard just the unfinished stroke
      // and keep the responder until release so it cannot start up again.
      onPanResponderGrant:(e,g)=>{
        if(g.numberActiveTouches>1||e.nativeEvent.touches.length>1)return
        drawing.current=true
        measure()
        const from=start.current??{x:g.x0,y:g.y0}
        rope.current?.begin(from.x-origin.current.x,from.y-origin.current.y)
        if(from.x!==g.x0||from.y!==g.y0)live.current.strokeMove(g.x0-origin.current.x,g.y0-origin.current.y)
      },
      onPanResponderStart:(_,g)=>{if(g.numberActiveTouches>1)live.current.strokeEnd(false)},
      onPanResponderMove:(_,g)=>{
        if(g.numberActiveTouches>1)live.current.strokeEnd(false)
        else live.current.strokeMove(g.moveX-origin.current.x,g.moveY-origin.current.y)
      },
      onPanResponderRelease:()=>live.current.strokeEnd(true),
      onPanResponderTerminate:()=>live.current.strokeEnd(false),
      onPanResponderTerminationRequest:()=>false
    })
  },[])
  // WebKit can send several moves with the same timestamp. Use the pointer's
  // own samples so the last segment reaches the finger before a release.
  useLayoutEffect(()=>{
    if(!webPointers)return
    const node=sand.current as unknown as HTMLElement|null
    if(!node?.addEventListener)return
    const cancel=()=>live.current.strokeEnd(false)
    const down=(event:PointerEvent)=>{
      if(pointer.current!==null){cancel();return}
      if(!event.isPrimary||event.button!==0||!(event.target instanceof Element)||!node.contains(event.target))return
      if(live.current.phase!=='play'){skipClick.current=true;return}
      skipClick.current=false
      pointer.current=event.pointerId
      const rect=node.getBoundingClientRect()
      origin.current={x:rect.left,y:rect.top}
      start.current={x:event.clientX-rect.left,y:event.clientY-rect.top}
      // Keep the original target for taps, even on the edge of a word.
      const tile=event.target.closest('[role="button"]')
      const target=tile&&node.contains(tile)?tile:node
      try{target.setPointerCapture(event.pointerId)}catch{cancel();return}
      if(!tile){
        drawing.current=true
        rope.current?.begin(start.current.x,start.current.y)
      }
    }
    const move=(event:PointerEvent)=>{
      const from=start.current
      if(!from||event.pointerId!==pointer.current)return
      const x=event.clientX-origin.current.x,y=event.clientY-origin.current.y
      if(!drawing.current){
        if(Math.hypot(x-from.x,y-from.y)<=7)return
        drawing.current=true
        rope.current?.begin(from.x,from.y)
      }
      live.current.strokeMove(x,y)
    }
    const up=(event:PointerEvent)=>{
      if(event.pointerId!==pointer.current)return
      move(event)
      live.current.strokeEnd(true)
    }
    const lost=(event:PointerEvent)=>{
      if(event.pointerId===pointer.current)cancel()
    }
    // WebKit can deliver a click immediately after the rope caught the word.
    // A new pointer down or keyboard activation is a separate selection.
    const click=(event:MouseEvent)=>{
      if(skipClick.current&&event.detail>0){
        event.preventDefault()
        event.stopPropagation()
      }
    }
    const hold=(event:TouchEvent)=>{if(event.cancelable)event.preventDefault()}
    window.addEventListener('pointerdown',down,true)
    node.addEventListener('pointermove',move)
    node.addEventListener('pointerup',up)
    node.addEventListener('pointercancel',lost)
    node.addEventListener('lostpointercapture',lost)
    node.addEventListener('click',click,true)
    node.addEventListener('touchmove',hold,{passive:false})
    return ()=>{
      window.removeEventListener('pointerdown',down,true)
      node.removeEventListener('pointermove',move)
      node.removeEventListener('pointerup',up)
      node.removeEventListener('pointercancel',lost)
      node.removeEventListener('lostpointercapture',lost)
      node.removeEventListener('click',click,true)
      node.removeEventListener('touchmove',hold)
    }
  },[])
  // On a keyboard: Tab reaches every word, Enter pulls four roped words, Escape drops them.
  useLayoutEffect(()=>{
    if(native||typeof window==='undefined')return
    const down=(event:KeyboardEvent)=>{
      if(event.ctrlKey||event.metaKey||event.altKey)return
      const now=live.current,held=document.activeElement as HTMLElement|null
      const id=held&&held!==document.body&&held.tabIndex>=0?held.getAttribute('data-testid')??'other':''
      if(event.key==='Escape'&&now.phase==='play'){now.drop();return}
      if(event.key!=='Enter')return
      // A focused button keeps its own Enter, except a word once four are roped.
      if(event.repeat){event.preventDefault();return}
      if(now.phase==='done'){
        if(id||now.auto||Date.now()-ended.current<700)return
        now.leave()
      }else if(now.phase==='play'&&picked4.current&&(!id||id.startsWith('tile-')))now.pull()
      else return
      event.preventDefault()
      event.stopPropagation()
    }
    const interrupt=()=>live.current.strokeEnd(false)
    window.addEventListener('blur',interrupt)
    window.addEventListener('resize',interrupt)
    window.addEventListener('keydown',down,true)
    return ()=>{
      window.removeEventListener('blur',interrupt)
      window.removeEventListener('resize',interrupt)
      window.removeEventListener('keydown',down,true)
    }
  },[])
  const picked4=useRef(false)
  picked4.current=ready

  const status=revising?action.swap:note?.kind==='won'?c.won:note?.kind==='lost'?c.lost:note?.kind==='right'?c.right(note.name??''):note?.kind==='wrong'?c.wrong:
    note?.kind==='near'?c.near:note?.kind==='repeat'?c.repeat:note?.kind==='four'?c.four:note?.kind==='none'?c.none:
    picked.length?c.count(picked.length):c.hint
  const why=workshop&&(note?.kind==='right'||note?.kind==='won')?workshop.why(pulls,view.bundled[view.bundled.length-1]):undefined
  const announcement=why?status+' '+why:status
  useEffect(()=>{if(Platform.OS==='ios'&&announcement.trim())AccessibilityInfo.announceForAccessibility(announcement)},[announcement])
  const score=lassoScore(round,view,frozen??0)
  const good=note?.kind==='right'||note?.kind==='won'
  const count=view.bundled.length+'/'+round.groups.length
  const labels=counters[locale]
  // Practice, hidden clocks and finished rounds need no live point estimate.
  // Count only earned bundles, even when the remaining answers are revealed.
  const showGroups=!!workshop||view.over||calm&&round.timed
  const stacked=side||!!workshop

  return <View testID="lasso" style={{flex:1,backgroundColor:'#E7C88F',overflow:'hidden'}}>
    <Image accessible={false} source={pictures.sand} resizeMode="cover" fadeDuration={0} style={[fill,{width:'100%',height:'100%'}]}/>
    {side&&<LinearGradient pointerEvents="none" colors={['#294665',navy,ink]} style={{position:'absolute',right:0,top:0,bottom:0,width:dock}}/>}
    <View style={side?{position:'absolute',right:0,top:4,width:dock,gap:5}:undefined}>
    <View style={{...spread,gap:side?3:6,paddingTop:short?2:8,paddingHorizontal:side?4:8,minHeight:top}}>
      <Back onPress={exit} testID={workshop?'workshop-close':undefined}/>
      <View style={{...row,flex:1,maxWidth:370,minHeight:44,borderRadius:14,backgroundColor:navy}}>
        <View style={{...(stacked?center:row),flex:1,justifyContent:stacked?'center':'space-evenly'}}>
          <View style={{...(stacked?row:center),gap:stacked?5:0}}>
            <T title verbatim color="#FFF9EB" size={15} style={{lineHeight:21}}>{workshop?.title??c.title}</T>
            {!showGroups&&<View accessible accessibilityLabel={labels.groups+' '+count}>
              <T title verbatim size={15} color="#66E4CE" style={{lineHeight:20}} testID="lasso-progress">{count}</T>
            </View>}
          </View>
          <View accessible accessibilityLabel={(workshop?.title??c.title)+'. '+c.ropes(view.ropes)} testID="lasso-ropes" style={{...row,gap:1}}>
            {Array.from({length:LASSO_ROPES},(_,i)=><Life key={i} spent={i>=view.ropes} motion={motion}/>)}
          </View>
        </View>
        <View style={{height:27,width:1,backgroundColor:'#BDD1E940'}}/>
        <View style={{...center,width:side?65:76}}>
          {showGroups?<View accessible accessibilityLabel={labels.groups+' '+count} style={center}>
            <T verbatim color="#BDD1E9" size={15} style={{lineHeight:20}} testID="lasso-caption">{labels.groups}</T>
            <T title verbatim size={18} color="#66E4CE" style={{lineHeight:23}} testID={workshop?'workshop-count':'lasso-progress'}>{count}</T>
          </View>:<Worth round={round} view={view} born={born} frozen={frozen} tick={clock} label={c.worth}/>}
        </View>
      </View>
    </View>
    <View style={side?{...row,gap:3,paddingHorizontal:4}:{top:3}}>
    {target!==undefined&&<View style={{...row,alignSelf:'center',gap:4,marginTop:side?0:-2,marginBottom:side?0:2,paddingHorizontal:side?4:9,borderRadius:10,backgroundColor:navy}}>
      <Pic name="icons/banner" size={18}/><T title color={white} size={15}>{c.goal(target)}</T>
    </View>}
    {clock&&<Speed bar={side?dock-(target===undefined?112:196):150} born={born} frozen={frozen} lost={view.over&&!view.solved} label={c.speed}/>}
    {calm&&round.timed&&!view.over&&<T testID="lasso-speed-rule" title size={15} style={{flexShrink:1}} color={side?white:navy}>
      {({en:'Speed bonus up to 20 points',bs:'Za brzinu do 20 bodova',hr:'Za brzinu do 20 bodova',sr:'За брзину до 20 поена'})[locale]}
    </T>}
    </View>
    </View>

    <View ref={sand} testID="lasso-sand" {...(webPointers?{}:pan.panHandlers)} style={{flex:1,marginRight:dock,...(native?null:{touchAction:'none',userSelect:'none'} as object)}} onLayout={event=>{
      const {width,height}=event.nativeEvent.layout
      if(Math.abs(width-stage.w)>1||Math.abs(height-stage.h)>1){
        strokeEnd(false)
        if(width>80&&height>80)setStage({w:width,h:height})
      }
      if(!webPointers)measure()
    }}>
      {rows.map((g,r)=><Bundle key={'plate'+g} layer="plate" x={ox} y={oy+r*(th+gapY)} w={bw} h={th} u={u} name="" hue={hues[g%hues.length]}
        wait={170} motion={motion} cheer={0}/>)}
      {round.words.map((word,i)=>{
        const spot=spots[i],state=spot.row>=0?'bundled':picked.includes(i)?'roped':'free'
        return <Tile key={i} index={i} word={word} x={spot.x} y={spot.y} w={tw} h={th} u={u} font={spot.row>=0&&side?Math.min(font(word),th*.39):font(word)} cyrillic={cyrillic} layout={layout}
          state={state} hot={hot.includes(i)} pull={tug[i]} shake={shakes[i]} z={spot.row>=0?(phase==='pulling'&&spot.row===rows.length-1?3:1):state==='roped'?3:2}
          wait={i*(round.mode==='endless'?5:14)} motion={motion} calm={calm} locked={phase!=='play'} label={word+(state==='roped'?', '+c.roped:'')} onPress={press}/>
      })}
      {rows.map((g,r)=><Bundle key={'rope'+g} layer="rope" x={ox} y={oy+r*(th+gapY)} w={bw} h={th} u={u} name={round.groups[g].name} hue={hues[g%hues.length]}
        wait={170} motion={motion} cheer={cheer?1+r*80:0} label={round.groups[g].name+': '+round.groups[g].members.map(i=>round.words[i]).join(', ')}/>)}
      {/* Rope and flying pieces may cross the edge of the sand. They are cut here, in a layer
          that holds nothing a tap or a screen reader can bring into view. */}
      <View pointerEvents="none" style={[fill,{overflow:'hidden',zIndex:5}]}>
        <Rope ref={rope} d={d} motion={motion}/>
        {burst&&<Burst key={burst.id} at={burst.at} d={d*1.1} size={tw}/>}
      </View>
    </View>

    <LinearGradient colors={['#0D203B00','#0D203BF2',ink]} locations={[0,.24,1]} style={side?{position:'absolute',right:0,bottom:0,width:dock,top:workshop?66:calm&&round.timed?112:88,justifyContent:'center',paddingBottom:6,gap:5}:{paddingHorizontal:8,paddingTop:16,paddingBottom:short?8:14,gap:6}}>
      <View aria-live="polite" style={{minHeight:large?48:40,justifyContent:'center',paddingHorizontal:6,flexGrow:side?1:0}}>
        {why?<T verbatim size={15} color={gold} testID="workshop-why">{why}</T>
          :<T size={15} color={good?gold:white} lines={side?3:2} testID="lasso-status">{status}</T>}
      </View>
      <View style={{...row,gap:side?4:8,minHeight:side?54:66,width:side?dock-12:Math.min(w-16,560),alignSelf:'center'}}>
        {phase==='done'&&workshop?
          <CTA label={workshop.review} testID="workshop-review" onPress={leave} size={side?17:22} style={{flex:1,minHeight:side?54:64}}/>
        :phase==='done'?<>
          <View accessible accessibilityLabel={c.scored(score)} style={{...(auto?row:center),gap:auto?9:0,paddingHorizontal:6}}>
            <T verbatim color="#BDD1E9" size={auto?18:15} style={{lineHeight:auto?26:21}}>{labels.score}</T>
            <T title size={side?23:30} color="#FFD15B" testID="lasso-score" style={{lineHeight:side?32:41}}>{score}</T>
          </View>
          {!auto&&<CTA label={c.next} testID="lasso-continue" onPress={leave} size={side?16:24} style={{flex:1,minHeight:side?54:64}}/>}
        </>:<>
          <CTA label={c.pull} size={side?17:24} testID="lasso-pull" disabled={!ready||phase!=='play'} onPress={pull} style={{flex:1,minHeight:side?54:64}}/>
          <Tap face={offer?'gold':'blue'} quiet verbatim testID={offer?'lasso-recall':'lasso-drop'}
            label={offer?action.label:c.drop} onPress={offer?restore:drop}
            disabled={!offer&&(!picked.length||phase!=='play')}
            style={{minWidth:side?78:96,minHeight:side?54:64,paddingHorizontal:side?8:12}}>
            <T verbatim title size={side&&offer?15:17} color={offer?ink:white} lines={1}>{offer?action.recall:c.drop}</T>
          </Tap>
        </>}
      </View>
    </LinearGradient>
  </View>
}

export function Lasso(props:LassoProps){
  const {seed,locale,difficulty,mode,timed}=props.round
  return <Play key={[seed,locale,difficulty,mode,timed].join('/')} {...props}/>
}
