import {wornKeeper} from '../packages/game-core/expedition'
import React,{useState} from 'react'
import {Platform,Pressable,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {hasPlus} from '../packages/game-core/achievements'
import {ids,type GameId,type Locale} from '../packages/game-core/common'
import {activeEmblem,archiveMonth,archiveRound,earnedChoice,historyStats,practicePick,unlocks,type EmblemChoice} from '../packages/game-core/plus'
import type {Save} from '../packages/game-core/progress'
import {Character,type Hub} from './Lodge'
import {gameRank,heroLevel} from '../packages/game-core/progress'
import {games,titles} from './Arcade'
import {translate} from './words'
import {claimedMonths,monthNames} from '../packages/game-core/monthly'
import {useUtcDay} from './Monthly'
import {WeeklyProfile,RoundDetail,ReplayComparison,PracticeLink,dateText,period,detailWords} from './Insight'
import type {Replay} from '../packages/game-core/plus'
import {T,Pic,Tap,CTA,ArrowFace,IconFace,ButtonSurface,row,center,spread,white,gold,fill,ink,useScreen} from './ui'

type Props=Hub&{lastReplay?:Replay,archive:(game:GameId,day:string)=>void}
const night='#081830',soft='#C6DAF4',blue='#173858',honey='#FFDB79'
const marks=['crown','banner','hero','crew','medal']
const inks=[
 ['#578AFF','#2341B2','#10174C'],['#28DAAF','#037B6A','#00333F'],
 ['#FF6965','#C01739','#570827'],['#CD90FF','#7521CC','#370B63'],['#607186','#172334','#030810']
] as const
const copy={
 en:{
  tabs:['Archive','Stats','Emblem'],
  rooms:'Private rooms',benefits:['Play past Dailies off the leaderboard.','Review rounds and reach weekly goals.','Mix colours and symbols earned in play.','Host up to 20 players. Free rooms fit 5.'],
  shop:'See Plus plans',older:'Previous month',newer:'Next month',play:'Play',practice:'Unranked · No rewards',original:'Original score',
  opens:'The first Daily rounds enter the archive on 1 January 2027 at 00:00 UTC.',
  none:'Finish a round in this game to see your scores.',count:'Rounds',mean:'Average',best:'Best',trend:'Recent scores',change:'Average · Last 3 vs previous 3',perfect:'Perfect rounds',history:'All modes',
  mark:'Symbol',ink:'Colour',rounds:'Rounds played',next:'Rounds to unlock',apply:'Use emblem',saved:'In use',selected:'Selected',
  shapes:['Crown','Flag','Helm','Shield','Medal'],colours:['Blue','Jade','Ruby','Violet','Onyx'],
 },
 bs:{
  tabs:['Arhiva','Učinak','Grb'],
  rooms:'Privatne sobe',benefits:['Igraj stare dnevne runde bez rangiranja.','Pregledaj runde i sedmične ciljeve.','Spoji osvojene boje i simbole.','5 mjesta besplatno, 20 uz Plus.'],
  shop:'Pogledaj Plus pakete',older:'Prethodni mjesec',newer:'Sljedeći mjesec',play:'Igraj',practice:'Bez rangiranja i nagrada',original:'Prvi rezultat',
  opens:'Prve dnevne runde ulaze u arhivu 1. januara 2027. u 00:00 UTC.',
  none:'Završi rundu u ovoj igri za prikaz bodova.',count:'Runde',mean:'Prosjek',best:'Rekord',trend:'Zadnji rezultati',change:'Zadnje 3 prema prethodne 3',perfect:'Savršene runde',history:'Svi načini igre',
  mark:'Simbol',ink:'Boja',rounds:'Odigrane runde',next:'Runde za otključavanje',apply:'Postavi grb',saved:'Grb je postavljen',selected:'Odabrano',
  shapes:['Kruna','Zastava','Kaciga','Štit','Medalja'],colours:['Plava','Zelena','Crvena','Ljubičasta','Crna'],
 },
 hr:{
  tabs:['Arhiva','Učinak','Grb'],
  rooms:'Privatne sobe',benefits:['Igraj prošle dnevne runde bez poretka.','Pregledaj runde i tjedne ciljeve.','Spoji osvojene boje i simbole.','5 mjesta besplatno, 20 uz Plus.'],
  shop:'Pogledaj Plus pakete',older:'Prethodni mjesec',newer:'Sljedeći mjesec',play:'Igraj',practice:'Bez poretka i nagrada',original:'Prvi rezultat',
  opens:'Prve dnevne runde ulaze u arhivu 1. siječnja 2027. u 00:00 UTC.',
  none:'Završi rundu u ovoj igri za prikaz bodova.',count:'Runde',mean:'Prosjek',best:'Rekord',trend:'Zadnji rezultati',change:'Zadnje 3 prema prethodne 3',perfect:'Savršene runde',history:'Svi načini igre',
  mark:'Simbol',ink:'Boja',rounds:'Odigrane runde',next:'Runde za otključavanje',apply:'Postavi grb',saved:'Grb je postavljen',selected:'Odabrano',
  shapes:['Kruna','Zastava','Kaciga','Štit','Medalja'],colours:['Plava','Zelena','Crvena','Ljubičasta','Crna'],
 },
 sr:{
  tabs:['Архива','Учинак','Грб'],
  rooms:'Приватне собе',benefits:['Играј старе дневне рунде без рангирања.','Прегледај рунде и недељне циљеве.','Споји освојене боје и симболе.','5 места бесплатно, 20 уз Plus.'],
  shop:'Погледај Plus пакете',older:'Претходни месец',newer:'Следећи месец',play:'Играј',practice:'Без рангирања и награда',original:'Први резултат',
  opens:'Прве дневне рунде улазе у архиву 1. јануара 2027. у 00:00 UTC.',
  none:'Заврши рунду у овој игри за приказ бодова.',count:'Рунде',mean:'Просек',best:'Рекорд',trend:'Последњи резултати',change:'Последње 3 према претходне 3',perfect:'Савршене рунде',history:'Сви режими игре',
  mark:'Симбол',ink:'Боја',rounds:'Одигране рунде',next:'Рунде за откључавање',apply:'Постави грб',saved:'Грб је постављен',selected:'Изабрано',
  shapes:['Круна','Застава','Кацига','Штит','Медаља'],colours:['Плава','Зелена','Црвена','Љубичаста','Црна'],
 }
}

function Coin({choice,size}:{choice:EmblemChoice,size:number}){
 const ring=(ratio:number)=>({...center,width:size*ratio,height:size*ratio,borderRadius:size*ratio/2})
 return <LinearGradient colors={['#FFEAA5','#F3A61C','#88420C']} style={ring(1)}>
  <LinearGradient colors={['#AE5915','#FFE484','#FFB42F']} style={ring(.94)}>
   <LinearGradient colors={inks[choice.ink]} style={{...ring(.85),borderWidth:size*.018,borderColor:'#672D13'}}>
    <Pic name={'icons/'+marks[choice.mark]} size={size*.72}/>
   </LinearGradient>
  </LinearGradient>
 </LinearGradient>
}
export function Emblem({save,size}:{save:Save,size:number}){
 const choice=activeEmblem(save)
 return choice?<Coin choice={choice} size={size}/>:<Pic name="icons/crew" size={size}/>
}

function Action({label,press,disabled=false}:{label:string,press:()=>void,disabled?:boolean}){
 const {w,large}=useScreen()
 return <CTA label={label} testID="plus-action" onPress={press} disabled={disabled} size={w<350&&large?18:21}/>
}
function Panorama({choice,size,profile}:{choice:EmblemChoice,size:number,profile?:Save}){
 const {w}=useScreen()
 // Center the sun behind the enamel at the original panorama aspect ratio.
 const height=size*1.61,skyWidth=w*1.7,skyHeight=skyWidth*2532/1170
 return <View style={{...center,height,overflow:'hidden'}}>
  <Pic name="realm/sky/meridian" size={skyWidth} style={{position:'absolute',height:skyHeight,left:-.014*w,top:height*.5-skyHeight*.182}}/>
  <LinearGradient colors={[night,'transparent','transparent',night]} locations={[0,.24,.71,1]} style={fill}/>
  {profile?<View style={row} testID="plus-portrait">
   <Character custom={wornKeeper(profile)?.art} role={profile.role} skin={profile.skin} width={size*1.39} cheer portrait/>
   <View style={{marginLeft:-size*.21,marginTop:size*.46}}><Coin size={size*.8} choice={choice}/></View>
  </View>:<Coin size={size} choice={choice}/>}
 </View>
}
function WardrobeLink({save,go,month}:{save:Save,go:Hub['go'],month:number}){
 const claims=claimedMonths(save),active=hasPlus(save),c=detailWords(save.locale)
 const display=active?month:claims.includes(save.skin-5)?save.skin-5:claims[0]??month
 const title=translate(save.locale,'Monthly outfit')
 const kept=c.kept+' · '+claims.length+'/12'
 const twoLines=claims.length>0&&active
 return <Tap face="blue" label={title+(claims.length?', '+kept:'')} testID="monthly-link" onPress={()=>go('Monthly')}>
  <View style={{...row,width:'100%',gap:9,minHeight:54,paddingHorizontal:14,paddingTop:twoLines?11:4,paddingBottom:twoLines?19:6}}>
   <Pic name={'monthly/'+display} size={43}/>
   <View style={{flex:1,gap:2}}>
    <T verbatim title size={18} color={white} style={{textAlign:'left'}}>{claims.length&&!active?kept:title}</T>
    {twoLines&&<T verbatim color="#88F7DE" size={15} style={{textAlign:'left'}}>{kept}</T>}
   </View>
   <Pic name="icons/back" size={22} style={{transform:[{rotate:'180deg'}]}}/>
  </View>
 </Tap>
}
function Benefits({save,go,month}:{save:Save,month:number,go:Hub['go']}){
 const {locale}=save,retained=claimedMonths(save).length>0
 const {h,w,large}=useScreen(),c=copy[locale],small=h<710
 const icon=small?34:w<350?42:52
 const heading=[...c.tabs,c.rooms]
 return <>
  <ScrollView testID="plus-benefits" contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',paddingBottom:4}}>
   <Panorama size={Math.min(w*.45,h*(small?large?.092:.122:large?.161:.19))} choice={{mark:0,ink:0}}/>
   <View style={{paddingHorizontal:small?12:18,gap:small?1:8}}>
    {retained&&<WardrobeLink save={save} go={go} month={month}/>}
    {c.benefits.map((text,i)=><View key={text} style={{...row,gap:small?9:12,paddingVertical:small?1:6}}>
     <Pic name={['icons/map','icons/medal','icons/crew','icons/banner'][i]} size={icon}/>
     <View style={{flex:1,gap:small?0:2}}>
      <T verbatim title color={honey} size={small?16:20} style={{textAlign:'left'}}>{heading[i]}</T>
      <T verbatim color={white} size={small?15:16} style={{textAlign:'left'}}>{text}</T>
     </View>
    </View>)}
    {!retained&&<WardrobeLink save={save} go={go} month={month}/>}
   </View>
  </ScrollView>
  <View style={{paddingHorizontal:small?12:18,paddingVertical:small?8:16}}>
   <Action label={c.shop} press={()=>go('Shop/plus-month')}/>
  </View>
 </>
}

function Arrow({next=false,label,press}:{next?:boolean,label:string,press?:()=>void}){
 return <Tap label={label} disabled={!press} onPress={press} style={{...center,width:44,height:44}}>
  <ArrowFace forward={next}/>
 </Tap>
}
// Preserve each native tab's selection and the game picker's expanded state.
function Choice({id,label,selected,expanded,onPress,children}:{
 id:string,label:string,selected?:boolean,expanded?:boolean,onPress:()=>void,children:React.ReactNode
}){
 const {calm,reduced,tap}=useScreen()
 const [focus,highlight]=useState(false)
 const tab=selected!==undefined
 const commit=()=>{if(!selected)tap(tab?'key-mode':'key-card');onPress()}
 return <Pressable accessibilityRole={tab?'tab':'button'} accessibilityState={tab?{selected}:{expanded}}
  testID={id} accessibilityLabel={label} android_disableSound onPress={commit}
  onKeyDown={event=>{
   if(Platform.OS==='web'&&tab&&event.nativeEvent.key===' '&&!event.defaultPrevented){
    event.preventDefault()
    if(!event.nativeEvent.repeat)commit()
   }
  }}
  onFocus={()=>highlight(true)} onBlur={()=>highlight(false)} style={{flex:1,minHeight:48,minWidth:44}}>
  {({pressed})=><View style={{flexGrow:1,...center,borderRadius:13,opacity:pressed?.85:1,
   transform:pressed&&!calm&&!reduced?[{translateY:3},{scaleY:.94}]:undefined}}>
   <View style={{...center,width:'100%',flexGrow:1,paddingTop:tab?5:9,paddingBottom:tab?8:14,paddingHorizontal:tab?5:10}}>
    <ButtonSurface tone={selected?'gold':tab?'slate':'blue'}/>
    {children}
    {focus&&<View pointerEvents="none" style={{...fill,borderRadius:13,borderWidth:2,borderColor:'#A2EBFF'}}/>}
   </View>
  </View>}
 </Pressable>
}
function GamePicker({locale,game,pick}:{locale:Locale,game:GameId,pick:(id:GameId)=>void}){
 const available=ids.filter(id=>games[id])
 const step=(n:number)=>pick(available[(available.indexOf(game)+available.length+n)%available.length])
 const [expanded,toggle]=useState(false)
 return <View style={{gap:6}}>
 <View style={{...spread,gap:5}}>
  <Arrow label={translate(locale,'Previous game')} press={()=>step(-1)}/>
  <Choice id="plus-games" expanded={expanded} label={translate(locale,titles[game])} onPress={()=>toggle(!expanded)}>
   <View style={{...row,gap:6,width:'100%'}}>
    <Pic name={'realm/'+ids.indexOf(game)} size={37}/>
    <T verbatim title size={18} color={white} style={{flexShrink:1}}>{translate(locale,titles[game])}</T>
    <Pic name="icons/back" size={17} style={{transform:[{rotate:expanded?'90deg':'-90deg'}]}}/>
   </View>
  </Choice>
  <Arrow next label={translate(locale,'Next game')} press={()=>step(1)}/>
 </View>
 {expanded&&available.filter(id=>id!==game).map(id=><Tap key={id} face="slate" label={translate(locale,titles[id])} onPress={()=>{pick(id);toggle(false)}}>
  <View style={{...row,gap:8,width:'100%',minHeight:49,paddingHorizontal:15}}>
   <Pic name={'realm/'+ids.indexOf(id)} size={39}/>
   <T verbatim title color={white} style={{flexShrink:1}}>{translate(locale,titles[id])}</T>
  </View>
 </Tap>)}
 </View>
}
function Archive({save,game,archive,suggest}:{save:Save,game:GameId,archive:Props['archive'],suggest:boolean}){
 const {locale}=save,c=copy[locale]
 const [offset,move]=useState(0),page=archiveMonth(save,offset)
 if(!page)return <View style={{...center,padding:20,gap:20}}>
  <Pic name="icons/map" size={104}/><T verbatim color={soft}>{c.opens}</T>
 </View>
 const [year,month]=page.days[0].split('-')
 const pick=suggest&&offset===0?practicePick(save,game):undefined
 return <View style={{gap:8}}>
  {pick&&<PracticeLink save={save} entry={pick} launch={archive}/>}
  <View style={spread}>
   <Arrow label={c.older} press={page.older?()=>move(offset+1):undefined}/>
   <T verbatim title color={white} size={20} style={{flexShrink:1}}>{monthNames[locale][Number(month)-1]} {year}</T>
   <Arrow next label={c.newer} press={page.newer?()=>move(offset-1):undefined}/>
  </View>
  <T verbatim size={15} color={honey} style={{marginBottom:4}}>{c.practice}</T>
  {page.days.map(day=>{
   const score=save.daily[day+'/'+game],date=dateText(day,locale)
   return <Tap face="slate" key={day} label={c.play+' '+date+(score>=0?', '+c.original+' '+score:'')} testID={'plus-day-'+day}
    onPress={()=>{if(games[game]&&archiveRound(save,game,day))archive(game,day)}}>
    <View style={{...spread,width:'100%',minHeight:57,paddingHorizontal:15,paddingTop:10,paddingBottom:14,gap:6}}>
     <View style={{flex:1}}>
      <T verbatim title color={white} size={18} style={{textAlign:'left'}}>{date}</T>
      {score>=0&&<T verbatim size={15} color={soft} style={{textAlign:'left'}}>{c.original} · {score}</T>}
     </View>
     <View style={{...row,gap:5}}><T verbatim title color={white}>{c.play}</T><Pic name="icons/play" size={26}/></View>
    </View>
   </Tap>
  })}
 </View>
}
function Stats({save,game,archive}:{save:Save,game:GameId,archive:Props['archive']}){
 const c=copy[save.locale],data=historyStats(save,game)
 const [index,select]=useState<number>()
 if(!data?.count)return <View style={{...center,padding:22,gap:18}}>
  <Pic name="icons/medal" size={100}/><T verbatim color={soft}>{c.none}</T>
 </View>
 const {delta,recent,analysis,periods}=data,active=Math.min(index??recent.length-1,recent.length-1)
 const item=recent[active]
 return <View style={{gap:12}}>
  <T verbatim size={15} color={soft}>{c.history}{data.span?' · '+period(data.span,save.locale):''}</T>
  <View style={spread}>
   {[c.count,c.mean,c.best].map((label,i)=><View key={label} style={{flex:1}}>
    <T verbatim title size={27} color={i===2?gold:white}>{[data.count,data.mean,data.best][i]}</T>
    <T verbatim size={15} color={soft}>{label}</T>
   </View>)}
  </View>
  <View style={{backgroundColor:'#102947',paddingVertical:15,borderRadius:18,gap:10}}>
   <T verbatim title size={19} color={white}>{c.trend}</T>
   <T verbatim size={15} color={soft}>{detailWords(save.locale).view}</T>
   <View style={{...row,paddingHorizontal:4}}>
    {recent.map((e,i)=><Tap key={i} label={dateText(e.day,save.locale)+', '+e.score} testID={'plus-score-'+i} selected={i===active} onPress={()=>select(i)} style={{flex:1,maxWidth:66}}>
     <View style={{...center,height:134,justifyContent:'flex-end',gap:5,paddingHorizontal:1}}>
      <LinearGradient colors={i===active?['#FFF28E',gold,'#E77B09']:['#63EBFF','#137BF6','#144983']}
       style={{height:Math.max(3,e.score*.85),width:'60%',borderTopLeftRadius:8,borderTopRightRadius:8}}/>
      <View style={{...center,height:39,paddingBottom:3,width:'100%'}}>
       <ButtonSurface tone={i===active?'gold':'slate'}/>
       <T verbatim title size={15} color={i===active?ink:white}>{e.score}</T>
      </View>
     </View>
    </Tap>)}
   </View>
   <RoundDetail save={save} item={item} analysis={analysis[active]} launch={archive}/>
  </View>
  {delta!==undefined&&periods&&<View style={{...spread,gap:6}}>
   <View style={{flex:1,gap:3}}>
    <T verbatim title size={16} style={{textAlign:'left'}} color={white}>{c.change}</T>
    <T verbatim size={15} style={{textAlign:'left'}} color={soft}>{period(periods[1],save.locale)} / {period(periods[0],save.locale)}</T>
   </View>
   <T verbatim title size={20} color={delta<0?'#FFB694':'#6FF0D6'}>{delta>0?'+':''}{delta}</T>
  </View>}
  <View style={spread}><T verbatim color={soft} size={16}>{c.perfect}</T><T verbatim title color={white}>{data.perfect}</T></View>
 </View>
}

function Workshop({save,set}:Pick<Hub,'save'|'set'>){
 const {h,w,large}=useScreen(),c=copy[save.locale],current=activeEmblem(save)
 const [draft,choose]=useState(current??{mark:0,ink:0})
 const saved=current?.mark===draft.mark&&current.ink===draft.ink
 const valid=activeEmblem(save,draft)
 const next=Math.min(...[...unlocks.mark,...unlocks.ink].filter(n=>n>save.rounds))
 return <View>
  <Panorama size={Math.min(172,w*.44,h*(h<620?.126:large?.15:.20))} choice={draft} profile={save}/>
  <View style={{paddingHorizontal:14,gap:h<690?7:14}}>
   <T verbatim title size={19} color={honey}>{translate(save.locale,gameRank(save.xp))} · {translate(save.locale,'Level '+heroLevel(save.xp))}</T>
   {Number.isFinite(next)?<View style={{gap:6}}>
    <T verbatim color={soft} size={15}>{c.next} · {save.rounds}/{next}</T>
    <View style={{height:5,borderRadius:3,backgroundColor:blue}}>
     <View style={{height:5,borderRadius:3,width:`${save.rounds/next*100}%`,backgroundColor:gold}}/>
    </View>
   </View>:<T verbatim color={soft} size={16}>{c.rounds} · {save.rounds}</T>}
   {(['mark','ink'] as const).map(part=>{
    const names=part==='mark'?c.shapes:c.colours
    return <View key={part} style={{gap:6}}>
     <View style={spread}>
      <T verbatim title color={white} size={18}>{c[part]}</T>
      <T verbatim color={honey} size={16}>{names[draft[part]]}</T>
     </View>
     <View style={spread}>
      {unlocks[part].map((cost,i)=>{
       const earned=earnedChoice(save,part,i),selected=draft[part]===i
       const label=names[i]+(selected?', '+c.selected:earned?'':', '+c.next+' '+cost)
       const size=Math.min(64,Math.floor((w-44)/5))
       if(!earned)return <View key={i} accessible accessibilityLabel={label} accessibilityState={{disabled:true}}
        style={{...center,width:size,height:size,backgroundColor:'#132A46',borderColor:'#345473',borderRadius:size/2,borderWidth:1}}>
        <View style={{...row,gap:3}}>
         {part==='mark'?<Pic name={'icons/'+marks[i]} size={21}/>:<LinearGradient colors={inks[i]} style={{width:16,height:16,borderRadius:8,borderColor:soft,borderWidth:1}}/>}
         <T verbatim title color={soft} size={15}>{cost}</T>
        </View>
       </View>
       return <Tap key={i} label={label} testID={'plus-'+part+'-'+i} selected={selected} onPress={()=>choose({...draft,[part]:i})}>
        <IconFace size={size} active={selected}>
         {part==='mark'?<Pic size={size*.64} name={'icons/'+marks[i]}/>:
          <LinearGradient colors={inks[i]} style={{width:size*.60,height:size*.60,borderRadius:size,borderColor:'#FFFFFFBC',borderWidth:1}}/>}
        </IconFace>
       </Tap>
      })}
     </View>
    </View>
   })}
   <Action label={saved?c.saved:c.apply} disabled={saved||!valid} press={()=>{if(valid)set({emblem:valid})}}/>
  </View>
 </View>
}

export function Plus({save,set,go,archive,lastReplay}:Props){
 const {locale}=save,c=copy[locale],paid=hasPlus(save),month=new Date(useUtcDay()).getUTCMonth()
 const [tab,open]=useState(0),[game,pick]=useState<GameId>(()=>lastReplay&&games[lastReplay.game]?lastReplay.game:save.history.find(e=>games[e.game])?.game??ids.find(id=>games[id])!)
 return <View testID="plus" style={{flex:1,backgroundColor:night}}>
  <View style={{...spread,paddingHorizontal:7,paddingVertical:6}}>
   <Arrow label={translate(locale,'Back')} press={()=>go('Hero')}/>
   <T verbatim title size={24} color={white} style={{flexShrink:1}}>Witlands Plus</T>
   {paid?<Tap label={c.tabs[2]} onPress={()=>open(2)} style={{...center,width:44,height:44}}>
    <IconFace active={tab===2}><Emblem save={save} size={30}/></IconFace>
   </Tap>:<View style={{width:44}}/>}
  </View>
  {!paid?<Benefits save={save} go={go} month={month}/>:<>
   <View style={{...row,alignItems:'stretch',gap:4,marginHorizontal:10}}>
    {c.tabs.map((title,i)=><Choice key={title} id={'plus-tab-'+i} selected={tab===i} label={title} onPress={()=>open(i)}>
     <T verbatim title size={16} color={tab===i?ink:white}>{title}</T>
    </Choice>)}
   </View>
   <ScrollView key={tab} testID="plus-scroll" contentContainerStyle={{paddingBottom:24,paddingTop:12}}>
    {tab===2?<Workshop save={save} set={set}/>:<View style={{paddingHorizontal:12,gap:14}}>
     {tab===0&&<>
      {lastReplay&&games[lastReplay.game]&&<ReplayComparison save={save} run={lastReplay} title={titles[lastReplay.game]} launch={archive}/>}
      <WardrobeLink save={save} go={go} month={month}/>
      <Tap face="slate" label="Play with friends" testID="plus-room" onPress={()=>go('Rooms')}>
       <View style={{...row,gap:10,width:'100%',paddingHorizontal:15,minHeight:53}}><Pic name="icons/crew" size={40}/><T title color={white} style={{flexShrink:1}}>Play with friends</T></View>
      </Tap>
     </>}
     {tab===1&&<WeeklyProfile save={save} label={c.tabs[2]} edit={()=>open(2)} emblem={<Emblem save={save} size={32}/>}/>}
     <GamePicker game={game} pick={pick} locale={locale}/>
     {tab===0?<Archive save={save} game={game} archive={archive} suggest={game!==lastReplay?.game}/>:<Stats key={game} save={save} game={game} archive={archive}/>}
    </View>}
   </ScrollView>
  </>}
 </View>
}
