import React,{useEffect,useMemo,useRef,useState} from 'react'
import {View,ScrollView,FlatList,TextInput,Platform,KeyboardAvoidingView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {grove} from '../packages/game-core/grove'
import {groveWords} from './groveCopy'
import {GroveBadge} from './GroveBadge'
import {GroveRoom} from './GroveRoom'
import {ids,type GameId,type Locale} from '../packages/game-core/common'
import {gameRank,heroLevel,roles,outfits,nextPrize,collect,type Role,type Save,type Card} from '../packages/game-core/progress'
import {ArrowFace,IconFace,T,Tap,CTA,Pic,row,center,spread,white,ink,gold,fill,useScreen} from './ui'
import {Back,navy,Tabs} from './Chrome'
import {Frame,useTimeline} from './Motion'
import {SkyWorld} from './Realms'
import {translate} from './words'
import {outfitAsset,wearableMonths,monthlyNames} from '../packages/game-core/monthly'
import {Pin} from './Pin'
import {fx} from './sound'
import {FounderFrame} from './FirstFlight'
import {track} from './analytics'
import {titles} from './Arcade'
import {art as artwork} from './art'
import {worn} from '../packages/game-core/achievements'
import {foldNobody} from '../packages/game-core/nobody'
import prompts from '../content/nobody/prompts.json'

export type Hub={save:Save,set:(p:Partial<Save>)=>void,go:(v:string)=>void}
export const cap=(s:string)=>s.slice(0,1).toUpperCase()+s.slice(1)
import {heroSelection,type HeroChoice} from '../packages/game-core/petalLooks'
import {CostumePose} from './CostumePose'
import {wornKeeper} from '../packages/game-core/expedition'
export const heroPic=outfitAsset
export function Character({role,skin,width,cheer=false,portrait=false,custom}:{custom?:string,role:Role,skin:number,width:number,cheer?:boolean,portrait?:boolean}){
 if(portrait&&skin===17)return <View pointerEvents="none" style={{...center,width,height:width}}>
  <Character role={role} width={width*.76} skin={skin} cheer={cheer}/>
  <View style={fill}><FounderFrame size={width}/></View>
 </View>
 const pose=<Pose custom={custom} role={role} skin={skin} width={width} cheer={cheer}/>
 return custom?<CostumePose art={custom} size={width}>{pose}</CostumePose>:pose
}
function Pose({role,skin,width,cheer,custom}:{custom?:string,role:Role,skin:number,width:number,cheer:boolean}){
 const {reduced,calm}=useScreen()
 const t=useTimeline(skin===4?1600:1670,!calm&&(cheer||skin===4),skin===4,skin===4?10:24)
 const name=custom??heroPic(role,skin)
 if(!reduced&&!calm&&skin===4)return <Frame name={name+'-loop'} size={width} rows={4} index={Math.min(15,Math.floor(t*16))}/>
 if(!reduced&&!calm&&cheer&&t<1&&artwork[name+'-cheer'])return <Frame name={name+'-cheer'} size={width} index={Math.min(11,Math.floor(t*12))}/>
 return <Pic name={name} size={width}/>
}
export function Titlebar({label,back,tail,backDisabled}:{label:string,back:()=>void,tail?:React.ReactNode,backDisabled?:boolean}){
 const {h}=useScreen()
 return <View style={{...spread,paddingHorizontal:10,paddingTop:h<730?3:12,paddingBottom:7}}>
   <Back onPress={back} disabled={backDisabled}/><T title color={white} size={26} style={{flexShrink:1,textShadowColor:ink,textShadowRadius:6}}>{label}</T>
   {tail??<View style={{width:44}}/>}
 </View>
}
export function Option({label,action,note,icon,tid,disabled,tone='slate'}:{label:string,action:()=>void,note?:string,icon?:string,tid?:string,disabled?:boolean,tone?:'blue'|'slate'|'danger'}){
 return <Tap face={tone} label={label} hint={note} testID={tid} onPress={action} disabled={disabled} style={{minHeight:54,marginVertical:2}}>
   <View style={{...spread,width:'100%',paddingHorizontal:15,paddingVertical:note?11:7,gap:10}}>
    {icon&&<Pic name={icon} size={40}/>}
    <View style={{flex:1,minWidth:0,gap:1}}>
      <T size={17} color={white} style={{textAlign:'left'}}>{label}</T>
      {note&&<T size={15} color={tone==='danger'?white:'#BED0E7'} style={{textAlign:'left'}}>{note}</T>}
    </View>
    <Pic name="icons/back" size={21} style={{transform:[{rotate:'180deg'}]}}/>
   </View>
 </Tap>
}
function CollectionLink({label,icon,note,hint,tid,action,ready=false,petals}:{petals?:number,label:string,icon:string,note:string,hint?:string,tid:string,action:()=>void,ready?:boolean}){
 const {h}=useScreen(),small=h<690
 return <Tap face={ready?'gold':'slate'} label={label} hint={hint} testID={tid} onPress={action} style={{flex:1,justifyContent:'flex-start'}}>
   <View style={{...center,width:'100%',paddingHorizontal:8,paddingVertical:small?7:10,gap:1}}>
     {petals!=null?<GroveBadge petals={petals} size={small?35:40}/>:<Pic name={icon} size={small?35:40}/>}
     <T color={ready?ink:white} size={small?16:17}>{label}</T>
     <T color={ready?ink:'#E2F2FF'} size={15}>{note}</T>
   </View>
 </Tap>
}
export function Hero({save,set,go,picking=false,distinction}:Hub&{picking?:boolean,distinction?:React.ReactNode}){
 const {w,h,large,calm,reduced}=useScreen()
 const [role,choose]=useState(save.role),[preview,wear]=useState<HeroChoice>(),[pose,cheer]=useState(0)
 const compact=h<690&&!picking,wide=compact&&w>=550&&h<530
 const size=wide?Math.min(w*.27,h-152):Math.min(w*.69,h*(picking?.35:compact?.20:.274))
 const coin=wide?Math.min(w*.114,h*.205,81):w*.18
 const monthly=wearableMonths(save,role)
 const looks=[0,1,2,3,4,...monthly,...(save.owned.includes('starter')?[17]:[])]
 const keeper=wornKeeper(save)
 const {skin,wearing,equipped,choice}=heroSelection(save,keeper,role,looks,preview)
 const [held,hold]=useState(false)
 const still=wearing&&(calm||reduced)
 function step(by:1|-1){
  hold(false)
  wear(prev=>heroSelection(save,keeper,role,looks,prev).step(by))
 }
 const prize=nextPrize(save),ready=!!prize,pin=worn(save)
 const count=3-save.rounds%3
 const remaining=translate(save.locale,count+(count===1?' round':' rounds'))
 const until=save.locale==='en'?remaining+' left':(save.locale==='sr'?'Још ':'Još ')+remaining
 const unlock=skin===17?save.owned.includes('starter'):skin>=5?monthly.includes(skin):save.heroSkins.includes(role+'-'+skin)
 const owned=skin===4?save.owned.includes('divine-'+role):unlock
 function act(){
   if(wearing){if(picking)go('War');return}
   if(!owned){if(skin===4)go('Shop/divine-'+role);return}
   set({role,skin,chosen:true});wear(undefined);fx('level-up');cheer(pose+1)
   if(skin===17||skin===4)track('cosmetic_equipped',{product:skin===17?'starter':'divine-'+role})
   if(picking)go('War')
 }
 const levels=heroLevel(save.xp)
 const level=<View style={{...center,gap:4}}>
  <T color="#DBE8F7" size={wide?15:16}>LEVEL {levels}   ·   {save.xp%250} / 250 XP</T>
  {!wide&&<View style={{overflow:'hidden',backgroundColor:'#33516F',width:150,height:4,borderRadius:3}}>
   <View style={{backgroundColor:'#78E8D1',width:(save.xp%250)*.6,height:4,borderRadius:3}}/>
  </View>}
 </View>
 const model=<Tap testID="hero-pose" label={still&&held?{en:'Rest',bs:'Miruj',hr:'Miruj',sr:'Мируј'}[save.locale]:'Celebrate'}
    selected={still?held:undefined} onPress={()=>{if(still)hold(v=>!v);else cheer(pose+1);fx('good-hit')}}>
   {still&&held&&artwork[wearing.cheer]?<Frame name={wearing.cheer} index={6} size={size}/>:
    <Character portrait custom={wearing?.art} key={role+'-'+choice+'-'+pose} role={role} skin={skin} cheer={pose>0} width={size}/>}<Pin save={save} size={size*.32}/>
   {distinction&&<View pointerEvents="none" style={{position:'absolute',top:0,right:-15}}>{distinction}</View>}
  </Tap>
 const gear=<Tap label="Settings" style={center} onPress={()=>go('Settings')}><IconFace><Pic name="icons/gear" size={30}/></IconFace></Tap>
 const portraits=<View style={{...row,gap:wide?6:9,marginVertical:wide?1:compact?3:6}}>
   {roles.map(r=><Tap key={r} label={cap(r)} selected={r===role} onPress={()=>{choose(r);hold(false);wear(undefined);cheer(pose+1)}}>
     <IconFace active={role===r} size={coin}>
       <Pic name={r===save.role&&keeper?keeper.art:heroPic(r,r===save.role?save.skin:0)} size={wide?coin*.81:w*.146}/>
     </IconFace>
     {r===save.role&&role!==r&&<Pic name="icons/medal" size={wide?coin*.31:w*.056} style={{position:'absolute',right:-1,bottom:0}}/>}
   </Tap>)}
 </View>
 const previous=<Tap label="Previous outfit" style={center} onPress={()=>step(-1)}><ArrowFace/></Tap>
 const next=<Tap label="Next outfit" style={center} onPress={()=>step(1)}><ArrowFace forward/></Tap>
 const detail=<View accessibilityLiveRegion="polite" style={{flex:wide?undefined:1,width:wide?'100%':undefined}}><T color={white} title size={wide?16:compact?20:24}>{wearing?wearing.name[save.locale]:skin===17?'First Flight':outfits[skin]??monthlyNames[skin-5]}</T>
   <T color={equipped?'#7BE6D3':gold} size={15}>{equipped?'Equipped':owned?'In wardrobe':skin===4?'Shop exclusive':'Earned in the free chest'}</T></View>
 const select=(picking||!equipped)&&<CTA size={wide?17:compact&&large?20:24} style={wide?{minHeight:46}:undefined} label={picking?'Choose '+cap(role):owned?'Equip':skin===4?'Preview in shop':'Outfit locked'} disabled={!owned&&skin!==4} onPress={act} testID="choose-hero"/>
 const wardrobeName=({en:'Island wardrobe',bs:'Otočka garderoba',hr:'Otočni ormar',sr:'Острвска гардероба'})[save.locale]
 const wardrobeArt=keeper?.art??(save.bridge?"petalreach/0":"cloudbreak-wear/0")
 // A portrait is just a preview. Only the equipped role influences a free
 // chest. Ask the same selector about the hypothetical switch, including
 // its fallback when the selected role already owns the current outfit.
 const possible=prize&&!picking&&role!==save.role?nextPrize({...save,role}):undefined
 const alternate=possible&&possible.role!==prize?.role&&possible.role===role?possible:undefined
 const bloom=grove(save),words=groveWords(save.locale)
 const chestName=bloom?words.title:'Outfit chest'
 const chestNote=prize?outfits[prize.skin]+' '+cap(prize.role):bloom?words.petals+' '+bloom.petals+'/5':until
 const target=alternate?translate(save.locale,outfits[alternate.skin]+' '+cap(alternate.role)):undefined
 const choiceHint=target&&(save.locale==='en'?'Want '+target+'? Equip Cloudbreak first.':
   save.locale==='sr'?'Желиш '+target+'? Изабери Cloudbreak па „Примени“.':
   'Želiš '+target+'? Odaberi Cloudbreak pa „Primijeni“.')
 const chestHint=[ready?translate(save.locale,'Ready to open'):null,translate(save.locale,chestNote),choiceHint].filter(Boolean).join('. ')
 const instruction=choiceHint&&<View accessibilityLiveRegion="polite" style={{paddingHorizontal:4,paddingVertical:wide?0:1}}>
   <T testID="chest-choice" verbatim size={15} color="#A6F5E4" style={{lineHeight:large?20:18}}>{choiceHint}</T>
 </View>
 const rowChest=compact||ready&&h<820
 const discoveries=save.atlas.length+(save.atlas.length===1?' discovery':' discoveries')
 const wideChest=wide&&<Tap face={ready?'gold':'blue'} label={chestName} hint={chestHint} testID="chest" onPress={()=>go('Treasure')}>
   <View style={{...row,width:'100%',gap:4,paddingHorizontal:9,paddingTop:1,paddingBottom:2}}>
    {bloom?<GroveBadge petals={bloom.petals} size={34}/>:<Pic name="treasure/closed" size={34}/>}
    <View style={{flex:1}}>
     <T title size={16} color={ready?ink:white} style={{lineHeight:21}}>{chestName}</T>
     <T color={ready?ink:'#E2F2FF'} size={15} style={{lineHeight:20}}>{chestNote}</T>
    </View>
   </View>
  </Tap>
 const links=<>
   {rowChest&&!wide?<Tap face={ready?'gold':'slate'} label={chestName} hint={chestHint}
    testID="chest" style={{minHeight:52,marginVertical:ready?1:3}} onPress={()=>go('Treasure')}>
    <View style={{...row,width:'100%',gap:8,paddingHorizontal:14,paddingVertical:6}}>
     {bloom?<GroveBadge petals={bloom.petals} size={37}/>:<Pic name="treasure/closed" size={37}/>}
     <View style={{flex:1}}>
      <T color={ready?ink:white} size={16} style={{textAlign:'left'}}>{chestName}</T>
      <T color={ready?ink:'#BED0E7'} size={15} style={{textAlign:'left'}}>{chestNote}</T>
     </View>
     <View style={{...center,width:21,height:21}}>
      <View style={{width:12,height:12,borderRadius:1.5,borderTopWidth:3,borderRightWidth:3,
       borderColor:ready?ink:'#E2F2FF',transform:[{rotate:'45deg'}]}}/>
     </View>
    </View>
   </Tap>:null}
   {wide?<Option icon="icons/map" label="The Atlas" tid="atlas" note={discoveries} action={()=>go('Atlas')}/>:<>
    {!rowChest&&<View style={{flexDirection:'row',gap:10,marginTop:14,marginBottom:7}}>
     <CollectionLink icon="treasure/closed" label={chestName} petals={bloom?.petals} tid="chest" ready={ready} note={chestNote} hint={chestHint} action={()=>go('Treasure')}/>
     <CollectionLink icon="icons/map" label="The Atlas" tid="atlas" note={discoveries} action={()=>go('Atlas')}/>
    </View>}
    {instruction}
    <Option icon={wardrobeArt} label={wardrobeName} note={keeper?.name[save.locale]} tid="hero-keepers" action={()=>go('PetalWardrobe')}/>
     {rowChest&&<Option icon="icons/map" label="The Atlas" tid="atlas" note={discoveries} action={()=>go('Atlas')}/>}
   </>}
   <Option icon="icons/medal" label="My ranks" note={save.rounds+(save.rounds===1?' round played':' rounds played')} action={()=>go('Ranks')}/>
   <Option icon="icons/crown" label="Season rewards" note={pin?.title} action={()=>go('Pass')}/>
   <Option icon="icons/banner" label="Events" tid="hero-events" action={()=>go('Events')}/>
   <Option icon="icons/medal" label="Witlands Plus" tid="plus" action={()=>go('Plus')}/>
   <Option icon="icons/hero" tone="blue" label="Shop" tid="hero-shop" note="Outfits, islands and gifts" action={()=>go('Shop')}/>
   <Option icon="icons/map" label="Share your island" tid="invite-island" note="Invite a friend to play here" action={()=>go('Postcard')}/>
 </>
 return <View style={{flex:1,backgroundColor:navy}}>
   <SkyWorld world={skin===4?4:save.world} flight={false}/>
   <LinearGradient colors={['#0A192144','#0D203B00',navy,navy]} locations={[0,.21,.59,1]} style={fill}/>
   {wide?<View style={{flex:1,flexDirection:'row'}}>
    <View style={{width:'45%',paddingHorizontal:4,paddingBottom:3}}>
     <View style={spread}><Back onPress={()=>go('Map')}/><T title color={white} size={18}>{cap(role)}</T>{gear}</View>
     <View style={{...spread,flex:1}}>{previous}{model}{next}</View>
     {detail}
    </View>
    <ScrollView style={{flex:1,backgroundColor:'#081B38B8'}} contentContainerStyle={{paddingTop:ready?1:4,paddingHorizontal:6,paddingBottom:12,gap:ready?1:3}}>
     {!ready&&level}
     {portraits}
     {select}
     {ready&&wideChest}
     {instruction}
     {ready&&level}
     <Tap face="blue" label={wardrobeName} testID="hero-keepers" onPress={()=>go('PetalWardrobe')}>
      <View style={{...row,width:'100%',gap:4,paddingHorizontal:9}}>
       <Pic name={wardrobeArt} size={36}/><T title size={16} color={white} style={{flex:1}}>{wardrobeName}</T>
      </View>
     </Tap>
     {!ready&&wideChest}
     {links}
    </ScrollView>
   </View>:<>
   <Titlebar label={picking?'Pick your hero':'Hero'} back={()=>go('Map')} tail={gear}/>
   <ScrollView contentContainerStyle={{paddingHorizontal:compact?11:17,paddingBottom:14,flexGrow:1}}>
    <View pointerEvents="none" style={{...fill,top:size+105,backgroundColor:navy}}>
     <LinearGradient colors={['#0D203B00',navy]} style={{position:'absolute',top:-105,left:0,right:0,height:106}}/>
    </View>
    <View style={{...center,gap:1}}>
     {level}
     {model}
     <T color={white} title size={compact?20:large?24:31} style={{textShadowColor:ink,textShadowOffset:{width:0,height:2},textShadowRadius:5}}>{cap(role)}</T>
     {portraits}
    </View>
    {!picking&&<View style={{...spread,marginVertical:compact&&ready?2:compact?4:7}}>
     {previous}
     {detail}
     {next}
    </View>}
    {select}
    {!picking&&links}
   </ScrollView>
   </>}
   {!picking&&<Tabs compact={wide} current="Hero" go={go}/>}
 </View>
}
export function Treasure({save,set,go,firstRole,play}:Hub&{firstRole?:Role,play:(game:GameId)=>void}){
 const {w,h,reduced,calm}=useScreen()
 const [claimed,begin]=useState<ReturnType<typeof nextPrize>>(()=>firstRole&&save.opened===1&&save.heroSkins.includes(firstRole+'-1')?{role:firstRole,skin:1}:undefined)
 const prize=claimed??nextPrize(save),playing=!!claimed
 const once=useRef(false)
 // Load one sheet at a time, only in an earned chest. A fitting return
 // already owns the prize. It must never replay the reveal or its sounds.
 const [loaded,advance]=useState(0)
 const [expired,expire]=useState(false)
 const motion=!!prize&&!firstRole&&!calm&&!reduced&&!expired
 const waiting=playing&&motion&&loaded<3
 useEffect(()=>{
   if(!waiting)return
   const timer=setTimeout(()=>expire(true),320)
   return ()=>clearTimeout(timer)
 },[waiting])
 const opening=playing&&motion&&loaded===3
 const t=useTimeline(1125,opening,false,60)
 const wide=w>=550&&h<530,small=wide&&h<300
 const width=wide?Math.min(w*.46,370,h-48):Math.min(w*.97,350,h*.456)
 // With motion off the reveal is immediate. Don't let a second tap on
 // Open equip the prize before the player can read the new action.
 const [guard,protect]=useState(false)
 useEffect(()=>{
   if(!guard)return
   const timer=setTimeout(()=>protect(false),380)
   return ()=>clearTimeout(timer)
 },[guard])
 const n=playing&&!motion?26:Math.min(26,Math.floor(t*27))
 const p=!motion?1:Math.min(1,Math.max(0,(t*27-12)/9))
 const ease=1-(1-p)**3
 // Keep the feet at the lip of the chest as the outfit comes forward.
 const item=(36+230*ease)*width/650
 useEffect(()=>{
   if(!playing||waiting||firstRole)return
   if(!opening){fx('level-up');return}
   const timers=[setTimeout(()=>fx('dial-turn'),250),setTimeout(()=>fx('dial-locks'),416),setTimeout(()=>fx('good-hit'),666)]
   return ()=>timers.forEach(clearTimeout)
 },[playing,waiting,opening,firstRole])
 const chest=<View style={{width,height:width}}>
      {(!playing||waiting||n===26)&&<Pic name={n===26?'treasure/open':'treasure/closed'} size={width}/>}
      {motion&&n<26&&[0,1,2].map(page=>page<=loaded&&
        <Frame key={page} name={'treasure/reveal-'+page} size={width} columns={3} rows={3} index={n%9}
          onLoad={()=>advance(prev=>Math.max(prev,page+1))}
          style={{position:'absolute',opacity:opening&&Math.floor(n/9)===page?1:0}}/>)}
      {prize&&n>=12&&<Pic name={heroPic(prize.role,prize.skin)} size={item} style={{position:'absolute',left:(318+22*ease)*width/650-item/2,top:(361-175*ease-19*Math.sin(Math.PI*p))*width/650-item/2}}/>}
    </View>
 const name=<>
  <T color={playing?'#86F1D7':'#FFDA80'} title size={15} style={{letterSpacing:.6}}>{playing?'YOURS TO KEEP':'FREE REWARD'}</T>
  <T color="#FFF9EB" title size={small?19:h<690?23:30}>{prize?outfits[prize.skin]+' '+cap(prize.role):save.opened<12?'Win a new outfit':'Collection complete'}</T>
 </>
 const note=<T color="#DCEBFF" size={small?15:h<690?16:18}>{playing?'Added to your wardrobe':prize?'This exact outfit is inside.':save.opened<12?'Play '+(3-save.rounds%3)+' more to unlock it.':'All twelve earned outfits are yours.'}</T>
 const actions=<>
  {playing&&n===26&&save.opened===1&&save.rounds>=3&&!save.owned.includes('starter')&&<Tap testID="chest-try" face="blue" label="Try First Flight" style={{minHeight:small?44:50,marginHorizontal:wide?0:h<690?12:20}}
   onPress={()=>go('Try/starter')}>
   <View style={{...row,width:'100%',paddingHorizontal:14,gap:7}}><Pic name="icons/hero" size={32}/><T title size={17} color={white} style={{flexShrink:1}}>Try First Flight</T></View>
  </Tap>}
  <CTA key={playing?'wear':'claim'} size={small?20:24} style={wide?{minHeight:small?50:62}:{margin:h<690?12:20}} label={playing?'Wear it':prize?'Open chest':'Play a round'} disabled={!!claimed&&(n<26||guard||!save.heroSkins.includes(claimed.role+'-'+claimed.skin))} onPress={()=>{
    if(!prize){go('Play');return}
    if(claimed){set({role:claimed.role,skin:claimed.skin,chosen:true});go('Hero');return}
    if(once.current)return
    const {opened,heroSkins}=collect(save)
    if(opened===1)track('first_chest_opened')
    once.current=true
    protect(true)
    // Only patch chest fields. A concurrent update may have changed other rewards.
    set({opened,heroSkins});begin(prize)
  }}/>
 </>
 // Let the last chest finish its reveal and keep Wear available. The flower
 // replaces the empty chest only on a subsequent visit.
 const bloom=grove(save)
 if(!prize&&bloom)return <GroveRoom progress={bloom} locale={save.locale} close={()=>go('Hero')}
   show={()=>{set({world:1});go('Islands')}} play={play}/>
 // Anchor the window of bright sky to the art, even when the name wraps.
 const shade='#091931BF'
 return <View style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={4} flight={false}/><LinearGradient colors={['#0D203B44','#0D203B18',navy]} style={fill}/>
  {wide?<View style={{flex:1,flexDirection:'row'}}>
   <View style={{width:'47%'}}>
    <View style={{...row,paddingHorizontal:5,backgroundColor:shade}}>
     <Back onPress={()=>go('Hero')}/><T title size={17} color={white} style={{flex:1}}>Outfit chest</T>
    </View>
    <View style={{flex:1,...center}}>
     <LinearGradient colors={[shade,'#09193100']} style={{position:'absolute',top:0,width:'100%',height:'35%'}}/>
     {chest}
    </View>
   </View>
   <View style={{flex:1,backgroundColor:'#081B38CD',padding:small?6:12,gap:small?4:8}}>
    <ScrollView bounces={false} contentContainerStyle={{flexGrow:1,justifyContent:'center',gap:small?4:8}}>
     {name}
     {note}
    </ScrollView>
    {actions}
   </View>
  </View>:<>
   <View style={{...row,paddingHorizontal:10,minHeight:h<690?52:64,backgroundColor:shade}}>
    <Back onPress={()=>go('Hero')}/><T title color="#DCEBFF" size={w<355?18:21} style={{flex:1}}>Outfit chest</T>
    <View style={{width:44}}/>
   </View>
   <ScrollView bounces={false} contentContainerStyle={{flexGrow:1}}>
    <View style={{...center,backgroundColor:shade,paddingHorizontal:8,paddingTop:Math.max(4,(h-width-(h<690?285:340))*.5),gap:4}}>
     {name}
    </View>
    <View style={center}>
     <LinearGradient colors={[shade,'#09193100','#09193100',shade]} locations={[0,.36,.68,1]} style={fill}/>
     {chest}
    </View>
    <View style={{...center,backgroundColor:shade,flexGrow:1,padding:8}}>{note}</View>
   </ScrollView>
   <View style={{backgroundColor:shade}}>{actions}</View>
  </>}
 </View>
}
const atlasText={
 en:{latest:'Newest',first:'Oldest',clear:'Clear search',order:'Reverse order',hands:'Estimated hands'},
 bs:{latest:'Najnovije',first:'Najstarije',clear:'Obriši pretragu',order:'Obrni redoslijed',hands:'Procjena broja ruku'},
 hr:{latest:'Najnovije',first:'Najstarije',clear:'Obriši pretragu',order:'Obrni redoslijed',hands:'Procjena broja ruku'},
 sr:{latest:'Најновије',first:'Најстарије',clear:'Обриши претрагу',order:'Обрни редослед',hands:'Процена броја руку'},
}
const questions=new Map(prompts.map(p=>[p.id.replaceAll('_',' '),p.question]))
const sources=new Map([['games/scales',titles.top],['games/parachute',titles.touchdown],
 ['games/dial',titles.lockpick],['games/rope',titles.lasso],['realm/0',titles.nobody]])

// Old cards store the wording from the round. Only localize known metadata,
// keeping the original (including the recorded hand count) searchable.
function discovery(card:Card,index:number,locale:Locale){
 const art=card.art??'',description=card.description??'',name=card.name
 const scale=art.startsWith('scale/')
 const source=translate(locale,scale?titles.scale:sources.get(art)??'')
 const tr=(text:string)=>translate(locale,text)
 let detail=description
 if(scale)detail=description.split(' · ').map(tr).join(' · ')
 if(art==='realm/0'){
  const hit=/^(.+) · (\d{1,3}) \/ 100 hands$/.exec(description)
  const question=hit&&questions.get(hit[1])
  if(question)detail=question[locale]+'\n'+atlasText[locale].hands+' '+hit[2]+' / 100'
 }
 if(art==='games/dial'&&description===titles.lockpick)detail=''
 const label=scale?tr(name):name
 const fields=[name,description,label,detail,source]
 const icon=Object.hasOwn(artwork,art)?art:'icons/seal'
 return {id:card.id,icon,index,label,detail,source,search:[...new Set(fields)].map(foldNobody)}
}

function Atlas({save}:{save:Save}){
 const {locale,atlas}=save,{w,large}=useScreen(),copy=atlasText[locale],small=w<360
 const [filter,search]=useState(''),[oldest,order]=useState(false),[focused,focus]=useState(false)
 const query=foldNobody(filter)
 const records=useMemo(()=>atlas.map((c,i)=>discovery(c,i,locale)),[atlas,locale])
 const found=useMemo(()=>{
  const matches=query?records.filter(r=>r.search.some(field=>field.includes(query))):records
  return oldest?matches:matches.slice().reverse()
 },[records,query,oldest])
 const prompt=translate(locale,'Find a discovery')
 const sort=oldest?copy.first:copy.latest
 const total=atlas.length+(small?' ':' permanent ')+(atlas.length===1?'discovery':'discoveries')
 return <View style={{flex:1}}>
  <View style={{paddingHorizontal:small?12:17}}>
   <View style={{...row,backgroundColor:'#FFF9EA',borderRadius:14,borderWidth:2,borderColor:focused?gold:'#E9D4AC'}}>
    <TextInput accessibilityLabel={prompt} placeholder={prompt} value={filter} onChangeText={search}
      onFocus={()=>focus(true)} onBlur={()=>focus(false)} returnKeyType="search" autoCorrect={false} autoCapitalize="none" placeholderTextColor="#456076"
      style={{flex:1,minWidth:0,minHeight:46,borderRadius:12,paddingHorizontal:13,paddingVertical:8,color:navy,fontSize:large?20:18,fontFamily:'Onest'}}/>
    {!!filter&&<Tap testID="atlas-clear" label={copy.clear} onPress={()=>search('')} style={center}><IconFace size={36}><T title color={white} size={21}>×</T></IconFace></Tap>}
   </View>
   <View style={{...spread,gap:8,minHeight:44,marginVertical:6}}>
    <View style={{flex:1}} accessibilityLiveRegion="polite">
     <T size={15} color={white} style={{textAlign:'left'}}>{query?found.length+' / '+atlas.length:total}</T>
    </View>
    {atlas.length>1&&<Tap face="blue" testID="atlas-order" label={sort+', '+copy.order} onPress={()=>order(v=>!v)} style={{...center,paddingHorizontal:13}}>
      <View style={{...row,gap:5}}>
       <T title size={16} color={white} verbatim>{sort}</T>
       <Pic name="icons/back" size={19} style={{transform:[{rotate:oldest?'90deg':'-90deg'}]}}/>
      </View>
    </Tap>}
   </View>
  </View>
  <FlatList key={query+'-'+oldest} testID="atlas-list" data={found} keyExtractor={item=>item.id}
    initialNumToRender={7} maxToRenderPerBatch={6} windowSize={5} keyboardShouldPersistTaps="handled"
    keyboardDismissMode="on-drag" style={{flex:1}} contentContainerStyle={{paddingHorizontal:small?12:17,paddingBottom:9}}
    ListEmptyComponent={<View style={{...center,gap:10,paddingVertical:22}}>
      <Pic name="icons/map" size={75}/>
      <T color={white}>{query?'No match':'Finish a round to record your first discovery.'}</T>
    </View>}
    renderItem={({item:{icon,index,label,detail,source}})=>{
     const latest=index===atlas.length-1
     return <View testID={'discovery-'+index} style={{...row,gap:11,padding:small?10:13,marginBottom:9,
       backgroundColor:latest?'#214B74':'#163557',borderWidth:1,borderColor:latest?'#DBAC52':'#315477',borderRadius:16}}>
      <Pic name={icon} size={small?55:71}/>
      <View style={{flex:1,gap:3}}>
       <T verbatim color={gold} size={15} style={{textAlign:'left'}}>#{index+1}{source?' · '+source:''}</T>
       <T verbatim title size={small?19:22} color={white} style={{textAlign:'left'}}>{label}</T>
       {!!detail&&<T verbatim color="#CCE8FF" size={16} style={{textAlign:'left'}}>{detail}</T>}
      </View>
     </View>
    }}/>
 </View>
}
export function Collections({save,go,ranks=false,returnTo='Hero'}:Hub&{ranks?:boolean,returnTo?:'Hero'|'Results'}){
 const {h}=useScreen()
 return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:navy}}>
  <Titlebar label={ranks?'My ranks':'The Atlas'} back={()=>go(returnTo)}/>
  {ranks?<ScrollView contentContainerStyle={{padding:19}}>
   {ids.map(id=>{
     const s=save.stats[id]
     return <View key={id} style={{...spread,paddingVertical:13,gap:12,borderBottomColor:'#41637D',borderBottomWidth:1}}>
       <Pic name={'realm/'+ids.indexOf(id)} size={57}/>
       <View style={{flex:1}}><T color={white} title style={{textAlign:'left'}}>{titles[id]}</T><T size={15} color={gold} style={{textAlign:'left'}}>{gameRank(s?.xp??0)} · {s?.count??0} played</T></View>
       <T size={23} color={white} title>{s?.best??'–'}</T>
     </View>
   })}
  </ScrollView>:<Atlas save={save}/>}
  <CTA label="Play" onPress={()=>go('Play')} style={{margin:h<690?10:16}}/>
 </KeyboardAvoidingView>
}
