import React,{useState} from 'react'
import {Pressable,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {hasPlus} from '../packages/game-core/achievements'
import {ids,type GameId,type Locale} from '../packages/game-core/common'
import {activeEmblem,archiveMonth,archiveRound,earnedChoice,historyStats,unlocks,type EmblemChoice} from '../packages/game-core/plus'
import type {Save} from '../packages/game-core/progress'
import type {Hub} from './Lodge'
import {games,titles} from './Arcade'
import {translate} from './words'
import {monthNames} from '../packages/game-core/monthly'
import {useUtcMonth} from './Monthly'
import {T,Pic,Tap,row,center,spread,white,gold,fill,ink,useScreen} from './ui'

type Props=Hub&{archive:(game:GameId,day:string)=>void}
const night='#081830',soft='#C6DAF4',blue='#173858',honey='#FFDB79'
const marks=['crown','banner','hero','crew','medal']
const inks=[
 ['#578AFF','#2341B2','#10174C'],['#28DAAF','#037B6A','#00333F'],
 ['#FF6965','#C01739','#570827'],['#CD90FF','#7521CC','#370B63'],['#607186','#172334','#030810']
] as const
const copy={
 en:{
  tabs:['Archive','Stats','Emblem'],
  rooms:'Private rooms',benefits:['Play past Dailies off the leaderboard.','Track your scores in each game.','Mix colours and symbols earned in play.','Host up to 20 players. Free rooms fit 5.'],
  shop:'See Plus plans',older:'Previous month',newer:'Next month',play:'Play',practice:'Unranked · No rewards',original:'Original score',
  opens:'The first Daily rounds enter the archive on 1 January 2027 at 00:00 UTC.',
  none:'Finish a round in this game to see your scores.',count:'Rounds',mean:'Average',best:'Best',trend:'Recent scores',change:'Average · Last 3 vs previous 3',perfect:'Perfect rounds',history:'Saved rounds only · All modes',
  mark:'Symbol',ink:'Colour',rounds:'Rounds played',next:'Rounds to unlock',apply:'Use emblem',saved:'In use',selected:'Selected',
  shapes:['Crown','Flag','Helm','Shield','Medal'],colours:['Blue','Jade','Ruby','Violet','Onyx'],
 },
 bs:{
  tabs:['Arhiva','Učinak','Grb'],
  rooms:'Privatne sobe',benefits:['Igraj stare dnevne runde bez rangiranja.','Prati bodove za svaku igru.','Spoji osvojene boje i simbole.','5 mjesta besplatno, 20 uz Plus.'],
  shop:'Pogledaj Plus pakete',older:'Prethodni mjesec',newer:'Sljedeći mjesec',play:'Igraj',practice:'Bez rangiranja i nagrada',original:'Prvi rezultat',
  opens:'Prve dnevne runde ulaze u arhivu 1. januara 2027. u 00:00 UTC.',
  none:'Završi rundu u ovoj igri za prikaz bodova.',count:'Runde',mean:'Prosjek',best:'Rekord',trend:'Zadnji rezultati',change:'Zadnje 3 prema prethodne 3',perfect:'Savršene runde',history:'Samo sačuvane runde · Svi načini igre',
  mark:'Simbol',ink:'Boja',rounds:'Odigrane runde',next:'Runde za otključavanje',apply:'Postavi grb',saved:'Grb je postavljen',selected:'Odabrano',
  shapes:['Kruna','Zastava','Kaciga','Štit','Medalja'],colours:['Plava','Zelena','Crvena','Ljubičasta','Crna'],
 },
 hr:{
  tabs:['Arhiva','Učinak','Grb'],
  rooms:'Privatne sobe',benefits:['Igraj prošle dnevne runde bez poretka.','Prati bodove za svaku igru.','Spoji osvojene boje i simbole.','5 mjesta besplatno, 20 uz Plus.'],
  shop:'Pogledaj Plus pakete',older:'Prethodni mjesec',newer:'Sljedeći mjesec',play:'Igraj',practice:'Bez poretka i nagrada',original:'Prvi rezultat',
  opens:'Prve dnevne runde ulaze u arhivu 1. siječnja 2027. u 00:00 UTC.',
  none:'Završi rundu u ovoj igri za prikaz bodova.',count:'Runde',mean:'Prosjek',best:'Rekord',trend:'Zadnji rezultati',change:'Zadnje 3 prema prethodne 3',perfect:'Savršene runde',history:'Samo spremljene runde · Svi načini igre',
  mark:'Simbol',ink:'Boja',rounds:'Odigrane runde',next:'Runde za otključavanje',apply:'Postavi grb',saved:'Grb je postavljen',selected:'Odabrano',
  shapes:['Kruna','Zastava','Kaciga','Štit','Medalja'],colours:['Plava','Zelena','Crvena','Ljubičasta','Crna'],
 },
 sr:{
  tabs:['Архива','Учинак','Грб'],
  rooms:'Приватне собе',benefits:['Играј старе дневне рунде без рангирања.','Прати бодове за сваку игру.','Споји освојене боје и симболе.','5 места бесплатно, 20 уз Plus.'],
  shop:'Погледај Plus пакете',older:'Претходни месец',newer:'Следећи месец',play:'Играј',practice:'Без рангирања и награда',original:'Први резултат',
  opens:'Прве дневне рунде улазе у архиву 1. јануара 2027. у 00:00 UTC.',
  none:'Заврши рунду у овој игри за приказ бодова.',count:'Рунде',mean:'Просек',best:'Рекорд',trend:'Последњи резултати',change:'Последње 3 према претходне 3',perfect:'Савршене рунде',history:'Само сачуване рунде · Сви режими игре',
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
 return <Tap label={label} testID="plus-action" onPress={press} disabled={disabled}>
  <View style={{backgroundColor:'#A85A0B',borderRadius:18,paddingBottom:5}}>
   <LinearGradient colors={['#FFF199','#FFC118','#FFB509']} style={{...center,minHeight:52,padding:9,borderRadius:18,borderWidth:2,borderColor:'#FFE89C'}}>
    <T verbatim title size={21}>{label}</T>
   </LinearGradient>
  </View>
 </Tap>
}
function Panorama({choice,size}:{choice:EmblemChoice,size:number}){
 const {w}=useScreen()
 // Center the sun behind the enamel at the original panorama aspect ratio.
 const height=size*1.61,skyWidth=w*1.7,skyHeight=skyWidth*2532/1170
 return <View style={{...center,height,overflow:'hidden'}}>
  <Pic name="realm/sky/meridian" size={skyWidth} style={{position:'absolute',height:skyHeight,left:-.014*w,top:height*.5-skyHeight*.182}}/>
  <LinearGradient colors={[night,'transparent','transparent',night]} locations={[0,.24,.71,1]} style={fill}/>
  <Coin size={size} choice={choice}/>
 </View>
}
function Benefits({locale,go,month}:{locale:Locale,month:number,go:Hub['go']}){
 const {h,w,large}=useScreen(),c=copy[locale],small=h<710
 const icon=small?38:w<350?42:52
 const heading=[...c.tabs,c.rooms]
 return <>
  <ScrollView testID="plus-benefits" contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly'}}>
   <Panorama size={Math.min(w*.45,h*(small?large?.092:.122:large?.161:.19))} choice={{mark:0,ink:0}}/>
   <View style={{paddingHorizontal:small?12:18,gap:small?3:8}}>
    {c.benefits.map((text,i)=><View key={text} style={{...row,gap:small?9:12,paddingVertical:small?2:6}}>
     <Pic name={['icons/map','icons/medal','icons/crew','icons/banner'][i]} size={icon}/>
     <View style={{flex:1,gap:small?0:2}}>
      <T verbatim title color={honey} size={small?17:20} style={{textAlign:'left'}}>{heading[i]}</T>
      <T verbatim color={white} size={small?15:16} style={{textAlign:'left'}}>{text}</T>
     </View>
    </View>)}
    <Tap label="Monthly outfit" testID="monthly-link" onPress={()=>go('Monthly')}>
     <View style={{...row,gap:small?9:12,minHeight:46}}>
      <Pic name={'monthly/'+month} size={icon}/>
      <T title size={small?17:20} color={honey} style={{flex:1,textAlign:'left'}}>Monthly outfit</T>
      <Pic name="icons/back" size={22} style={{transform:[{rotate:'180deg'}]}}/>
     </View>
    </Tap>
   </View>
  </ScrollView>
  <View style={{paddingHorizontal:small?12:18,paddingVertical:small?8:16}}>
   <Action label={c.shop} press={()=>go('Shop/plus-month')}/>
  </View>
 </>
}

function Arrow({next=false,label,press}:{next?:boolean,label:string,press?:()=>void}){
 return <Tap label={label} disabled={!press} onPress={press} style={{...center,width:44,height:44}}>
  <Pic name="icons/back" size={32} style={{alignSelf:'center',transform:[{scaleX:next?-1:1}]}}/>
 </Tap>
}
function GamePicker({locale,game,pick}:{locale:Locale,game:GameId,pick:(id:GameId)=>void}){
 const available=ids.filter(id=>games[id])
 const step=(n:number)=>pick(available[(available.indexOf(game)+available.length+n)%available.length])
 const [expanded,toggle]=useState(false)
 return <View style={{gap:6}}>
 <LinearGradient colors={['#245387','#14355C']} style={{...spread,borderRadius:20,paddingVertical:4}}>
  <Arrow label={translate(locale,'Previous game')} press={()=>step(-1)}/>
  <Pressable testID="plus-games" accessibilityRole="button" accessibilityState={{expanded}} accessibilityLabel={translate(locale,titles[game])}
   onPress={()=>toggle(!expanded)} style={{...row,flex:1,gap:7,minHeight:48}}>
   <Pic name={'realm/'+ids.indexOf(game)} size={46}/>
   <T verbatim title size={19} color={white} style={{flexShrink:1}}>{translate(locale,titles[game])}</T>
   <Pic name="icons/back" size={17} style={{transform:[{rotate:expanded?'90deg':'-90deg'}]}}/>
  </Pressable>
  <Arrow next label={translate(locale,'Next game')} press={()=>step(1)}/>
 </LinearGradient>
 {expanded&&available.filter(id=>id!==game).map(id=><Tap key={id} label={translate(locale,titles[id])} onPress={()=>{pick(id);toggle(false)}}>
  <View style={{...row,gap:8,minHeight:46,borderRadius:12,backgroundColor:blue}}>
   <Pic name={'realm/'+ids.indexOf(id)} size={42}/>
   <T verbatim title color={white} style={{flexShrink:1}}>{translate(locale,titles[id])}</T>
  </View>
 </Tap>)}
 </View>
}
function dateText(day:string,locale:Locale){
 const [y,m,d]=day.split('-')
 return locale==='en'?Number(d)+' '+monthNames.en[Number(m)-1].slice(0,3)+' '+y:[Number(d),Number(m),y].join('. ')+'.'
}
function Archive({save,game,archive}:{save:Save,game:GameId,archive:Props['archive']}){
 const {locale}=save,c=copy[locale]
 const [offset,move]=useState(0),page=archiveMonth(save,offset)
 if(!page)return <View style={{...center,padding:20,gap:20}}>
  <Pic name="icons/map" size={104}/><T verbatim color={soft}>{c.opens}</T>
 </View>
 const [year,month]=page.days[0].split('-')
 return <View style={{gap:8}}>
  <View style={spread}>
   <Arrow label={c.older} press={page.older?()=>move(offset+1):undefined}/>
   <T verbatim title color={white} size={20} style={{flexShrink:1}}>{monthNames[locale][Number(month)-1]} {year}</T>
   <Arrow next label={c.newer} press={page.newer?()=>move(offset-1):undefined}/>
  </View>
  <T verbatim size={15} color={honey} style={{marginBottom:4}}>{c.practice}</T>
  {page.days.map(day=>{
   const score=save.daily[day+'/'+game],date=dateText(day,locale)
   return <Tap key={day} label={c.play+' '+date+(score>=0?', '+c.original+' '+score:'')} testID={'plus-day-'+day}
    onPress={()=>{if(games[game]&&archiveRound(save,game,day))archive(game,day)}}>
    <View style={{...spread,minHeight:60,backgroundColor:blue,paddingHorizontal:13,paddingVertical:9,borderRadius:14,gap:6}}>
     <View style={{flex:1}}>
      <T verbatim title color={white} size={18} style={{textAlign:'left'}}>{date}</T>
      {score>=0&&<T verbatim size={15} color={soft} style={{textAlign:'left'}}>{c.original} · {score}</T>}
     </View>
     <View style={{...row,gap:5}}><T verbatim title color={honey}>{c.play}</T><Pic name="icons/play" size={26}/></View>
    </View>
   </Tap>
  })}
 </View>
}
function Stats({save,game}:{save:Save,game:GameId}){
 const c=copy[save.locale],data=historyStats(save,game)
 const [index,select]=useState<number>()
 if(!data?.count)return <View style={{...center,padding:22,gap:18}}>
  <Pic name="icons/medal" size={100}/><T verbatim color={soft}>{c.none}</T>
 </View>
 const {delta,recent}=data,active=index??recent.length-1
 const item=recent[active]??recent[recent.length-1]
 return <View style={{gap:14}}>
  <T verbatim size={15} color={soft}>{c.history}</T>
  <View style={spread}>
   {[c.count,c.mean,c.best].map((label,i)=><View key={label} style={{flex:1}}>
    <T verbatim title size={27} color={i===2?gold:white}>{[data.count,data.mean,data.best][i]}</T>
    <T verbatim size={15} color={soft}>{label}</T>
   </View>)}
  </View>
  <View style={{backgroundColor:'#102947',paddingVertical:15,borderRadius:18,gap:10}}>
   <T verbatim title size={19} color={white}>{c.trend}</T>
   <View style={{...row,paddingHorizontal:4}}>
    {recent.map((e,i)=><Tap key={i} label={dateText(e.day,save.locale)+', '+e.score} testID={'plus-score-'+i} selected={i===active} onPress={()=>select(i)} style={{flex:1,maxWidth:66}}>
     <View style={{...center,height:127,justifyContent:'flex-end',gap:5}}>
      <T verbatim title size={16} color={i===active?honey:white}>{e.score}</T>
      <LinearGradient colors={i===active?['#FFF28E',gold,'#E77B09']:['#63EBFF','#137BF6','#144983']}
       style={{height:Math.max(3,e.score*.93),width:'66%',borderTopLeftRadius:8,borderTopRightRadius:8}}/>
     </View>
    </Tap>)}
   </View>
   <T verbatim color={honey}>{dateText(item.day,save.locale)} · {item.score}/100</T>
  </View>
  {delta!==undefined&&<View style={spread}>
   <T verbatim size={16} style={{flexShrink:1,textAlign:'left'}} color={soft}>{c.change}</T>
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
  <Panorama size={Math.min(172,h*(large?.15:.20))} choice={draft}/>
  <View style={{paddingHorizontal:14,gap:14}}>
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
        style={{...center,width:size,height:size,backgroundColor:'#132A46',borderColor:'#345473',borderRadius:15,borderWidth:1}}>
        <View style={{...row,gap:3}}>
         {part==='mark'?<Pic name={'icons/'+marks[i]} size={21}/>:<LinearGradient colors={inks[i]} style={{width:16,height:16,borderRadius:8,borderColor:soft,borderWidth:1}}/>}
         <T verbatim title color={soft} size={15}>{cost}</T>
        </View>
       </View>
       return <Tap key={i} label={label} testID={'plus-'+part+'-'+i} selected={selected} onPress={()=>choose({...draft,[part]:i})}>
        <View style={{...center,width:size,height:size,backgroundColor:selected?'#2A5180':blue,borderColor:selected?gold:'#295178',borderWidth:selected?3:1,borderRadius:15}}>
         {part==='mark'?<Pic size={size*.76} name={'icons/'+marks[i]}/>:
          <LinearGradient colors={inks[i]} style={{width:size*.66,height:size*.66,borderRadius:size,borderColor:'#FFFFFF99',borderWidth:1}}/>}
        </View>
       </Tap>
      })}
     </View>
    </View>
   })}
   <Action label={saved?c.saved:c.apply} disabled={saved||!valid} press={()=>{if(valid)set({emblem:valid})}}/>
  </View>
 </View>
}

export function Plus({save,set,go,archive}:Props){
 const {locale}=save,c=copy[locale],paid=hasPlus(save),month=useUtcMonth()
 const {tap}=useScreen()
 const [tab,open]=useState(0),[game,pick]=useState<GameId>(()=>save.history.find(e=>games[e.game])?.game??ids.find(id=>games[id])!)
 return <View testID="plus" style={{flex:1,backgroundColor:night}}>
  <View style={{...spread,paddingHorizontal:7,paddingVertical:6}}>
   <Arrow label={translate(locale,'Back')} press={()=>go('Hero')}/>
   <T verbatim title size={24} color={white} style={{flexShrink:1}}>Witlands Plus</T>
   {paid?<Tap label={c.tabs[2]} onPress={()=>open(2)} style={{...center,width:44}}>
    <Emblem save={save} size={38}/>
   </Tap>:<View style={{width:44}}/>}
  </View>
  {!paid?<Benefits locale={locale} go={go} month={month}/>:<>
   <View style={{...row,marginHorizontal:10,borderRadius:15,backgroundColor:'#122D4B',padding:3}}>
    {c.tabs.map((title,i)=><Pressable key={title} accessibilityRole="tab" accessibilityState={{selected:tab===i}}
      accessibilityLabel={title} testID={'plus-tab-'+i} style={{flex:1}} onPress={()=>{tap();open(i)}}>
     <View style={{...center,minHeight:44,backgroundColor:tab===i?gold:'transparent',borderRadius:12}}>
      <T verbatim title size={16} color={tab===i?ink:white}>{title}</T>
     </View>
    </Pressable>)}
   </View>
   <ScrollView key={tab} contentContainerStyle={{paddingBottom:24,paddingTop:12}}>
    {tab===2?<Workshop save={save} set={set}/>:<View style={{paddingHorizontal:12,gap:14}}>
     {tab===0&&<Tap label="Play with friends" testID="plus-room" onPress={()=>go('Rooms')}>
       <View style={{...row,gap:10}}><Pic name="icons/crew" size={44}/><T title color={honey} style={{flexShrink:1}}>Play with friends</T></View>
     </Tap>}
     {tab===0&&<Tap label="Monthly outfit" testID="monthly-link" onPress={()=>go('Monthly')}>
       <View style={{...row,gap:10}}><Pic name={'monthly/'+month} size={48}/><T title color={honey} style={{flexShrink:1}}>Monthly outfit</T><Pic name="icons/back" size={22} style={{transform:[{rotate:'180deg'}]}}/></View>
     </Tap>}
     <GamePicker game={game} pick={pick} locale={locale}/>
     {tab===0?<Archive save={save} game={game} archive={archive}/>:<Stats key={game} save={save} game={game}/>}
    </View>}
   </ScrollView>
  </>}
 </View>
}
