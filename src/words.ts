import type {Locale} from '../packages/game-core/common.ts'
import {awards,buildings,games,labels,objects,ranks,roles,signals,teams,themes} from '../packages/game-core/words.ts'

type Local=Exclude<Locale,'en'>
const column={bs:1,hr:2,sr:3} as const
const gameNames=new Set(games.map(g=>g[0]))
const rankNames=new Set(ranks.map(r=>r[0]))
const tileNames=new Set([...gameNames,'Hex','Water','Scout','Golden hex','Unexplored'])
const buildNames=new Set(buildings.map(b=>b[0]))
const outcomes=new Set(['Ruins cleared','Boss defended','Hex captured','Defended','Grove captured','Territory changed · scout earned'])

// Build only the language being rendered. Compounds are made from closed lists,
// never by substituting words inside arbitrary text.
function dictionary(locale:Local){
 const i=column[locale],hr=locale==='hr',sr=locale==='sr'
 const map=new Map<string,string>()
 for(const group of [labels,games,roles,ranks,teams,buildings,signals]){
   for(const row of group)map.set(row[0],row[i])
 }
 for(const row of [...buildings,...signals,...roles])map.set(row[0].toLowerCase(),row[i].toLowerCase())
 for(const game of games){
   map.set(game[0].toUpperCase(),game[i].toUpperCase())
   map.set('Play '+game[0],map.get('Play')+' · '+game[i])
   map.set(game[0]+' · Next',game[i]+' · '+map.get('Next'))
 }
 for(const variant of ['Day stadium','Night stadium','Four locks','Single lock']){
   map.set(variant+' · Switch',map.get(variant)+' · '+map.get('Switch'))
 }
 for(const mode of ['Endless','Daily','Duel','War','Challenge']){
   for(const rating of ['Perfect','Great round','Round complete','The wind changed']){
     map.set(mode+' · '+rating,map.get(mode)+' · '+map.get(rating))
   }
 }
 for(const team of teams){
   map.set('Join '+team[0],(sr?'Придружи се':'Pridruži se')+' · '+team[i])
   for(const label of ['Bot','bot'])map.set(team[0]+' · '+label,team[i]+' · '+(sr?'бот':'bot'))
 }
 for(const signal of signals)map.set('You · '+signal[0],map.get('You')+' · '+signal[i])
 for(const result of ['Victory','Wall fell','Draw'])map.set(result+' · +1 scout',map.get(result)+(sr?' · +1 извиђач':' · +1 izviđač'))
 map.set('Untimed practice · Bot opponents',map.get('Untimed practice')+' · '+map.get('Bot opponents'))
 for(const role of roles){
   map.set('Choose '+role[0],(sr?'Изабери ':'Odaberi ')+role[i].toLowerCase()+(sr?'а':'a'))
   for(const outfit of ['Cloudbreak','Emberfall','Frostveil','Sunken Crown','Celestial']){
     map.set(outfit+' '+role[0],outfit+' · '+role[i])
   }
   map.set('Celestial '+role[0].toLowerCase()+' · wings, weapon and halo',
     role[i]+' · '+(sr?'крила, оружје и ореол':'krila, oružje i oreol'))
 }
 for(const thing of awards)for(const style of themes){
   map.set(thing[0]+' of '+style[0],thing[i]+' '+style[i])
 }
 const resize=sr?'Подеси ':hr?'Prilagodi ':'Podesi '
 const drag=sr?'Повуци нагоре или са два прста подеси ':
   hr?'Povuci gore ili s dva prsta prilagodi ':'Povuci gore ili s dva prsta podesi '
 for(const [names,acc] of objects){
   const name=names[0],code=name==='TV'||name==='Pip'
   const noun=acc?.[i-1]??(code?names[i]:names[i].toLowerCase())
   const title=(sr?'Измери ':'Izmjeri ')+noun
   map.set(name,names[i])
   map.set('Resize '+name,resize+noun)
   if(name==='Pip')map.set('Size up Pip',title)
   // ScaleView lowercases the full name, including "The Moon".
   const subject=code?name:name.toLowerCase()
   map.set('Size the '+subject,title)
   map.set('Drag up or pinch to resize '+(name==='Pip'?name:'the '+subject),drag+noun)
   if(name==='The Moon'){
     map.set('Size the moon',title)
     map.set('Drag up or pinch to resize the moon',drag+noun)
   }
 }
 return map
}
const dictionaries:Partial<Record<Local,Map<string,string>>>={}

// Integer cardinal categories for bs, hr, sr. 11–14 take the many form,
// including at the end of a longer number.
// https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html
function form(s:string){
 const n=Number(s.slice(-2)),d=n%10
 if(n>=11&&n<=14)return 2
 return d===1?0:d>=2&&d<=4?1:2
}

type Forms=readonly [one:string,few:string,many:string]
type Cases=readonly [bs:Forms,hr:Forms,sr:Forms]
const round:Cases=[['runda','runde','rundi'],['runda','runde','rundi'],['рунда','рунде','рунди']]
const point:Cases=[['bod','boda','bodova'],['bod','boda','bodova'],['поен','поена','поена']]
const level:Cases=[['nivo','nivoa','nivoa'],['razina','razine','razina'],['ниво','нивоа','нивоа']]
const counts:Record<string,Cases>={
 round,point,pt:point,level,tier:level,
 'rounds played':[['odigrana runda','odigrane runde','odigranih rundi'],['odigrana runda','odigrane runde','odigranih rundi'],['одиграна рунда','одигране рунде','одиграних рунди']],
 discovery:[['otkriće','otkrića','otkrića'],['otkriće','otkrića','otkrića'],['откриће','открића','открића']],
 'permanent discovery':[['trajno otkriće','trajna otkrića','trajnih otkrića'],['trajno otkriće','trajna otkrića','trajnih otkrića'],['трајно откриће','трајна открића','трајних открића']],
 capture:[['osvajanje','osvajanja','osvajanja'],['osvajanje','osvajanja','osvajanja'],['освајање','освајања','освајања']],
 scout:[['izviđač','izviđača','izviđača'],['izviđač','izviđača','izviđača'],['извиђач','извиђача','извиђача']],
 gold:[['zlatnik','zlatnika','zlatnika'],['zlatnik','zlatnika','zlatnika'],['златник','златника','златника']],
 banner:[['zastava','zastave','zastava'],['zastava','zastave','zastava'],['застава','заставе','застава']],
 hex:[['polje','polja','polja'],['polje','polja','polja'],['поље','поља','поља']],
 member:[['član','člana','članova'],['član','člana','članova'],['члан','члана','чланова']],
 slot:[['mjesto','mjesta','mjesta'],['mjesto','mjesta','mjesta'],['место','места','места']],
 day:[['dan','dana','dana'],['dan','dana','dana'],['дан','дана','дана']],
 hour:[['sat','sata','sati'],['sat','sata','sati'],['сат','сата','сати']],
 minute:[['minuta','minute','minuta'],['minuta','minute','minuta'],['минут','минута','минута']],
 second:[['sekunda','sekunde','sekundi'],['sekunda','sekunde','sekundi'],['секунда','секунде','секунди']],
}
function counted(locale:Local,key:string,n:string){
 return n+' '+counts[key][column[locale]-1][form(n)]
}

function quantity(locale:Local,n:string,noun:string){
 // Some views emit plural English strings even for 1.
 const key=noun==='hexes'?'hex':noun==='round played'?'rounds played':
   noun.replace(/discoveries$/,'discovery').replace(/s$/,'')
 if(!Object.hasOwn(counts,key))return
 return counted(locale,key,n)
}

// Format only complete phrases produced by the shared screens. Returning
// undefined leaves the original string (including its whitespace) intact.
function dynamic(locale:Local,key:string,dict:Map<string,string>):string|undefined{
 const hr=locale==='hr',sr=locale==='sr'
 const word=(key:string)=>dict.get(key)!
 const count=(key:string,n:string)=>counted(locale,key,n)
 const num=(n:string)=>n.replace('.',',')
 let m:RegExpExecArray|null

 // Generated room codes and archive dates must remain byte-for-byte stable.
 if((m=/^([A-Z0-9]{4,32}) · (open|ready|live|done)$/.exec(key))){
   const state:Record<string,string>={
    open:sr?'отворена':'otvorena',ready:sr?'спремна':'spremna',
    live:sr?'у току':hr?'u tijeku':'u toku',done:sr?'завршена':'završena'
   }
   return m[1]+' · '+state[m[2]]
 }
 if((m=/^(\d{4}-\d\d-\d\d) · (Perfect|Great round|Round complete|The wind changed)$/.exec(key)))return m[1]+' · '+word(m[2])
 if((m=/^([15])v\1$/.exec(key)))return m[1]+(sr?' на ':' na ')+m[1]

 // To Scale. The numeric range and gesture calculations stay in game units.
 if((m=/^(?:(You chose|True size) (?:· )?)?(\d+(?:\.\d+)?) (cm|km|m)$/.exec(key))){
   return (m[1]?word(m[1])+' · ':'')+num(m[2])+' '+word(m[3])
 }
 if((m=/^(Best|Beat|Score|Level|Target) (\d+|–|-)$/.exec(key)))return word(m[1])+' '+m[2]
 if((m=/^Daily score (\d+) \/ 100$/.exec(key)))return (sr?'Данас ':'Danas ')+m[1]+' / 100'
 if((m=/^(.+) · Best (\d+|–|-)$/.exec(key))&&rankNames.has(m[1]))return word(m[1])+' · '+word('Best')+' '+m[2]
 if((m=/^(.+) · (\d+) played$/.exec(key))&&rankNames.has(m[1]))return word(m[1])+' · '+count('round',m[2])
 if((m=/^Level (\d+) \+(\d+) XP · \+(\d+) scouts?$/.exec(key))){
   return word('Level')+' '+m[1]+'  +'+m[2]+' XP · +'+count('scout',m[3])
 }
 if((m=/^LEVEL (\d+) · (\d+ \/ 250 XP)$/.exec(key)))return word('Level').toUpperCase()+' '+m[1]+' · '+m[2]
 if((m=/^(\d+) seconds? · Bot opponents$/.exec(key)))return count('second',m[1])+' · '+word('Bot opponents')
 if((m=/^([15])v\1 practice$/.exec(key)))return (sr?'Вежба ':hr?'Vježba ':'Trening ')+m[1]+(sr?' на ':' na ')+m[1]

 if((m=/^(Beat|Target) (\d+) · (Perfect|Great round|Round complete|The wind changed)$/.exec(key))){
   return (m[1]==='Beat'?(sr?'Премашено':'Premašeno'):word('Target'))+' '+m[2]+' · '+word(m[3])
 }

 // Island labels, attack notices and recent captures.
 if((m=/^(.+) (\d+)$/.exec(key))&&tileNames.has(m[1]))return word(m[1])+' '+m[2]
 if((m=/^(.+) · (\d+)$/.exec(key))&&outcomes.has(m[1]))return word(m[1])+' · '+m[2]
 if((m=/^Boss · Beat (\d+)$/.exec(key)))return word('Boss')+' · '+word('Beat').toLowerCase()+' '+m[1]
 if((m=/^Held · (\d+)$/.exec(key)))return word('Held')+' · '+m[1]
 if((m=/^100 · drops in (\d+)(h|min)$/.exec(key))){
   const unit=m[2]==='h'?(sr?'ч':'h'):(sr?'мин':'min')
   return (sr?'100 · слаби за ':'100 · slabi za ')+m[1]+' '+unit
 }
 if((m=/^Safe for (\d+)h$/.exec(key)))return (sr?'Заштићено још ':'Zaštićeno još ')+m[1]+(sr?' ч':' h')
 if((m=/^Relic \+(\d+) gold$/.exec(key)))return (sr?'Реликвија +':'Relikvija +')+count('gold',m[1])
 if((m=/^All (\d+)$/.exec(key)))return (sr?'Све':'Sve')+' · '+m[1]
 if((m=/^Took (.+) with (\d+)$/.exec(key))&&gameNames.has(m[1])){
   return (sr?'Освојено · ':'Osvojeno · ')+word(m[1])+' · '+count('point',m[2])
 }
 if((m=/^Take back hex (\d+)$/.exec(key)))return (sr?'Поврати поље ':'Vrati polje ')+m[1]
 if((m=/^Golden hex · (\d{4}-\d{2}-\d{2})$/.exec(key)))return word('Golden hex')+' · '+m[1]

 // Crew, building costs, and the hourly gold rate.
 if((m=/^(\d+) gold · \+(\d+(?:\.\d+)?) \/ hour$/.exec(key))){
   return count('gold',m[1])+' · +'+num(m[2])+(sr?' на сат':' na sat')
 }
 if((m=/^(\d+) \/ (\d+) members( · local practice)?$/.exec(key))){
   return m[1]+' / '+count('member',m[2])+(m[3]?' · '+word('local practice'):'')
 }
 if((m=/^(\d+) \/ 3 built(?: (.+))?$/.exec(key))){
   const names=m[2]?.split(' · ')??[]
   if(!names.every(name=>buildNames.has(name)))return
   return [word('Built')+' '+m[1]+' / 3',...names.map(word)].join(' · ')
 }
 if((m=/^(Costs|Build ·) (\d+) gold$/.exec(key))){
   return (m[1]==='Costs'?(sr?'Цена':'Cijena'):word('Build'))+' · '+count('gold',m[2])
 }
 if((m=/^(\d+) hexes · (\d+) explored$/.exec(key))){
   return count('hex',m[1])+' · '+(sr?'истражено ':'istraženo ')+m[2]
 }
 if((m=/^(\d+) gold · (\d+) \/ (\d+) slots$/.exec(key)))return count('gold',m[1])+' · '+m[2]+' / '+count('slot',m[3])
 if((m=/^#(\d+) · held (\d+) minutes? today$/.exec(key)))return '#'+m[1]+(sr?' · данас ':' · danas ')+count('minute',m[2])
 if((m=/^(bot-\d+) · (.+)$/.exec(key))&&signals.some(([en])=>en===m![2]))return m[1]+' · '+word(m[2])

 // Wardrobe and shop. Use natural accusative singular after "another".
 if((m=/^Next outfit in (\d+) rounds?$/.exec(key))){
   return (sr?'Нова одећа за ':'Nova odjeća za ')+m[1]+' '+(form(m[1])===0?(sr?'рунду':'rundu'):round[column[locale]-1][form(m[1])])
 }
 if((m=/^Play (\d+) more to unlock it\.$/.exec(key))){
   return (sr?'За откључавање одиграј још ':'Za otključavanje odigraj još ')+m[1]+' '+(form(m[1])===0?(sr?'рунду':'rundu'):round[column[locale]-1][form(m[1])])+'.'
 }
 if((m=/^(\d+) \/ (\d+) tiers(?: · (\d+) XP)?$/.exec(key))){
   return m[1]+' / '+count('tier',m[2])+(m[3]?' · '+m[3]+' XP':'')
 }
 if((m=/^(\d+) XP to go$/.exec(key)))return (sr?'Још ':'Još ')+m[1]+' XP'
 if((m=/^(Free|Pass) · (\d+) XP$/.exec(key)))return word(m[1])+' · '+m[2]+' XP'
 if((m=/^Daily streak · (\d+) · two rest days included$/.exec(key))){
   return (sr?'Дневни низ · ':'Dnevni niz · ')+m[1]+(sr?' · 2 дана одмора':' · 2 dana odmora')
 }
 if((m=/^(€\d+\.\d\d) \/ (month|year)$/.exec(key))){
   return m[1]+(m[2]==='month'?(sr?' месечно':' mjesečno'):(sr?' годишње':' godišnje'))
 }
 if((m=/^(\+?)(\d+) ([a-z]+(?: [a-z]+)?)$/.exec(key))){
   const label=quantity(locale,m[2],m[3])
   if(label)return m[1]+label
 }
}

export function translate(locale:Locale,text:string):string{
 if(locale==='en'||!text||!Object.hasOwn(column,locale))return text
 const dict=dictionaries[locale]??=dictionary(locale)
 // A price supplied by the platform may contain non-breaking spaces. Only
 // localize the action, preserving the whole monetary display byte for byte.
 const buy=/^(Buy|Shop exclusive) +· +([^\r\n]*\d[^\r\n]*)$/.exec(text)
 if(buy)return dict.get(buy[1])+' · '+buy[2]
 const key=text.trim().replace(/ {2,}/g,' ')
 return dict.get(key)??dynamic(locale,key,dict)??text
}
