import React,{useEffect,useState} from 'react'
import {View,TextInput,KeyboardAvoidingView,ScrollView,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {T,Pic,Tap,CTA,fill,center,row,spread,useScreen,gold,ink,white} from './ui'
import {Back} from './Chrome'
const audience:number[][]=require('../assets/grandstand/seats.json')
export function Arena({question,hands,children,clock,round,points,exit,info,answer,active=true}:{
  question:string,hands?:number,children:React.ReactNode,clock:string,round:string,points:number,exit?:()=>void,info?:()=>void,answer?:string,active?:boolean
}){
 const {w,h,large,reduced,calm}=useScreen()
 const [shown,setShown]=useState(hands??0)
 useEffect(()=>{
   if(hands===undefined||reduced){setShown(hands??0);return}
   const t=Date.now()
   const id=setInterval(()=>{const p=Math.min(1,(Date.now()-t)/680);setShown(Math.round(hands*(1-(1-p)**2)));if(p>=1)clearInterval(id)},16)
   return ()=>clearInterval(id)
 },[hands,reduced])
 const header=h<730?58:79
 const scene=Math.min(w,Math.max(w*.84,(h-header-(large?183:153))/1.5))
 const reveal=hands!==undefined
 const prompt=reveal?(hands?shown+(shown===1?' hand':' hands'):'Nobody!'):question
 const words=prompt.split(' ')
 const split=words.slice(1).reduce((best,_,i)=>Math.abs(words.slice(0,i+1).join(' ').length-prompt.length/2)<Math.abs(words.slice(0,best).join(' ').length-prompt.length/2)?i+1:best,1)
 const balanced=!reveal&&prompt.length>15&&words.length>1?words.slice(0,split).join(' ')+'\n'+words.slice(split).join(' '):prompt
 const font=scene*(prompt.length>37?.051:prompt.length>28?.059:prompt.length>16?.067:.084)
 return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:'#071830'}}>
  <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{flexGrow:1}} testID="arena">
   <View style={{...spread,paddingTop:6,paddingHorizontal:10,minHeight:header,backgroundColor:'#071830'}}>
    <Back onPress={exit}/>
    <View style={{...center,flex:1}}>
      <T title size={w<358?19:24} color={white}>Nobody Said That</T>
      <T size={15} color={gold}>{round}</T>
    </View>
    <Tap label="How are hands counted?" onPress={info} style={{...center}}>
     <View style={{...row}}><Pic name="icons/medal" size={29}/><T title size={18} color={white}>{points}</T></View>
    </Tap>
   </View>
   <View style={{width:scene,height:scene*1.5,alignSelf:'center'}}>
    <Pic name="grandstand/arena" style={{height:scene*1.5}} size={scene}/>
    <LinearGradient colors={['#071830','#07183000']} style={{...fill,height:scene*.118}}/>
    <View style={{position:'absolute',top:scene*.148,left:scene*.182,width:scene*.636,height:scene*.186,...center}}>
     <T title size={font/(large?1.1:1)} color={reveal?gold:white} style={{lineHeight:font*(large?1.17:1.04),textShadowColor:ink,textShadowRadius:2,textShadowOffset:{width:0,height:2}}}>{balanced}</T>
    </View>
    <View style={{position:'absolute',alignSelf:'center',top:scene*.343,...row,minWidth:87,borderWidth:2,borderRadius:12,borderColor:'#FFCA58',backgroundColor:reveal?'#086449':'#A21028',paddingVertical:1,paddingHorizontal:13,boxShadow:'0 3px 1px #391121'}}>
     <T title color={white} size={scene<340?18:21}>{reveal?'+'+(100-hands):calm?'Calm':clock}</T>
    </View>
    {reveal&&audience.slice(0,shown).map(([x,y,u],i)=>{
      const unit=u*scene,dir=x>.90?-1:1
      return <Pic key={i} name="icons/hand" size={unit*.91} style={{position:'absolute',height:unit*1.24,left:x*scene+unit*(dir===1?-.31:-1.0),top:y*scene*1.5-unit*1.17,transform:[{rotate:(dir*13)+'deg'}]}}/>
    })}
    <LinearGradient colors={['#07183000','#071830']} style={{position:'absolute',width:scene,height:scene*.225,bottom:-1}}/>
    <View style={{position:'absolute',bottom:scene*.038,alignSelf:'center',...row,gap:5}}>
      {reveal?<T title color={gold} size={21}>{answer}</T>:<Tap onPress={info} label="About the estimate" style={{...center}}><View style={{...row,gap:6}}>
        <Pic name="icons/hand" size={23}/><T color={white} size={16}>Fewer hands, more points</T>
        <View style={{...center,width:20,height:20,borderWidth:1,borderColor:white,borderRadius:10}}><T title size={15} color={white}>i</T></View>
      </View></Tap>}
    </View>
   </View>
   <View style={{paddingHorizontal:18,paddingBottom:h<735?10:19,flexGrow:1,gap:10,justifyContent:'center'}}>{children}</View>
  </ScrollView>
 </KeyboardAvoidingView>
}
export function AnswerEntry({text,onText,onSubmit,label='Show hands',placeholder='Your answer',status}:{text:string,onText:(t:string)=>void,onSubmit:()=>void,label?:string,placeholder?:string,status?:string}){
 return <>
  <View style={{...row,borderWidth:2,borderRadius:14,backgroundColor:'#FEF7E7',borderColor:'#E2B362',paddingHorizontal:16}}>
   <TextInput value={text} testID="answer" accessibilityLabel={placeholder} placeholder={placeholder} onChangeText={onText} onSubmitEditing={onSubmit} maxLength={48} returnKeyType="done" autoCorrect={false} placeholderTextColor="#516172" style={{minWidth:0,flex:1,fontFamily:'Onest',fontSize:21,color:ink,paddingVertical:12}}/>
  </View>
  {status&&<T size={16} color="#FFAD9E">{status}</T>}
  <CTA label={label} onPress={onSubmit} disabled={!text.trim()} testID="answer-submit"/>
 </>
}
