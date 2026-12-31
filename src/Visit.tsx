import React,{useRef,useState} from 'react'
import {Platform,Share,View} from 'react-native'
import {ids,seedFor,type GameId} from '../packages/game-core/common'
import {products} from '../packages/game-core/catalog'
import {outfits} from '../packages/game-core/progress'
import {monthlyNames} from '../packages/game-core/monthly'
import {encodeIsland,type IslandCard} from '../packages/game-core/postcard'
import {CTA,Pic,T,Tap,center,gold,row,useScreen,white} from './ui'
import {Character,Titlebar,type Hub} from './Lodge'
import {navy} from './Chrome'
import {games,titles} from './Arcade'
import {gameProps} from './ArcadeDisplay'
import {realms,SkyWorld} from './Realms'
import {translate} from './words'
import {copyShareLink} from './clip'

type Props=Pick<Hub,'save'|'go'>&{
 card:IslandCard,guest:boolean,play:()=>void,back:()=>void,
 renderIsland:(side:number,middle:number)=>React.ReactNode
}
// Treat a visit like a photograph. Every detail needed for this scene is in
// the invitation. A reaction goes back through the visitor's own share sheet.
export function Visit({card,guest,play,back,save,go,renderIsland}:Props){
 const {h,w,large}=useScreen(),short=h<710
 const [game,choose]=useState<GameId>(card.game)
 const [stamp]=useState(Date.now)
 const [message,say]=useState(''),sending=useRef(false)
 const [capital,showCapital]=useState(false)
 const {world,skin,role,landmark}=card
 const title=(id:string)=>products.find(p=>p.id===id)?.title
 const product=capital&&landmark?'capital-'+landmark:skin===17?'starter':skin===4?'divine-'+role:undefined
 const outfit=product?title(product):skin>=5?monthlyNames[skin-5]:outfits[skin]
 const tr=(s:string)=>translate(save.locale,s)
 const base=Platform.OS==='web'?window.location.origin+window.location.pathname:process.env.EXPO_PUBLIC_WEB_URL||'witlands://play'
 const href=base+'?visit='+encodeIsland({...card,game,seed:seedFor(stamp,game,'island')})
 async function send(){
  if(sending.current)return
  sending.current=true
  const text=guest?tr('A great island! Thanks for the challenge.'):href
  say('')
  try{
   if(Platform.OS!=='web')await Share.share({message:text})
   else if(typeof navigator.share==='function')await navigator.share(guest?{text}:{url:href})
   else if(await copyShareLink(text))say(guest?'Cheer copied. Send it to your friend.':'Link copied')
   else say('Sharing unavailable')
  }catch(e){if((e as Error)?.name!=='AbortError')say('Sharing unavailable')}
  finally{sending.current=false}
 }
 const [space,layout]=useState(0)
 const side=Math.min(w*.335,space/3.42)
 const middle=space*.5+side*.08
 const setGame=(id:GameId)=>{choose(id);say('')}
 return <View testID={guest?'island-visit':'island-postcard'} style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={world}/>
  <View style={{backgroundColor:'#091A30D9'}}>
   <Titlebar label={guest?'Island visit':'Island postcard'} back={back}/>
  </View>
  <View style={{flex:1}} pointerEvents="none" onLayout={e=>layout(e.nativeEvent.layout.height)}>
   {space>0&&renderIsland(side,middle)}
  </View>
  <View style={{backgroundColor:navy,borderTopWidth:2,borderTopColor:'#F1BF63',paddingHorizontal:12,paddingTop:short?5:12,paddingBottom:short?8:16,gap:short?4:9}}>
   {guest?<View style={{gap:short?3:7}}>
    <View style={{...row,gap:7}}>
     <Tap label="Hero" selected={!capital} testID="visit-hero" style={{...center,width:56,height:56,borderRadius:28,borderWidth:2,borderColor:capital?'#5080A9':gold,backgroundColor:'#1E3959'}} onPress={()=>showCapital(false)}>
      <Character width={49} role={role} skin={skin} portrait/>
     </Tap>
     {landmark&&<Tap label="Capital" selected={capital} testID="visit-capital" onPress={()=>showCapital(true)}
       style={{...center,width:56,height:56,borderRadius:28,borderWidth:2,borderColor:capital?gold:'#5080A9',backgroundColor:'#1E3959'}}>
       <Pic name={'celestial/'+landmark} size={49}/>
     </Tap>}
     {product?<Tap face="blue" testID="visit-try" label={tr('Try it on')+' · '+tr(outfit!)} style={{...center,flex:1,padding:8}} onPress={()=>go('Try/'+product)}>
      <T size={16} title color={white}>{outfit}</T><T size={15} title color={gold}>Try it on</T>
     </Tap>:<View style={{flex:1}}><T size={18} title color={white}>{outfit}</T><T size={15} color={gold}>{realms[world].name}</T></View>}
    </View>
    <View style={{...row,gap:8}}>
     <Pic name={gameProps[game]} size={36}/><T size={18} title color={white} style={{flexShrink:1}}>{titles[game]}</T>
    </View>
    <CTA testID="visit-play" size={short?19:22} label="Play the challenge" onPress={play}/>
    <Tap face="slate" testID="visit-cheer" label="Send a cheer" onPress={()=>void send()} style={center}><T color={gold} title size={17}>Send a cheer</T></Tap>
   </View>:<>
    <T color="#CDE7FE" size={15}>Choose a puzzle for visitors</T>
    <T color={white} size={short?20:24} title>{titles[game]}</T>
    <View style={{...row,flexWrap:'wrap',marginVertical:3}}>
     {ids.filter(id=>games[id]).map(id=><Tap key={id} testID={'invite-'+id} label={titles[id]} selected={id===game} onPress={()=>setGame(id)}
       style={{...center,width:w<382?'25%':'12.5%',height:short?44:50}}>
      <View style={{...center,width:44,height:44,borderRadius:22,backgroundColor:id===game?'#FFE396':'transparent'}}>
       <Pic name={gameProps[id]} size={34}/>
      </View>
     </Tap>)}
    </View>
    <CTA label="Share your island" size={large&&w<360?18:22} testID="invite-share" onPress={()=>void send()}/>
   </>}
   {!!message&&<View accessibilityLiveRegion="polite"><T size={15} color={white} testID="visit-status">{message}</T></View>}
  </View>
 </View>
}
