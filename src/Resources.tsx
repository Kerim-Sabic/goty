import React,{useState} from 'react'
import {Modal,Platform,Pressable,ScrollView,View} from 'react-native'
import {useScreen,Tap,T,center,row,fill} from './ui'
import {Mark} from './Mark'
import {BANNERS} from '../packages/game-core/world'
import {resourceGuide,type Resource} from '../packages/game-core/resourceGuide'

function focus(id:string){
 if(Platform.OS==='web')requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-testid="'+id+'"]')?.focus())
}

export function Resources({banner,scout,gold,settings}:{banner:number,scout:number,gold:number,settings:()=>void}){
 const {w,h,large,locale='en'}=useScreen()
 const [open,show]=useState<Resource>()
 const names=resourceGuide[locale]
 const labeled=w>=(large?462:locale==='en'?378:401)
 const slim=w<355,shallow=h<318
 const counters={banner:banner+' / '+BANNERS,scout:String(scout),gold:String(gold)}
 const close=()=>{focus('resource-'+open);show(undefined)}
 const dismiss={en:'Close',sr:'Затвори',bs:'Zatvori',hr:'Zatvori'}[locale]
 return <>
  <View style={{...row,alignSelf:'center',width:Math.min(w-(slim?14:28),520),gap:slim?5:10,paddingTop:shallow?0:h<740?4:12}}>
    <View style={{...row,flex:1,borderRadius:18,backgroundColor:'#0B1A32F2'}}>
    <View pointerEvents="none" style={{...fill,borderRadius:18,borderColor:'#BDD8FF2B',borderWidth:1}}/>
    {(['banner','scout','gold'] as const).map((k,i)=>{
     const text=counters[k],label=names[k].name
     const long=text.length>5
     return <React.Fragment key={k}>
      {!!i&&<View style={{width:1,height:21,backgroundColor:'#97B3D138'}}/>}
      <Tap label={label+', '+text} verbatim testID={'resource-'+k} hint={names[k].description}
       onPress={()=>show(k)} style={{flex:1,height:labeled&&large?49:44,...center,borderRadius:14}}>
        <View style={{...row,gap:slim?3:6,paddingHorizontal:3}}>
         <Mark name={k} size={long?20:slim?25:28}/>
         <View style={{alignItems:labeled?'flex-start':'center',flexShrink:1}}>
          {labeled&&<T verbatim lines={1} size={15} color="#BBD0E6" style={{fontSize:large?15:13,lineHeight:large?18:16}}>{label}</T>}
          <T testID={'map-'+k} title verbatim size={17} lines={1} color="#FFF9ED"
           style={{lineHeight:large?22:20,letterSpacing:0,...(long||slim&&text.length>=5?{fontSize:long?13:16}:{})}}>{text}</T>
         </View>
        </View>
      </Tap>
     </React.Fragment>
    })}
    </View>
    <Tap label="Settings" style={{...center,width:44,height:44,borderRadius:22,backgroundColor:'#132743EF',
      borderWidth:1,borderColor:'#B6DFFF36'}} onPress={settings}><Mark name="gear" size={25} style={{alignSelf:'center'}}/></Tap>
  </View>
  {open&&<Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={close} onShow={()=>focus('resource-close')}>
   <View style={{...center,flex:1,padding:shallow?8:16,backgroundColor:'#030D21B8'}}>
    <Pressable accessible={false} focusable={false} style={fill} onPress={close}/>
    <View testID="resource-guide" accessibilityViewIsModal style={{width:'100%',maxWidth:410,maxHeight:'100%',padding:shallow?12:20,
      borderRadius:24,backgroundColor:'#122642',borderColor:'#415879',borderWidth:1}}>
     <View style={{...row,gap:12}}>
      <Mark name={open} size={shallow?44:56}/>
      <View style={{flex:1}}>
       <T title verbatim color="#FFF9EB" size={21} style={{textAlign:'left'}}>{names[open].name}</T>
       <T title verbatim color="#FFD271" size={18} style={{textAlign:'left'}}>{counters[open]}</T>
      </View>
      <Tap testID="resource-close" label={dismiss} verbatim feedback="back" onPress={close}
        style={{...center,width:44,height:44,borderRadius:22,backgroundColor:'#294361'}}><Mark name="close" size={26} style={{alignSelf:'center'}}/></Tap>
     </View>
     <ScrollView bounces={false} style={{flexShrink:1,marginTop:shallow?8:16}}>
      <T verbatim color="#E3EFFC" size={17} style={{textAlign:'left',lineHeight:large?26:24}}>{names[open].description}</T>
     </ScrollView>
    </View>
   </View>
  </Modal>}
 </>
}
