import React,{useState,useRef,useEffect} from 'react'
import {Image,Modal,View,Platform,Text,TextInput,ScrollView} from 'react-native'
import type {Locale} from '../packages/game-core/common'
import {Back,navy} from './Chrome'
import {T,Tap,Pic,center,spread,row,white,gold,useScreen} from './ui'
import {art} from './art'
import {creditText} from './CreditCopy'
import data from '../licenses/in-app/notices.json'
import {androidLibraries,billing} from './billingCredits'

type Item={title:string,body:string}
const libraries:Item[]=data.packages.filter(item=>item.platforms.includes(Platform.OS)).map(item=>({
 title:item.title,body:(item.note?item.note+'\n\n':'')+data.bodies[item.body]
}))
if(androidLibraries.length){
 libraries.push(...androidLibraries)
 libraries.sort((a,b)=>a.title.toLowerCase().localeCompare(b.title.toLowerCase()))
}
const play:Item[]=billing?billing.packages.map(item=>({title:item.title,body:billing!.bodies[item.body]})):[]
const accent='#C3DFF1'
const wrap=Platform.OS==='web'?{overflowWrap:'anywhere'} as const:{}
function focus(id:string){
 if(Platform.OS==='web')requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-testid="'+id+'"]')?.focus())
}
function CreditRow({id,title,onPress}:{id:string,title:string,onPress:()=>void}){
 return <Tap label={title} testID={id} verbatim onPress={onPress} style={{
   backgroundColor:'#18395A',borderWidth:1,borderColor:'#315679',borderRadius:14,minHeight:50,justifyContent:'center'
 }}>
   <View style={{...spread,paddingHorizontal:14,paddingVertical:12,gap:12}}>
    <T verbatim size={16} color={white} style={{textAlign:'left',flex:1,...wrap}}>{title}</T>
    <Pic name="icons/back" size={18} style={{transform:[{rotate:'180deg'}]}}/>
   </View>
 </Tap>
}
function Emblem(){
 const [ready,loaded]=useState(false)
 return <View accessible={false} style={{...center,width:56,height:56}}>
  {!ready&&<View testID="credits-initial" style={{...center,backgroundColor:'#18395A',borderWidth:1.5,
      borderColor:gold,borderRadius:17,width:48,height:48}}>
    <T title verbatim color={gold} size={29}>W</T>
  </View>}
  <Image source={art['realm/0']} accessible={false} resizeMode="contain" onLoad={()=>loaded(true)}
    onError={()=>loaded(false)} style={{width:56,height:56,position:'absolute',opacity:ready?1:0}}/>
 </View>
}
function Heading({title}:{title:string}){
 return <T title verbatim size={20} color={gold} style={{textAlign:'left',marginTop:7}}>{title}</T>
}

export function Credits({locale,close}:{locale:Locale,close:()=>void}){
 const c=creditText(locale),{large,h}=useScreen()
 const [group,choose]=useState<'main'|'libraries'|'billing'>('main')
 const [item,read]=useState<Item|null>(null)
 const [term,search]=useState('')
 const list=useRef<React.ElementRef<typeof ScrollView>>(null),offset=useRef(0)
 const history=useRef<{position:number,id:string}[]>([])
 const restore=useRef<{position:number,id:string}|undefined>(undefined)
 const open=(id:string,action:()=>void)=>{
   history.current.push({position:offset.current,id})
   offset.current=0
   action()
 }
 const back=()=>{
   if(!item&&group==='main'){close();focus('credits');return}
   restore.current=history.current.pop()
   if(item)read(null)
   else{choose('main');search('')}
 }
 useEffect(()=>{
   const last=restore.current
   restore.current=undefined
   const frame=requestAnimationFrame(()=>{
     if(last)list.current?.scrollTo({y:last.position,animated:false})
     focus(last?.id??'credits-back')
   })
   return ()=>cancelAnimationFrame(frame)
 },[item,group])
 const title=item?c.detail:group==='main'?c.title:group==='billing'?c.billing:c.names
 const entries=group==='billing'?play:libraries
 const shown=entries.filter(v=>v.title.toLowerCase().includes(term.trim().toLowerCase()))
 const asset=(name:keyof typeof data.assets,id:string)=>
   <CreditRow title={name} id={id} onPress={()=>open(id,()=>read({title:name,body:data.assets[name]}))}/>
 const line=(body:string)=><T verbatim size={16} color={accent} style={{textAlign:'left'}}>{body}</T>
 return <Modal transparent visible animationType="none" onRequestClose={back} onShow={()=>focus('credits-back')}>
  <View style={{flex:1,...center,backgroundColor:'#040F24DC',paddingHorizontal:9,paddingVertical:16}}>
   <View accessibilityViewIsModal testID="credits-sheet" style={{width:'100%',maxWidth:550,height:'100%',maxHeight:Math.max(240,h-38),
     backgroundColor:navy,overflow:'hidden',borderRadius:20,borderWidth:1,borderColor:'#527495'}}>
    <View style={{...row,paddingHorizontal:8,paddingVertical:6,borderBottomWidth:1,borderColor:'#315679'}}>
      <Back testID="credits-back" onPress={back}/>
      <T title size={22} color={white} verbatim style={{flex:1}}>{title}</T>
      <View style={{width:44}}/>
    </View>
    {!item&&group!=='main'&&<TextInput testID="credits-filter" accessibilityLabel={c.search}
      placeholder={c.search} placeholderTextColor={accent} autoCorrect={false} autoCapitalize="none" value={term}
      onChangeText={q=>{search(q);list.current?.scrollTo({y:0,animated:false})}}
      style={{borderRadius:12,backgroundColor:'#071D35',borderWidth:1,borderColor:'#597B98',color:white,
        fontSize:large?19:16,paddingHorizontal:12,minHeight:46,marginHorizontal:12,marginTop:10}}/>}
    <ScrollView key={item?'license':group} testID="credits-scroll" ref={list}
      onScroll={e=>{offset.current=e.nativeEvent.contentOffset.y}} scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:8,paddingHorizontal:12,paddingTop:8,paddingBottom:20}}>
      {item?<View style={{gap:12}}>
       <T testID="credit-name" title verbatim size={19} color={gold} style={{textAlign:'left',...wrap}}>{item.title}</T>
       <Text selectable testID="credit-body" style={{fontFamily:'Onest',fontSize:large?18:15,lineHeight:large?26:22,color:white,...wrap}}>{item.body}</Text>
      </View>:group!=='main'?<>
       {!shown.length&&line(c.empty)}
       {shown.map(v=>{
         const id='library-'+entries.indexOf(v)
         return <CreditRow key={id} id={id} title={v.title} onPress={()=>open(id,()=>read(v))}/>
       })}
      </>:<>
        <View style={{...row,gap:12,paddingVertical:4}}>
         <Emblem/>
         <View style={{flex:1}}>
          <T title verbatim size={24} color={white} style={{textAlign:'left'}}>Witlands</T>
          {line('Blender · Expo · React\u00a0Native')}
         </View>
        </View>
        <CreditRow id="credits-libraries" title={c.names+' · '+libraries.length} onPress={()=>open('credits-libraries',()=>choose('libraries'))}/>
        {play.length>0&&<CreditRow id="credits-billing" title={c.billing+' · '+play.length} onPress={()=>open('credits-billing',()=>choose('billing'))}/>}
        <Heading title={c.type}/>
        {asset('Bricolage Grotesque','credits-bricolage')}
        {asset('Onest','credits-onest')}
        <Heading title={c.art}/>
        {line('Kay Lousberg · CC0')}
        {asset('KayKit Adventurers','credits-adventurers')}
        {asset('KayKit Medieval Hexagon','credits-hexagon')}
        <Heading title={c.maps}/>
        {line('Made with Natural Earth\nWikidata · Wikipedia')}
        <Heading title={c.sound}/>
        {line('Sound · ElevenLabs Sound Effects\nKenney · Impact Sounds (CC0)')}
      </>}
    </ScrollView>
   </View>
  </View>
 </Modal>
}
