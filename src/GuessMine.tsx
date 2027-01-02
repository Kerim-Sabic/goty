import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {BackHandler,Platform,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {FriendOwner,FriendTurn,FriendGuess,FriendReveal} from '../packages/game-core/nobodyFriend'
import type {Locale} from '../packages/game-core/common'
import {Back} from './Chrome'
import {T,Tap,Pic,useScreen,fill,ink,center,row,white} from './ui'
import {oddity} from '../packages/game-core/oddity'
import {showCopy} from './showCopy'
import {handText} from './Arena'
import {prepareContacts} from './sound'
import {useTimeline} from './Motion'

const bs={
 entry:'Pogodi odgovor',hint:'Dvoje na istom uređaju. Bez dodatnih bodova.',
 bluff:'Odaberi varku',title:'Pogodi moj odgovor',original:'Moj odgovor',choose:'Odaberi još jedan odgovor za varku.',
 pass:'Predaj uređaj',hidden:'Odgovor je skriven.',ready:'Mogu pogađati',
 pick:'Koji je moj odgovor?',hit:'Pogodak!',miss:'Dobra varka!',
 guessed:'Tvoj izbor',both:'Tvoj izbor i moj odgovor',other:'Varka',estimate:'Procjena od 100 ruku',done:'Nazad na rezultat'
}
export const friendCopy={
 bs,hr:{...bs,done:'Natrag na rezultat'},
 sr:{entry:'Погоди одговор',hint:'Двоје на истом уређају. Без додатних поена.',
 bluff:'Изабери варку',title:'Погоди мој одговор',original:'Мој одговор',choose:'Изабери још један одговор за варку.',
 pass:'Предај уређај',hidden:'Одговор је сакривен.',ready:'Могу да погађам',
 pick:'Који је мој одговор?',hit:'Погодак!',miss:'Добра варка!',
 guessed:'Твој избор',both:'Твој избор и мој одговор',other:'Варка',estimate:'Процена од 100 руку',done:'Назад на резултат'},
 en:{entry:'Guess mine',hint:'Two people, one device. No extra points.',
 bluff:'Choose a bluff',title:'Guess my answer',original:'My answer',choose:'Choose a second answer to bluff a friend.',
 pass:'Pass it to a friend',hidden:'Your answer is hidden.',ready:'Ready to guess',
 pick:'Which one did I say?',hit:'You know me!',miss:'Fooled you!',
 guessed:'Your guess',both:'Your guess and my answer',other:'Bluff',estimate:'Estimates out of 100 hands',done:'Back to results'}
}
const mint='#87F5DB',gold='#FFDC86',pale='#D1E7FC'
type Layout={locale:Locale,wide:boolean,short:boolean}
type ViewStep={page:'owner'}|{page:'pass'|'guess',turn:FriendTurn}|{page:'review',review:FriendReveal}

function Choices({names,choose,guess,short}:{names:readonly string[],choose:(i:number)=>void,guess:boolean,short:boolean,wide:boolean}){
 return <View style={{gap:short?5:10}}>
   {names.map((name,i)=><Tap key={i} testID={(guess?'friend-pick-':'friend-decoy-')+i}
     label={(i+1)+'. '+name} verbatim quiet face={guess?'ivory':'blue'} onPress={()=>choose(i)}
     style={{minHeight:guess?(short?62:78):short?46:56}}>
     <View style={{...row,width:'100%',paddingHorizontal:10,paddingVertical:5,gap:9}}>
       <View style={{...center,width:27,height:27,borderRadius:14,backgroundColor:guess?'#245471':'#112C4B'}}>
         <T color={white} size={16} title verbatim>{i+1}</T>
       </View>
       <T verbatim title size={short?16:19} color={guess?ink:white} style={{flex:1,textAlign:'left'}}>{name}</T>
     </View>
   </Tap>)}
 </View>
}

// This component gets only the question and the two names in display order.
function Question({guess,choose,layout}:{guess:FriendGuess,choose:(i:number)=>void,layout:Layout}){
 return <Choices names={guess.names} guess choose={choose} {...layout}/>
}

function Answers({review,layout,tiered}:{tiered?:true,review:FriendReveal,layout:Layout}){
 const {locale,short}=layout,c=friendCopy[locale]
 const {calm}=useScreen(),t=useTimeline(260,!calm,false,30)
 return <View style={{gap:short?6:12}}>
   {review.names.map((name,i)=>{
     const mine=i===review.original,chosen=i===review.chosen
     const detail=chosen?(mine?c.both:c.guessed):(mine?c.original:c.other)
     const drop=100-review.hands[i],find=tiered?oddity(drop):null
     const count=find?find.name[locale]+' · '+drop+(locale==='sr'?' м':' m'):handText(review.hands[i],locale)
     return <View key={i} accessible accessibilityLabel={[detail,name,count].join(', ')}
       testID={'friend-answer-'+i} style={{paddingHorizontal:12,paddingVertical:short?5:12,borderRadius:15,
       backgroundColor:mine?'#13504F':'#193554',gap:3,borderWidth:1,borderColor:mine?mint:'#4C6D8D'}}>
       <T verbatim size={15} color={mine?mint:pale}>{detail}</T>
       <T verbatim title size={short?17:21} color={white}>{name}</T>
       <T verbatim size={15} color={find?.color??gold}>{count}</T>
       <View style={{height:4,borderRadius:3,backgroundColor:'#0F263C'}}>
         <View style={{height:4,borderRadius:3,width:((calm?1:t)*(find?drop:review.hands[i]))+'%' as `${number}%`,backgroundColor:find?.color??gold}}/>
       </View>
     </View>
   })}
 </View>
}

export function GuessMine({owner,close}:{owner:FriendOwner,close:()=>void}){
 const {locale}=owner,c=friendCopy[locale]
 const {w,h,large,tap}=useScreen()
 const wide=w>=550&&h<530,short=h<675||large&&h<720
 const layout={locale,wide,short}
 const [step,go]=useState<ViewStep>({page:'owner'})
 const {page}=step
 // Prepare both paper sounds together before the phone changes hands.
 useEffect(()=>{prepareContacts('GuessMine')},[])
 // The last touch and any repeating Enter belong to the outgoing player.
 const until=useRef(0)
 useLayoutEffect(()=>{
   until.current=performance.now()+230
   if(Platform.OS==='web'){
     const title=document.querySelector<HTMLElement>('[data-testid="friend-heading"]')
     title?.focus({preventScroll:true})
   }
 },[page])
 function move(next:ViewStep,sound:string){
   if(performance.now()<until.current)return
   until.current=Infinity
   tap(sound)
   go(next)
 }
 function choose(i:number){
   if(step.page==='owner'){
     const turn=owner.choose(i)
     if(turn)move({page:'pass',turn},'key-clasp')
   }else if(step.page==='guess'){
     const review=step.turn.reveal(i)
     if(review)move({page:'review',review},review.chosen===review.original?'key-catch':'key-slip')
   }
 }
 useEffect(()=>{
   if(Platform.OS==='android'){
     const back=BackHandler.addEventListener('hardwareBackPress',()=>{close();return true})
     return ()=>back.remove()
   }
   if(Platform.OS!=='web')return
   function keys(e:KeyboardEvent){
     if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||e.isComposing)return
     if(e.repeat&&['Enter',' '].includes(e.key)){
       e.stopPropagation();e.preventDefault();return
     }
     if(e.key==='Escape'){e.preventDefault();if(!e.repeat){tap('key-dismiss');close()};return}
     if(/^[1-4]$/.test(e.key)&&(page==='owner'||page==='guess')){
       e.preventDefault()
       if(!e.repeat)choose(Number(e.key)-1)
     }
   }
   window.addEventListener('keydown',keys,true)
   return ()=>window.removeEventListener('keydown',keys,true)
 })
 const title=step.page==='review'?(step.review.chosen===step.review.original?c.hit:c.miss):
   page==='pass'?c.pass:page==='guess'?c.pick:wide?c.bluff:c.title
 const header=<View style={{...row,gap:4,minHeight:46}}>
    <Back testID="friend-back" onPress={close}/>
    <View testID="friend-heading" tabIndex={-1} accessibilityRole="header" accessibilityLiveRegion="polite" style={{flex:1,paddingRight:wide?4:32}}>
      <T verbatim title size={wide||w<355?18:22} color={gold}>{title}</T>
    </View>
 </View>
 const question=step.page==='owner'?owner.question:step.page==='review'?step.review.question:step.turn.guess.question
 const scene=wide?w:Math.min(w*1.42,Math.max(w*1.25,h/1.5))
 const sign=!wide&&<View style={{...center,alignSelf:'center',width:.611*scene,height:scene*.25}}>
   <T testID={page==='pass'?'friend-hidden':'friend-question'} verbatim title color={white}
      size={short?17:22}>{page==='pass'?c.hidden:question}</T>
 </View>
 const instruction=page==='owner'?(wide?undefined:c.choose):page==='pass'&&wide?c.hidden:page==='review'?(owner.tiered?showCopy[locale].estimate:c.estimate):undefined
 const action=step.page==='pass'||step.page==='review'?<Tap raised quiet testID={step.page==='pass'?'friend-ready':'friend-done'}
     label={step.page==='pass'?c.ready:c.done} verbatim style={{minHeight:short?48:62}}
     onPress={()=>{
       if(step.page==='pass')move({page:'guess',turn:step.turn},'key-primary')
       else if(performance.now()>=until.current){tap('key-dismiss');close()}
     }}>
      <T verbatim title color={ink} size={short?17:20}>{step.page==='pass'?c.ready:c.done}</T>
   </Tap>:undefined

 const small=wide&&h<296
 const intro=<View style={{...center,gap:short?7:14}}>
   {page==='pass'?<Pic name="games/secret" size={wide||short?108:144}/>:wide||page==='owner'?<>
    <View style={{width:'100%',backgroundColor:'#FFF2D4',borderRadius:15,paddingVertical:small?6:short?10:16,paddingHorizontal:10,borderBottomWidth:3,borderBottomColor:'#D7AE72'}}>
     {wide&&<T testID="friend-question" verbatim title color={ink} size={small?16:short?17:21}>{question}</T>}
     {page==='owner'&&<View style={wide?{borderTopColor:'#89693050',borderTopWidth:1,marginTop:6,paddingTop:5}:{gap:3}}>
       <T verbatim size={15} color="#654321">{c.original}</T>
       <T testID="friend-original" verbatim title color="#0E575A" size={small?16:short?17:20}>{owner.original}</T>
     </View>}
    </View>
   </>:null}
   {!!instruction&&<T verbatim color={white} size={short?16:18}>{instruction}</T>}
 </View>
 const play=step.page==='owner'?<Choices names={owner.alternatives} guess={false} choose={choose} {...layout}/>:
    step.page==='guess'?<Question guess={step.turn.guess} choose={choose} layout={layout}/>:
    step.page==='review'?<Answers tiered={owner.tiered} review={step.review} layout={layout}/>:undefined
 return <View testID={'friend-'+page} style={{flex:1,backgroundColor:'#0B1F39'}}>
   <View pointerEvents="none" style={{...fill,overflow:'hidden',alignItems:'center'}}>
     <Pic name="dive/reef" size={scene} style={{height:scene*1.5,top:wide?-w*.46:46-.116*scene}}/>
     <LinearGradient colors={['#06162BF0','#07182D70','#06162BC4','#07162CF5']} locations={[0,.19,.55,1]} style={fill}/>
   </View>
   {wide?<View style={{flex:1,flexDirection:'row',gap:12,paddingHorizontal:10}}>
     <View style={{width:'43%',paddingBottom:6}}>
       {header}
       <ScrollView key={page} contentContainerStyle={{flexGrow:1,justifyContent:'center',paddingBottom:5}}>{page==='pass'?<T verbatim color={pale}>{c.hint}</T>:intro}</ScrollView>
       {page==='review'&&action}
     </View>
     <ScrollView key={page} style={{flex:1}} contentContainerStyle={{flexGrow:1,justifyContent:'center',gap:8,paddingVertical:6}}>
       {page==='pass'?<>{intro}{action}</>:play}
     </ScrollView>
   </View>:<View style={{flex:1,paddingHorizontal:14}}>
     {header}
     {sign}
     <ScrollView key={page} contentContainerStyle={{flexGrow:1,justifyContent:'center',gap:short?10:26,paddingVertical:7}}>
       {page!=='guess'&&intro}
       {play}
       {page==='owner'&&<T verbatim color={pale} size={15}>{c.hint}</T>}
     </ScrollView>
     {!!action&&<View style={{paddingTop:6,paddingBottom:12}}>{action}</View>}
   </View>}
 </View>
}
