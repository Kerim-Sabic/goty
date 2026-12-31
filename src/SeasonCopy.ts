import type {Locale} from '../packages/game-core/common'
import type {Kind} from '../packages/game-core/achievements'
import type {WeekFeat,CrewFeat,SoloFeat} from '../packages/game-core/mastery'

// Words of the season screen that the shared dictionary does not hold.
// Counted nouns go through `form`, so 1, 2 to 4 and 5 or more read correctly.
function form(n:number,one:string,few:string,many:string){
 const r=n%100,d=n%10
 if(r>=11&&r<=14)return many
 return d===1?one:d>=2&&d<=4?few:many
}
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const two=(n:number)=>String(n).padStart(2,'0')
/** A UTC calendar day, the way the Events screen writes it, without the year. */
export function dayText(ms:number,locale:Locale){
 const d=new Date(ms)
 return locale==='en'?d.getUTCDate()+' '+months[d.getUTCMonth()]:d.getUTCDate()+'. '+(d.getUTCMonth()+1)+'.'
}
/** First and last day of a period whose end is exclusive. */
export function rangeText(start:number,end:number,locale:Locale){
 return dayText(start,locale)+' – '+dayText(end-1,locale)
}
/** The moment a season turns, on the player's own clock. */
export function turnText(ms:number,locale:Locale){
 const d=new Date(ms),time=two(d.getHours())+':'+two(d.getMinutes())
 if(locale==='en')return d.getDate()+' '+months[d.getMonth()]+', '+time
 return d.getDate()+'. '+(d.getMonth()+1)+'. '+(locale==='sr'?'у ':'u ')+time
}

/** How a done crew-or-solo goal was earned, as far as can be seen now. */
export type Route='crew'|'solo'|'both'|'recorded'
/**
 * `crew` and `solo` say whether each path is met right now, read without the recorded marks.
 * A goal that is done with neither in view was recorded earlier; which path did it is not
 * stored, so it is never guessed.
 */
export function routeOf(done:boolean,crew:boolean,solo:boolean):Route|undefined{
 if(!done)return
 return crew&&solo?'both':crew?'crew':solo?'solo':'recorded'
}

type Copy={
 tabs:{track:string,mastery:string,seasons:string},
 kinds:Record<Kind,string>,
 tier:(n:number)=>string,
 daysLeft:(n:number)=>string,
 reset:(when:string)=>string,
 pass:string,
 worn:string,owned:string,reached:string,
 passXP:(n:number)=>string,xpToGo:(n:number)=>string,freeXP:(n:number)=>string,
 swaps:(title:string)=>string,
 waiting:(n:number)=>string,waitingNote:string,
 legendPass:string,legendFree:string,legendKit:string,
 golden:string,
 mastery:string,locked:string,counts:string,cosmetic:string,
 goals:(n:number,total:number)=>string,
 prestige:(rank:number)=>string,noRank:string,
 next:(rank:number,marks:number)=>string,top:string,
 weekGoals:string,crewGoals:string,
 pathGoals:string,pathNote:string,orSolo:string,
 route:Record<Route,string>,
 week:(n:number)=>string,
 done:string,live:string,seasonLive:string,ended:string,soon:string,
 feats:Record<WeekFeat|CrewFeat|SoloFeat,(target:number,min?:number)=>string>,
 joinCrew:string,shared:string,onMap:string,
 seasons:string,kept:string,now:string,
 reach:(tier:number,xp:number)=>string,
 freeTrack:string,
 opened:(n:number)=>string,
 goalsDone:(n:number)=>string,
 first:string
}

export const seasonCopy:Record<Locale,Copy>={
 en:{
  tabs:{track:'Track',mastery:'Mastery',seasons:'Seasons'},
  kinds:{banner:'Banner',tower:'Tower',trail:'Trail',companion:'Companion',crest:'Crest'},
  tier:n=>`Tier ${n} of 40`,
  daysLeft:n=>n===1?'1 day left':`${n} days left`,
  reset:when=>`XP starts again on ${when} (00:00 UTC). Every pin you earned stays yours.`,
  pass:'Season Pass',
  worn:'On your hero',owned:'In your collection',reached:'Reached. Opens at once with the Season Pass.',
  passXP:n=>`Season Pass · ${n} XP to go`,xpToGo:n=>`${n} XP to go`,freeXP:n=>`Free · ${n} XP to go`,
  swaps:title=>`Replaces ${title}`,
  waiting:n=>`Reached on the Pass: ${n}`,waitingNote:'The Season Pass opens everything you already reached, at once.',
  legendPass:'Season Pass tier',legendFree:'Free tier',
  legendKit:'Wear one of each kind together: banner, tower, trail, companion and crest.',
  golden:'Golden hex days',
  mastery:'Mastery',locked:'Opens at tier 40. Optional and only for looks: it never changes play.',
  counts:'What you do now counts as soon as you reach tier 40.',
  cosmetic:'Prestige adds gold marks under your crest. Nothing else.',
  goals:(n,total)=>`Goals done: ${n} / ${total}`,
  prestige:rank=>`Prestige ${rank}`,noRank:'No prestige yet',
  next:(rank,marks)=>`Prestige ${rank} at ${marks} goals`,top:'Highest prestige reached',
  weekGoals:'Weekly goals',crewGoals:'Crew goals',
  pathGoals:'Crew or solo goals',pathNote:'Each counts once: with your crew on the map, or on your own in any game.',orSolo:'Or on your own',
  route:{crew:'Earned by your crew',solo:'Earned on your own',both:'Earned by your crew and on your own',recorded:'Recorded earlier · by crew or on your own'},
  week:n=>`Week ${n}`,
  done:'Done',live:'This week',seasonLive:'This season',ended:'Ended',soon:'Upcoming',
  feats:{
   variety:t=>`Play ${t} different games`,
   peak:(t,min)=>`Score ${min} or more in ${t} different games`,
   days:t=>`Play on ${t} different days`,
   dailies:t=>`Finish ${t} daily rounds`,
   ground:t=>`Hold ${t} crew hexes from your home ring and this season’s captures`,
   golden:t=>`Win the golden hex on ${t} days`,
   flags:t=>t===1?'Win a Siege flag':`Win ${t} Siege flags`,
   range:(t,min)=>`Score ${min} or more in all ${t} games`,
   steady:(t,min)=>`Score ${min} or more on ${t} different days`,
   flawless:(t,min)=>`Score ${min} in ${t} different games`
  },
  joinCrew:'Join a crew to take part in crew goals.',shared:'Shared by your whole crew.',onMap:'Progress is counted on the crew map.',
  seasons:'Your seasons',kept:'A finished season keeps everything it opened. It is yours for good.',now:'Now',
  reach:(tier,xp)=>`Tier ${tier} · ${xp} XP`,
  freeTrack:'Free track',
  opened:n=>`Pins opened: ${n}`,
  goalsDone:n=>`Mastery goals: ${n}`,
  first:'When this season ends it is kept here with everything you opened.'
 },
 bs:{
  tabs:{track:'Staza',mastery:'Majstorstvo',seasons:'Sezone'},
  kinds:{banner:'Zastava',tower:'Kula',trail:'Trag',companion:'Pratilac',crest:'Grb'},
  tier:n=>`Nivo ${n} od 40`,
  daysLeft:n=>`Još ${n} ${form(n,'dan','dana','dana')}`,
  reset:when=>`XP kreće ispočetka ${when} (00:00 UTC). Svaka osvojena značka ostaje tvoja.`,
  pass:'Sezonska propusnica',
  worn:'Na junaku',owned:'U tvojoj zbirci',reached:'Dostignuto. Otvara se odmah uz Sezonsku propusnicu.',
  passXP:n=>`Sezonska propusnica · još ${n} XP`,xpToGo:n=>`Još ${n} XP`,freeXP:n=>`Besplatno · još ${n} XP`,
  swaps:title=>`Zamjenjuje: ${title}`,
  waiting:n=>`Dostignuto na propusnici: ${n}`,waitingNote:'Sezonska propusnica odmah otvara sve što već imaš dostignuto.',
  legendPass:'Nivo Sezonske propusnice',legendFree:'Besplatan nivo',
  legendKit:'Nosi po jednu od svake vrste zajedno: zastavu, kulu, trag, pratioca i grb.',
  golden:'Dani zlatnog polja',
  mastery:'Majstorstvo',locked:'Otvara se na 40. nivou. Neobavezno i samo ukrasno: nikad ne utiče na igru.',
  counts:'Sve što sada ispuniš računa se čim dođeš do 40. nivoa.',
  cosmetic:'Prestiž dodaje zlatne oznake ispod tvog grba. Ništa drugo.',
  goals:(n,total)=>`Ispunjeni ciljevi: ${n} / ${total}`,
  prestige:rank=>`Prestiž ${rank}`,noRank:'Još bez prestiža',
  next:(rank,marks)=>`Prestiž ${rank} za ${marks} ${form(marks,'cilj','cilja','ciljeva')}`,top:'Najviši prestiž dostignut',
  weekGoals:'Sedmični ciljevi',crewGoals:'Ciljevi ekipe',
  pathGoals:'Ciljevi ekipe ili samostalni',pathNote:'Svaki se broji jednom: s ekipom na mapi ili samostalno u bilo kojoj igri.',orSolo:'Ili samostalno',
  route:{crew:'Ostvareno s ekipom',solo:'Ostvareno samostalno',both:'Ostvareno s ekipom i samostalno',recorded:'Zabilježeno ranije · s ekipom ili samostalno'},
  week:n=>`Sedmica ${n}`,
  done:'Ispunjeno',live:'Ova sedmica',seasonLive:'Ova sezona',ended:'Završeno',soon:'Uskoro',
  feats:{
   variety:t=>`Odigraj ${t} ${form(t,'igru','različite igre','različitih igara')}`,
   peak:(t,min)=>`Osvoji ${min} ili više u ${t} ${form(t,'igri','različite igre','različitih igara')}`,
   days:t=>`Igraj ${t} ${form(t,'dan','različita dana','različitih dana')}`,
   dailies:t=>`Završi ${t} ${form(t,'dnevnu rundu','dnevne runde','dnevnih rundi')}`,
   ground:t=>`Držite ${t} ${form(t,'polje','polja','polja')} kao ekipa. Broje se matični prsten i ovosezonska osvajanja`,
   golden:t=>`Osvojite zlatno polje ${t} ${form(t,'dan','dana','dana')}`,
   flags:t=>t===1?'Osvojite zastavu u Opsadi':`Osvojite ${t} ${form(t,'zastavu','zastave','zastava')} u Opsadi`,
   range:(t,min)=>`Osvoji ${min} ili više u svih ${t} igara`,
   steady:(t,min)=>`Osvoji ${min} ili više u ${t} ${form(t,'dan','različita dana','različitih dana')}`,
   flawless:(t,min)=>`Osvoji ${min} u ${t} ${form(t,'igri','različite igre','različitih igara')}`
  },
  joinCrew:'Pridruži se ekipi da učestvuješ u ciljevima ekipe.',shared:'Zajednički za cijelu ekipu.',onMap:'Napredak se broji na mapi ekipe.',
  seasons:'Tvoje sezone',kept:'Završena sezona čuva sve što je otvorila. Tvoje je zauvijek.',now:'Sada',
  reach:(tier,xp)=>`Nivo ${tier} · ${xp} XP`,
  freeTrack:'Besplatna staza',
  opened:n=>`Otvorene značke: ${n}`,
  goalsDone:n=>`Ciljevi majstorstva: ${n}`,
  first:'Kad se ova sezona završi, ostaje ovdje sa svime što otvoriš.'
 },
 hr:{
  tabs:{track:'Staza',mastery:'Majstorstvo',seasons:'Sezone'},
  kinds:{banner:'Zastava',tower:'Kula',trail:'Trag',companion:'Pratitelj',crest:'Grb'},
  tier:n=>`Razina ${n} od 40`,
  daysLeft:n=>`Još ${n} ${form(n,'dan','dana','dana')}`,
  reset:when=>`XP kreće ispočetka ${when} (00:00 UTC). Svaka osvojena značka ostaje tvoja.`,
  pass:'Sezonska propusnica',
  worn:'Na junaku',owned:'U tvojoj zbirci',reached:'Dosegnuto. Otvara se odmah uz Sezonsku propusnicu.',
  passXP:n=>`Sezonska propusnica · još ${n} XP`,xpToGo:n=>`Još ${n} XP`,freeXP:n=>`Besplatno · još ${n} XP`,
  swaps:title=>`Zamjenjuje: ${title}`,
  waiting:n=>`Dosegnuto na propusnici: ${n}`,waitingNote:'Sezonska propusnica odmah otvara sve što već imaš dosegnuto.',
  legendPass:'Razina Sezonske propusnice',legendFree:'Besplatna razina',
  legendKit:'Nosi po jednu od svake vrste zajedno: zastavu, kulu, trag, pratitelja i grb.',
  golden:'Dani zlatnog polja',
  mastery:'Majstorstvo',locked:'Otvara se na 40. razini. Neobavezno i samo ukrasno: nikad ne utječe na igru.',
  counts:'Sve što sada ispuniš računa se čim dođeš do 40. razine.',
  cosmetic:'Prestiž dodaje zlatne oznake ispod tvog grba. Ništa drugo.',
  goals:(n,total)=>`Ispunjeni ciljevi: ${n} / ${total}`,
  prestige:rank=>`Prestiž ${rank}`,noRank:'Još bez prestiža',
  next:(rank,marks)=>`Prestiž ${rank} za ${marks} ${form(marks,'cilj','cilja','ciljeva')}`,top:'Najviši prestiž dosegnut',
  weekGoals:'Tjedni ciljevi',crewGoals:'Ciljevi ekipe',
  pathGoals:'Ciljevi ekipe ili samostalni',pathNote:'Svaki se broji jednom: s ekipom na karti ili samostalno u bilo kojoj igri.',orSolo:'Ili samostalno',
  route:{crew:'Ostvareno s ekipom',solo:'Ostvareno samostalno',both:'Ostvareno s ekipom i samostalno',recorded:'Zabilježeno ranije · s ekipom ili samostalno'},
  week:n=>`Tjedan ${n}`,
  done:'Ispunjeno',live:'Ovaj tjedan',seasonLive:'Ova sezona',ended:'Završeno',soon:'Uskoro',
  feats:{
   variety:t=>`Odigraj ${t} ${form(t,'igru','različite igre','različitih igara')}`,
   peak:(t,min)=>`Osvoji ${min} ili više u ${t} ${form(t,'igri','različite igre','različitih igara')}`,
   days:t=>`Igraj ${t} ${form(t,'dan','različita dana','različitih dana')}`,
   dailies:t=>`Završi ${t} ${form(t,'dnevnu rundu','dnevne runde','dnevnih rundi')}`,
   ground:t=>`Držite ${t} ${form(t,'polje','polja','polja')} kao ekipa. Broje se matični prsten i ovosezonska osvajanja`,
   golden:t=>`Osvojite zlatno polje ${t} ${form(t,'dan','dana','dana')}`,
   flags:t=>t===1?'Osvojite zastavu u Opsadi':`Osvojite ${t} ${form(t,'zastavu','zastave','zastava')} u Opsadi`,
   range:(t,min)=>`Osvoji ${min} ili više u svih ${t} igara`,
   steady:(t,min)=>`Osvoji ${min} ili više u ${t} ${form(t,'dan','različita dana','različitih dana')}`,
   flawless:(t,min)=>`Osvoji ${min} u ${t} ${form(t,'igri','različite igre','različitih igara')}`
  },
  joinCrew:'Pridruži se ekipi da sudjeluješ u ciljevima ekipe.',shared:'Zajednički za cijelu ekipu.',onMap:'Napredak se broji na karti ekipe.',
  seasons:'Tvoje sezone',kept:'Završena sezona čuva sve što je otvorila. Tvoje je zauvijek.',now:'Sada',
  reach:(tier,xp)=>`Razina ${tier} · ${xp} XP`,
  freeTrack:'Besplatna staza',
  opened:n=>`Otvorene značke: ${n}`,
  goalsDone:n=>`Ciljevi majstorstva: ${n}`,
  first:'Kad ova sezona završi, ostaje ovdje sa svime što otvoriš.'
 },
 sr:{
  tabs:{track:'Стаза',mastery:'Мајсторство',seasons:'Сезоне'},
  kinds:{banner:'Застава',tower:'Кула',trail:'Траг',companion:'Пратилац',crest:'Грб'},
  tier:n=>`Ниво ${n} од 40`,
  daysLeft:n=>`Још ${n} ${form(n,'дан','дана','дана')}`,
  reset:when=>`XP креће испочетка ${when} (00:00 UTC). Свака освојена значка остаје твоја.`,
  pass:'Сезонска пропусница',
  worn:'На јунаку',owned:'У твојој збирци',reached:'Достигнуто. Отвара се одмах уз Сезонску пропусницу.',
  passXP:n=>`Сезонска пропусница · још ${n} XP`,xpToGo:n=>`Још ${n} XP`,freeXP:n=>`Бесплатно · још ${n} XP`,
  swaps:title=>`Замењује: ${title}`,
  waiting:n=>`Достигнуто на пропусници: ${n}`,waitingNote:'Сезонска пропусница одмах отвара све што већ имаш достигнуто.',
  legendPass:'Ниво Сезонске пропуснице',legendFree:'Бесплатан ниво',
  legendKit:'Носи по једну од сваке врсте заједно: заставу, кулу, траг, пратиоца и грб.',
  golden:'Дани златног поља',
  mastery:'Мајсторство',locked:'Отвара се на 40. нивоу. Необавезно и само украсно: никад не утиче на игру.',
  counts:'Све што сада испуниш рачуна се чим дођеш до 40. нивоа.',
  cosmetic:'Престиж додаје златне ознаке испод твог грба. Ништа друго.',
  goals:(n,total)=>`Испуњени циљеви: ${n} / ${total}`,
  prestige:rank=>`Престиж ${rank}`,noRank:'Још без престижа',
  next:(rank,marks)=>`Престиж ${rank} за ${marks} ${form(marks,'циљ','циља','циљева')}`,top:'Највиши престиж достигнут',
  weekGoals:'Недељни циљеви',crewGoals:'Циљеви екипе',
  pathGoals:'Циљеви екипе или самостални',pathNote:'Сваки се броји једном: са екипом на мапи или самостално у било којој игри.',orSolo:'Или самостално',
  route:{crew:'Остварено са екипом',solo:'Остварено самостално',both:'Остварено са екипом и самостално',recorded:'Забележено раније · са екипом или самостално'},
  week:n=>`Недеља ${n}`,
  done:'Испуњено',live:'Ова недеља',seasonLive:'Ова сезона',ended:'Завршено',soon:'Ускоро',
  feats:{
   variety:t=>`Одиграј ${t} ${form(t,'игру','различите игре','различитих игара')}`,
   peak:(t,min)=>`Освоји ${min} или више у ${t} ${form(t,'игри','различите игре','различитих игара')}`,
   days:t=>`Играј ${t} ${form(t,'дан','различита дана','различитих дана')}`,
   dailies:t=>`Заврши ${t} ${form(t,'дневну рунду','дневне рунде','дневних рунди')}`,
   ground:t=>`Држите ${t} ${form(t,'поље','поља','поља')} као екипа. Рачунају се матични прстен и овосезонска освајања`,
   golden:t=>`Освојите златно поље ${t} ${form(t,'дан','дана','дана')}`,
   flags:t=>t===1?'Освојите заставу у Опсади':`Освојите ${t} ${form(t,'заставу','заставе','застава')} у Опсади`,
   range:(t,min)=>`Освоји ${min} или више у свих ${t} игара`,
   steady:(t,min)=>`Освоји ${min} или више у ${t} ${form(t,'дан','различита дана','различитих дана')}`,
   flawless:(t,min)=>`Освоји ${min} у ${t} ${form(t,'игри','различите игре','различитих игара')}`
  },
  joinCrew:'Придружи се екипи да учествујеш у циљевима екипе.',shared:'Заједнички за целу екипу.',onMap:'Напредак се броји на мапи екипе.',
  seasons:'Твоје сезоне',kept:'Завршена сезона чува све што је отворила. Твоје је заувек.',now:'Сада',
  reach:(tier,xp)=>`Ниво ${tier} · ${xp} XP`,
  freeTrack:'Бесплатна стаза',
  opened:n=>`Отворене значке: ${n}`,
  goalsDone:n=>`Циљеви мајсторства: ${n}`,
  first:'Кад се ова сезона заврши, остаје овде са свиме што отвориш.'
 }
}
