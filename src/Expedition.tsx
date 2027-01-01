import React,{useEffect,useRef,useState} from 'react'
import {View,Animated,Platform,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {petalLooks} from '../packages/game-core/petalLooks'
import {bankOf,type Bank} from '../packages/game-core/canalRoutes'
import type {Ornament} from '../packages/game-core/garden'
import {bridgeGuide} from './bridgeGuide'
import {built,stepOf,sectionResult,type BridgeBook} from '../packages/game-core/expedition'
import {nextPrize,type Save} from '../packages/game-core/progress'
import {PetalStage} from './PetalStage'
import {Back,navy} from './Chrome'
import {useScreen,Pic,Tap,CTA,T,row,center,spread,gold,white,ink,fill} from './ui'
import {decimal,difference,wordsFor} from './bridgeCopy'

const ice='#BDDFF3',aqua='#6DF0D2'
const shade={textShadowColor:'#2D1935D1',textShadowOffset:{width:0,height:2},textShadowRadius:4}
export function MarketGift({item,size,bank,preview=false}:{item:Ornament,size:number,bank?:Bank,preview?:boolean}){
 return <View pointerEvents="none" testID={preview?'gift-preview-'+bank:'installed-'+item}
  style={{position:'absolute',left:size*(bank==='east'?.542:.254),top:size*.342,width:size*.204,height:size*.19,...center}}>
   <View style={{position:'absolute',bottom:size*.003,width:size*.19,height:size*.039,borderRadius:size*.1,backgroundColor:'#125D7A70',borderColor:'#D3FFFCA9',borderWidth:1.5}}/>
   <Pic name={'crossing/market-'+item} size={size*.19}/>
 </View>
}

export function StageSky(){
 const {w,h}=useScreen()
 return <View style={fill} pointerEvents="none">
  <Pic name="realm/sky/petalreach" size={w} style={{height:h}} fit="cover"/>
  <LinearGradient style={fill} colors={['#091D38F9','#091D38B2','#4329473C','#131A3F56','#102641F7',navy]} locations={[0,.14,.31,.45,.67,.82]}/>
 </View>
}
type Props={save:Save,book:BridgeBook,go:(page:string)=>void,begin:()=>void,change:(book:BridgeBook)=>void,arrival:boolean}
export function Expedition({save,book,go,begin,change,arrival}:Props){
 const {w,h,reduced,large,calm}=useScreen(),l=save.locale,t=wordsFor(l)
 const bank=bankOf(book.water)
 const step=stepOf(book),n=built(book),r=sectionResult(book)
 const [inspect,open]=useState(false)
 const [trial,preview]=useState(false)
 const [animate,roll]=useState(arrival&&!reduced&&!calm)
 const short=h<690||large&&h<775
 const ready=n===3,prize=nextPrize(save)
 const zoom=useRef(new Animated.Value(animate?1.33:1)).current
 const [space,measure]=useState<number>()
 // Keep a gap between the count, the brass rim and the row of finishes.
 const width=Math.min(w-20,h*(short?.58:.64),space==null?w:Math.max(60,(space-19)/.68))
 const close=()=>go('Islands')
 useEffect(()=>{
   if(!animate||reduced||calm){zoom.setValue(1);return}
   const move=Animated.timing(zoom,{toValue:1,duration:520,useNativeDriver:Platform.OS!=='web'})
   move.start()
   const end=setTimeout(()=>roll(false),ready?3280:1120)
   return ()=>{move.stop();clearTimeout(end)}
 },[animate,reduced,calm])
 const guide=bridgeGuide({...save,bridge:book})
 const choose=guide.next==='chooseLook'
 const displayKeepers=choose&&!inspect&&space!==undefined&&space-width*.68>92
 const training=step===0?'start':step===1?'next':'last'
 function advance(){
  if(inspect)open(false)
  else if(choose)go('PetalWardrobe')
  else if(book.last)go(book.water?'Market':'Garden')
  else if(step===3)go('Survey')
  else begin()
 }
 const detail=r?decimal(r.guess,l)+' cm   ·   '+difference(r.guess,r.truth,'cm',l):''
 return <View testID="expedition" style={{flex:1}}>
  <StageSky/>
  <View style={{...spread,zIndex:2,paddingHorizontal:12,paddingTop:short?2:12}}>
    <View style={{width:short?64:80,alignItems:'flex-start'}}><Back testID="route-back" onPress={inspect?()=>open(false):close}/></View>
    <T title verbatim color={white} size={short?16:22} style={{...shade,flex:1}}>{ready?'Petalreach':t('title')}</T>
    <View style={{width:short?64:80,alignItems:'flex-end'}}>{animate?<Tap testID="route-skip" label={t('skip')} onPress={()=>roll(false)} style={center}>
      <T title verbatim size={short?12:15} color={gold}>{t('skip')}</T></Tap>:null}</View>
  </View>
  <View style={{...center,marginTop:short?1:14,gap:short?2:5,zIndex:2}} accessibilityLiveRegion="polite">
   <T testID="route-status" verbatim title color={white} size={short?24:32} style={shade}>
    {book.flower?t('finished'):book.water?t('grow'):ready?t('complete'):step===1&&book.captured?t('flag'):'Petalreach'}
   </T>
   <View style={{...row,gap:7,backgroundColor:'#10223DED',paddingHorizontal:13,paddingVertical:5,borderRadius:16}}>
    <T verbatim size={15} title color={ready?aqua:gold} testID="route-count">{t('bridge')} {n}/3</T>
    {[1,2,3].map(i=><View key={i} style={{height:10,width:23,borderRadius:5,borderWidth:1.5,borderColor:n>=i?'#B3FFE8':'#6D8EAB',backgroundColor:n>=i?'#21B795':'#16304B'}}/>)}
   </View>
  </View>
  <View onLayout={e=>measure(Math.round(e.nativeEvent.layout.height))} style={{...center,flex:1,minHeight:0,paddingBottom:displayKeepers?66:0}}>
   <Animated.View testID="route-stage" pointerEvents="none" style={{position:'absolute',borderRadius:20,overflow:'hidden',borderWidth:2,borderColor:'#FFDC98',backgroundColor:'#132D47',transform:[{scale:zoom}]}}>
    <PetalStage giftOnRight={bank==='east'} width={width} progress={n} finish={trial?'lantern':book.finish} animate={animate}/>
    {!!book.water&&<MarketGift bank={bank} item={book.flower??'lotus'} size={width}/>}
    <LinearGradient colors={['#366CA240','#366CA200']} style={{position:'absolute',left:0,right:0,top:-1,height:width*.05}}/>
    <LinearGradient colors={['#10264100','#102641A0']} style={{position:'absolute',left:0,right:0,bottom:-1,height:width*.126}}/>
   </Animated.View>
   {displayKeepers&&<View testID="route-lineup" style={{...row,position:'absolute',bottom:5,gap:9}}>
    {petalLooks.slice(0,4).map(look=><Tap key={look.id} verbatim testID={'route-keeper-'+look.index}
     label={look.name[l]} onPress={()=>go('PetalWardrobe/'+look.index)} style={{...center,width:64,height:62}}>
      <View style={{position:'absolute',width:58,height:54,borderRadius:30,backgroundColor:'#122943',borderWidth:1.5,borderColor:'#4F7496'}}/>
      <Pic name={look.art} size={61}/>
    </Tap>)}
   </View>}
  </View>
  <LinearGradient colors={['#0D203B00','#0D203BFA',navy]} locations={[0,.18,1]} style={{paddingHorizontal:16,paddingTop:12,paddingBottom:short?9:18,gap:short?4:10}}>
   {inspect?<ScrollView style={{maxHeight:h*.32}} contentContainerStyle={{gap:6}}>
      {book.steps.map((s,i)=>{
         const v=sectionResult(book,i)!
         return <View key={s.key} style={{...spread,gap:4}}>
           <Pic name={'scale/'+['cat','tv','fridge'][i]} size={50}/>
           <View style={{flex:1}}>
            <T verbatim size={15} color={white}>{t('you')} {v.guess} · {t('actual')} {v.truth} cm</T>
            <T title verbatim color={aqua} size={15}>{difference(v.guess,v.truth,'cm',l)}</T>
           </View><T title color={gold}>{v.score}</T>
         </View>
       })}
       {book.last&&step<3&&<Tap face="blue" testID="route-comparison" label={t(training)} onPress={begin} style={{paddingHorizontal:9}}>
         <T title verbatim color={white}>{t(training)}</T></Tap>}
       {book.best&&<T color={gold} verbatim title>{t('best')} · {book.best.score}/100</T>}
    </ScrollView>:<>
    {!!r&&!ready&&<View testID="route-answer" style={{...center,gap:3}}>
      <T color={gold} verbatim title size={short?20:26} style={shade}>{r.score}/100  ·  {t('actual')} {r.truth} cm</T>
      <T color={white} verbatim size={short?16:18} style={shade}>{t('you')} {detail}</T>
    </View>}
    {ready&&<>
     <T title color={white} verbatim size={16} style={shade}>{trial?t('trial'):t('finishes')+'  ·  '+t('free')}</T>
     <View style={{...row,gap:4}}>
      {(['cedar','jade','lantern'] as const).map(f=>{
        const on=trial?f==='lantern':f===book.finish
        return <Tap face={on?'gold':'blue'} testID={'finish-'+f} selected={on} key={f} verbatim label={t(f)} style={{flex:1,paddingHorizontal:5}} onPress={()=>{
          preview(f==='lantern')
          if(f!=='lantern')change({...book,finish:f})
        }}><T verbatim title size={15} color={on?ink:white}>{t(f)}</T></Tap>
      })}
     </View>
    </>}
    {!ready&&step>0&&<View style={{...row,gap:4}}>
      <Pic name={'scale/'+(step===1?'tv':'fridge')} size={short?42:62}/>
      <T title size={short?17:21} verbatim color={white}>{step===1?'Pip  →  TV':'TV  →  '+(l==='en'?'Fridge':l==='hr'?'Hladnjak':l==='sr'?'Фрижидер':'Frižider')}</T>
    </View>}
   </>}
   <CTA testID="route-next" label={inspect?t('done'):guide.label} size={short?20:24} onPress={advance}/>
   {!inspect&&ready&&<View style={{...row,gap:6}}>
     <Tap testID={choose?'route-edit':'route-outfits'} label={t(choose?'edit':'wardrobe')} face="blue" style={{flex:1,paddingHorizontal:9}} onPress={()=>go(choose?'Market':'PetalWardrobe')}>
      <T verbatim title size={16} color={white}>{t(choose?'edit':'wardrobe')}</T>
     </Tap>
     {!!book.last&&<Tap face="blue" testID="route-survey" label={t('measure')} style={{width:54}} onPress={()=>go('Survey')}><Pic name="games/scales" size={35}/></Tap>}
     {!!prize&&<Tap testID="route-chest" label="Outfit chest" face="blue" style={{width:68}} onPress={()=>go('Treasure')}><Pic name="treasure/closed" size={38}/></Tap>}
   </View>}
   {!inspect&&<View style={{...row,gap:6}}>
    <Tap testID="route-map" label={t('map')} face="slate" style={{flex:1.24,paddingHorizontal:4}} onPress={close}>
      <T verbatim title size={short?14:16} color={white}>{t('map')}</T>
    </Tap>
    {!!(step||book.best)&&<Tap testID="route-details" label={t('details')} face="slate" style={{flex:1,paddingHorizontal:4}} onPress={()=>open(true)}>
      <T verbatim title size={short?14:16} color={ice}>{t('details')}</T>
    </Tap>}
   </View>}
  </LinearGradient>
 </View>
}
