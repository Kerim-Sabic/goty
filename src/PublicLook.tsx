// What one player sees of another: a hero and an outfit, exactly as the server let it through.
// A face to tap, a sheet that shows the outfit large and leads to the shop page that sells it,
// and the one request that tells the server which look to show for this player.
// Nothing here knows who a player is: a look holds no name, account or inventory.
import React,{useEffect,useRef,useState} from 'react'
import {Modal,Pressable,ScrollView,View} from 'react-native'
import type {Locale} from '../packages/game-core/common'
import {outfits} from '../packages/game-core/progress'
import {monthlyNames} from '../packages/game-core/monthly'
import {lookOf,lookProduct,type PublicLook} from '../packages/game-core/publicLook'
import type {Connection} from './service'
import {Character,cap} from './Lodge'
import {translate} from './words'
import {T,Tap,CTA,IconFace,center,fill,white,gold,useScreen} from './ui'

type Line=[string,string,string,string]
const locales:Locale[]=['en','bs','hr','sr']
const copy={
 close:['Close','Zatvori','Zatvori','Затвори'],
 view:['View outfit','Pogledaj odjeću','Pogledaj odjeću','Погледај одећу'],
 first:['Starting outfit','Početna odjeća','Početna odjeća','Почетна одећа'],
 monthly:['Monthly look with Witlands Plus','Mjesečna odjeća uz Witlands Plus','Mjesečna odjeća uz Witlands Plus','Месечна одећа уз Witlands Plus'],
 flight:['From the First Flight set','Iz kompleta Prvi let','Iz kompleta Prvi let','Из комплета Први лет'],
 mate:['Crew mate','Član ekipe','Član ekipe','Члан екипе'],
 crew:['Your crew','Tvoja ekipa','Tvoja ekipa','Твоја екипа'],
 captures:['Latest captures','Posljednja osvajanja','Posljednja osvajanja','Последња освајања'],
 side:['Your side','Tvoja strana','Tvoja strana','Твоја страна'],
 rivals:['Rivals','Suparnici','Suparnici','Ривали'],
 open:['Open seat','Slobodno mjesto','Slobodno mjesto','Слободно место'],
 next:['Continue','Nastavi','Nastavi','Настави'],
} satisfies Record<string,Line>
/** The words of this file in the player's language. */
export const lookText=(locale:Locale,key:keyof typeof copy)=>copy[key][Math.max(0,locales.indexOf(locale))]
/** The outfit's name, as the wardrobe shows it. */
export function outfitName(look:PublicLook,locale:Locale){
 return translate(locale,look.skin===17?'First Flight':outfits[look.skin]??monthlyNames[look.skin-5]??outfits[0])
}
export const heroName=(look:PublicLook,locale:Locale)=>translate(locale,cap(look.role))
/** How this outfit is come by, in one line. */
function origin({skin}:PublicLook,locale:Locale){
 if(skin===17)return lookText(locale,'flight')
 if(skin>=5)return lookText(locale,'monthly')
 return skin?translate(locale,skin===4?'Shop exclusive':'Earned in the free chest'):lookText(locale,'first')
}

/** A player's hero on the shared round button face. With press it opens the outfit. `active` is the gold face. */
export function Face({look,size,who,locale,press,id,active=false}:{look:PublicLook,size:number,who:string,locale:Locale,press?:()=>void,id?:string,active?:boolean}){
 const label=[who,heroName(look,locale),outfitName(look,locale)].filter(Boolean).join(' · ')
 const disc=<IconFace size={size} active={active}>
  <Character portrait role={look.role} skin={look.skin} width={size*(look.skin===17?.98:.84)}/>
 </IconFace>
 if(!press)return <View accessible accessibilityRole="image" accessibilityLabel={label} testID={id}>{disc}</View>
 return <Tap verbatim label={label+'. '+lookText(locale,'view')} testID={id} onPress={press} style={center}>
  <View style={{...center,minWidth:44,minHeight:44}}>{disc}</View>
 </Tap>
}
/** A seat nobody's hero stands on: a bot, or still open. */
export function Seat({size,bot=false,locale}:{size:number,bot?:boolean,locale:Locale}){
 const label=bot?translate(locale,'Bot'):lookText(locale,'open')
 return <View accessible accessibilityRole="image" accessibilityLabel={label} style={{...center,width:size,height:size}}>
  <View style={{...center,width:size*.86,height:size*.86,borderRadius:size,borderWidth:1.5,
    borderColor:bot?'#ACEBFF':'#476587',backgroundColor:bot?'#123E63':'#08172C'}}>
   {bot&&<T verbatim title size={15} color="#95DBFF" lines={1}>{label}</T>}
  </View>
 </View>
}

/** The outfit shown large, with what it is and where it comes from. `shop` adds the way to its shop page. */
export function LookSheet({look,who,locale,close,shop}:{look:PublicLook,who:string,locale:Locale,close:()=>void,shop?:(product:string)=>void}){
 const {w,h,reduced}=useScreen()
 const product=shop?lookProduct(look):undefined
 const size=Math.min(w*.56,h*.3,230)
 return <Modal transparent visible onRequestClose={close} statusBarTranslucent animationType={reduced?'none':'fade'}>
  <View style={{flex:1,...center,backgroundColor:'#03091ADA',padding:12}}>
   <Pressable style={fill} accessible={false} focusable={false} onPress={close} testID="look-backdrop"/>
   <View accessibilityViewIsModal testID="look-sheet" style={{width:'100%',maxWidth:400,maxHeight:h-24,overflow:'hidden',
     backgroundColor:'#102A4E',borderRadius:24,borderWidth:2,borderColor:'#D39D47'}}>
    <ScrollView style={{flexShrink:1}} contentContainerStyle={{...center,gap:5,padding:16,paddingBottom:10}}>
     {!!who&&<T verbatim color="#C2DCF7" size={15} testID="look-who">{who}</T>}
     <Character portrait cheer role={look.role} skin={look.skin} width={size}/>
     <T verbatim title color={gold} size={26} testID="look-title">{outfitName(look,locale)}</T>
     <T verbatim title color={white} size={19} testID="look-hero">{heroName(look,locale)}</T>
     <T verbatim color="#D6E8FF" size={16} testID="look-origin">{origin(look,locale)}</T>
    </ScrollView>
    {/* The ways out stay in view while a tall figure and large text scroll above them. */}
    <View style={{gap:7,paddingHorizontal:16,paddingTop:10,paddingBottom:12,borderTopWidth:1,borderTopColor:'#2A4D7C'}}>
     {product&&<CTA testID="look-shop" label={translate(locale,'Preview in shop')} onPress={()=>shop!(product)}/>}
     <Tap verbatim face="blue" testID="look-close" label={lookText(locale,'close')} onPress={close} style={{...center,minHeight:52,paddingHorizontal:10}}>
      <T verbatim title color={white} size={19}>{lookText(locale,'close')}</T>
     </Tap>
    </View>
   </View>
  </View>
 </Modal>
}

/** One sheet for a screen: inspect(look, who) opens it. With go, an outfit that is sold leads to its shop page;
 * pass shop=false for a look whose page should not be offered, the player's own or one seen mid-match. */
export function useLookSheet(locale:Locale,go?:(page:string)=>void){
 const [seen,show]=useState<{look:PublicLook,who:string,shop:boolean}>()
 const sheet=seen?<LookSheet look={seen.look} who={seen.who} locale={locale} close={()=>show(undefined)}
   shop={seen.shop&&go?product=>{show(undefined);go('Shop/'+product)}:undefined}/>:null
 return {sheet,inspect:(look:PublicLook,who:string,shop=true)=>show({look,who,shop})}
}

/** Tells the server which hero and outfit to show other players for this account: the two fields, nothing else.
 * Sent when the account or the choice changes, a moment after the last change. A send that fails is tried
 * again when the server is next heard from, four times at most, never in a loop. What others then see is
 * decided by the server from the shop's own record, so a paid outfit that is not owned is never shown. */
export function useLookSync(net:Pick<Connection,'hello'|'request'>,save:{role:unknown,skin:unknown}){
 const look=lookOf(save),id=net.hello?net.hello.user+'/'+look.role+'/'+look.skin:''
 const state=useRef({sent:'',busy:false,failed:'',fails:0}),[turn,next]=useState(0)
 const request=useRef(net.request)
 request.current=net.request
 useEffect(()=>{
  const s=state.current
  if(!id){s.sent='';return}
  if(s.sent===id||s.busy||(s.failed===id&&s.fails>=4))return
  const timer=setTimeout(()=>{
   s.busy=true
   request.current({op:'look.set',look:{role:look.role,skin:look.skin}}).then(()=>{
    s.sent=id;s.failed='';s.fails=0;s.busy=false
    next(n=>n+1)     // a choice made while this one was on its way goes next
   },()=>{
    s.fails=s.failed===id?s.fails+1:1;s.failed=id;s.busy=false
   })
  },400)
  return ()=>clearTimeout(timer)
 },[id,net.hello,turn])
}
