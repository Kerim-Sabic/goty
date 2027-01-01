import React,{useEffect,useState} from 'react'
import {Keyboard,KeyboardAvoidingView,Modal,Platform,ScrollView,TextInput,View} from 'react-native'
import {sessionPanel as nobodyPanel} from '../packages/game-core/answerSession'
import {MAX_ANSWER,type NobodyPick,type NobodyResult,type NobodyRound} from '../packages/game-core/nobody'
import {checkEncore,shownAnswers} from '../packages/game-core/nobodyEncore'
import {handText} from './Arena'
import {center,gold,row,spread,T,Tap,useScreen,white} from './ui'

const bs={
 title:'Još jedan',close:'Nazad',rule:'Bez bodova · bez žurbe',used:'Preskoči ove odgovore',check:'Provjeri',
 shown:'Već prikazano. Pokušaj drugi odgovor.',unknown:'Nije na spisku. Pokušaj opet.',choose:'Misliš na…',
 found:'Novi odgovor!',estimate:'Procjena',answer:'Drugi odgovor'
}
export const encoreCopy={
 bs,hr:{...bs,close:'Natrag',unknown:'Nije na popisu. Pokušaj opet.'},
 sr:{title:'Још један',close:'Назад',rule:'Без бодова · без журбе',used:'Прескочи ове одговоре',check:'Провери',
 shown:'Већ приказано. Покушај други одговор.',unknown:'Није на списку. Покушај опет.',choose:'Мислиш на…',
 found:'Нови одговор!',estimate:'Процена',answer:'Други одговор'},
 en:{title:'One more',close:'Back',rule:'No points or timer',used:'Skip these answers',check:'Check',
 shown:'Already shown. Try a different answer.',unknown:'Off the list. Try another answer.',choose:'Did you mean…',
 found:'New answer!',estimate:'Estimate',answer:'Another answer'}
}

type Props={round:NobodyRound,first:NobodyResult,found?:NobodyPick,onFound:(p:NobodyPick)=>void,close:()=>void}

export function NobodyEncore({round,first,found,onFound,close}:Props){
 const {locale}=round,s=encoreCopy[locale]
 const [text,edit]=useState(''),[reply,set]=useState<ReturnType<typeof checkEncore>>()
 const {w,h,large}=useScreen()
 const [viewport,resize]=useState(Infinity)
 useEffect(()=>{
   if(Platform.OS!=='web'||!window.visualViewport)return
   const v=window.visualViewport,update=()=>resize(v.height)
   update()
   v.addEventListener('resize',update)
   return ()=>v.removeEventListener('resize',update)
 },[])
 const height=Math.min(viewport,h),split=w>=510&&height<440
 function submit(value:string){
   if(!value.trim()||found)return
   const r=checkEncore(round,first,value)
   set(r)
   if(r.kind==='found'){Keyboard.dismiss();onFound(r.pick)}
 }
 const comparison=first.pick??first.missed[0]
 const names=shownAnswers(first).map(p=>p.name)
 return <Modal transparent onRequestClose={close} animationType="none">
  <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:'#031426F5',alignItems:'center'}}>
   <View testID="encore" accessibilityViewIsModal style={{height:'100%',maxHeight:height,width:'100%',maxWidth:620,...center,padding:split?6:10}}>
    <View style={{width:'100%',maxHeight:'100%',backgroundColor:'#10345B',borderRadius:20,padding:split?8:12,gap:10}}>
     <View style={{...spread,gap:5}}>
      <Tap face="slate" testID="encore-back" verbatim label={s.close} onPress={close} style={{paddingHorizontal:12}}>
       <T verbatim title color={white} size={16}>{s.close}</T>
      </Tap>
      <View style={{flexShrink:1,alignItems:'flex-end',...(split?{...row,gap:10}:{})}}>
       <T verbatim title color={gold} size={20}>{s.title}</T>
       <T verbatim color="#D0E8FF" size={15}>{s.rule}</T>
      </View>
     </View>
     <View style={{flexDirection:split?'row':'column',flexShrink:1,gap:10}}>
      <ScrollView testID="encore-list" keyboardShouldPersistTaps="handled" style={split?{flex:1.2}:{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:6,paddingVertical:3}}>
       <T verbatim title size={split?16:19} color={white}>{nobodyPanel(round,0).question}</T>
       <T verbatim title testID="encore-count" size={15} color="#94D3FF">{s.used+' ('+names.length+')'}</T>
       <T verbatim testID="encore-used" size={15} color="#DBEFFF">{names.join('  ·  ')}</T>
      </ScrollView>
      <ScrollView keyboardShouldPersistTaps="handled" style={split?{flex:1.1}:{flexGrow:0,flexShrink:0,maxHeight:Math.max(74,height*.52)}} contentContainerStyle={{gap:6}}>
       {!found&&<View style={{...row,gap:6}}>
        <TextInput testID="encore-input" accessibilityLabel={s.answer} placeholder={s.answer} placeholderTextColor="#435E7C"
         value={text} onChangeText={value=>{edit(value);set(undefined)}} onSubmitEditing={()=>submit(text)}
         autoCorrect={false} submitBehavior="submit" maxLength={MAX_ANSWER} returnKeyType="done"
         style={{flex:1,minWidth:0,borderRadius:12,height:48,paddingHorizontal:8,fontSize:large?18:16,fontFamily:'Onest',color:'#132D49',backgroundColor:'#F1F8FF'}}/>
        <Tap face="blue" verbatim label={s.check} testID="encore-check" disabled={!text.trim()} onPress={()=>submit(text)} style={{paddingHorizontal:10,minHeight:48}}>
         <T verbatim title size={15} color={white}>{s.check}</T>
        </Tap>
       </View>}
       <View accessibilityLiveRegion="polite" aria-live="polite" style={{gap:5}}>
        {found?<View testID="encore-found" style={{gap:5}}>
         <T verbatim title color="#99FFCD" size={16}>{s.found+' · '+s.estimate}</T>
         {[found,comparison].map((p,i)=><View key={p.qid} style={{gap:3}}>
          <View style={{...spread,gap:6}}>
           <T verbatim title color={i?white:gold} size={16} style={{flexShrink:1,textAlign:'left'}}>{p.name}</T>
           <T verbatim color={white} size={15} style={{flexShrink:0}}>{handText(p.hands,locale)}</T>
          </View>
          <View style={{height:5,borderRadius:3,backgroundColor:'#05223D'}}>
           <View style={{height:5,borderRadius:3,backgroundColor:i?'#91BBEC':gold,width:(p.hands+'%') as `${number}%`}}/>
          </View>
         </View>)}
        </View>:reply&&reply.kind!=='found'?<>
         <T verbatim testID="encore-message" color="#FFE1AD" size={15}>{reply.kind==='confirm'?s.choose:s[reply.kind]}</T>
         {reply.kind==='confirm'&&reply.options.map(o=><Tap key={o.qid} face="blue" verbatim label={o.name} onPress={()=>submit(o.name)}>
           <T verbatim color={white}>{o.name}</T>
         </Tap>)}
        </>:null}
       </View>
      </ScrollView>
     </View>
    </View>
   </View>
  </KeyboardAvoidingView>
 </Modal>
}
