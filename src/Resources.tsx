import React,{useState} from 'react'
import {Modal,Platform,Pressable,ScrollView,View} from 'react-native'
import {useScreen,Tap,T,center,row,fill} from './ui'
import {Mark} from './Mark'
import {ResourceMark} from './ResourceMark'
import {LinearGradient} from 'expo-linear-gradient'
import {BANNERS} from '../packages/game-core/world'
import {resourceGuide,type Resource} from '../packages/game-core/resourceGuide'

function focus(id:string){
 if(Platform.OS==='web')requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-testid="'+id+'"]')?.focus())
}

export function Resources({banner,scout,gold,settings}:{banner:number,scout:number,gold:number,settings:()=>void}){
 const {w,h,large,locale='en'}=useScreen()
 const [open,show]=useState<Resource>()
 const names=resourceGuide[locale]
 const slim=w<355,shallow=h<318
 const barHeight=shallow?44:h<700?46:52
 const counters={banner:banner+'/'+BANNERS,scout:String(scout),gold:String(gold)}
 const close=()=>{focus('resource-'+open);show(undefined)}
 const dismiss={en:'Close',sr:'Затвори',bs:'Zatvori',hr:'Zatvori'}[locale]
 return <>
  <View style={{...row,alignSelf:'center',width:Math.min(w-(slim?14:28),520),marginTop:shallow?0:h<740?4:12}}>
    <LinearGradient pointerEvents="none" colors={['#284463','#1B324F','#112741']}
     style={{...fill,borderRadius:16,borderTopWidth:1.5,borderTopColor:'#DDF6FF52',borderBottomWidth:1,borderBottomColor:'#091C33',
      boxShadow:'0 2px 4px rgba(4,10,26,0.27)'}}/>
    <View style={{...row,flex:1}}>
    {(['banner','scout','gold'] as const).map((k,i)=>{
     const text=counters[k],label=names[k].name
     const digits=text.length,small=slim||shallow
     const size=digits>=5?20:small?24:29
     const fontSize=digits>=7?13:digits===6?14:digits===5?16:large?19:18
     return <React.Fragment key={k}>
      {!!i&&<LinearGradient colors={['#BBDEF300','#BBDEF34D','#BBDEF300']} style={{width:1,height:26}}/>}
      <Tap inlaid feedback="inspect" label={label+', '+text} verbatim testID={'resource-'+k} hint={names[k].description}
       onPress={()=>show(k)} style={{flex:1,height:barHeight,...center,borderRadius:14}}>
        <View style={{...row,gap:digits>=6?2:4,height:small?23:28}}>
          <ResourceMark name={k} size={size}/>
          <T testID={'map-'+k} title verbatim size={18} lines={1} color={k==='gold'?'#FFD46C':'#FFF9ED'}
            style={{lineHeight:shallow?21:23,letterSpacing:0,fontSize}}>{text}</T>
        </View>
        <View style={{...row,gap:4}}>
          <T testID={'resource-name-'+k} verbatim lines={1} size={15} color="#D2E3F4"
           style={{fontSize:slim?(large?13.5:13):large?15:14,lineHeight:shallow?17:18}}>{label}</T>
          <View style={{width:5,height:5,borderBottomWidth:1.5,borderRightWidth:1.5,borderColor:'#AAC4DB',transform:[{rotate:'45deg'},{translateY:-1}]}}/>
        </View>
      </Tap>
     </React.Fragment>
    })}
    </View>
    <LinearGradient pointerEvents="none" colors={['#BBDEF300','#BBDEF376','#BBDEF300']}
     style={{position:'absolute',right:44,width:1,height:26}}/>
    <Tap inlaid feedback="inspect" label="Settings" style={{...center,width:44,height:44,borderRadius:15}}
      onPress={settings}><Mark name="gear" size={25} style={{alignSelf:'center'}}/></Tap>
  </View>
  {open&&<Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={close} onShow={()=>focus('resource-close')}>
   <View style={{...center,flex:1,padding:shallow?8:16,backgroundColor:'#030D21B8'}}>
    <Pressable accessible={false} focusable={false} style={fill} onPress={close}/>
    <View testID="resource-guide" accessibilityViewIsModal style={{width:'100%',maxWidth:410,maxHeight:'100%',padding:shallow?12:20,
      borderRadius:24,backgroundColor:'#122642',borderColor:'#415879',borderWidth:1}}>
     <View style={{...row,gap:12}}>
      <ResourceMark name={open} size={shallow?44:56}/>
      <View style={{flex:1}}>
       <T title verbatim color="#FFF9EB" size={21} style={{textAlign:'left'}}>{names[open].name}</T>
       <T title verbatim color="#FFD271" size={18} style={{textAlign:'left'}}>{counters[open]}</T>
      </View>
      <Tap testID="resource-close" label={dismiss} verbatim feedback="close" onPress={close}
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
