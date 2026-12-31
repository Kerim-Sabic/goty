import type {Locale} from './common.ts'
import type {Role} from './progress.ts'

type Text = Record<Locale,string>
export type FrostLook = {
 readonly id:string
 readonly index:number
 readonly role:Role
 readonly set:'survey'|'theatre'
 readonly art:string
 readonly cheer:string
 readonly pet:string
 readonly name:Text
 readonly companion:Text
}

const text=(en:string,bs:string,hr:string,sr:string):Text=>({en,bs,hr,sr})
function look(index:number,role:Role,slug:string,name:Text,companion:Text):FrostLook{
 const art='frostveil-wear/'+index
 return {id:'frostveil.'+role+'.'+slug+'.v1',index,role,set:index<4?'survey':'theatre',
  art,cheer:art+'-cheer',pet:art+'-pet',name,companion}
}

export const frostLooks:readonly FrostLook[]=[
 look(0,'knight','fjord-ranger',text('Fjord Ranger','Čuvar fjorda','Čuvar fjorda','Чувар фјорда'),text('Seal','Foka','Tuljan','Фока')),
 look(1,'mage','snow-archivist',text('Snow Archivist','Arhivist snijega','Arhivist snijega','Архивар снега'),text('White vole','Bijela voluharica','Bijela voluharica','Бела волухарица')),
 look(2,'rogue','glacier-skater',text('Glacier Skater','Klizač ledenjaka','Klizač ledenjaka','Клизач глечера'),text('Ermine','Hermelin','Hermelin','Хермелин')),
 look(3,'barbarian','cabin-builder',text('Cabin Builder','Graditelj koliba','Graditelj koliba','Градитељ колиба'),text('Beaver','Dabar','Dabar','Дабар')),
 look(4,'knight','aurora-patron',text('Aurora Patron','Čuvar aurore','Čuvar aurore','Чувар ауроре'),text('Silver hare','Srebrni zec','Srebrni zec','Сребрни зец')),
 look(5,'mage','ice-organist',text('Ice Organist','Ledeni orguljaš','Ledeni orguljaš','Ледени оргуљаш'),text('Glass owl','Staklena sova','Staklena sova','Стаклена сова')),
 look(6,'rogue','mirror-dancer',text('Mirror Dancer','Plesač ogledala','Plesač zrcala','Плесач огледала'),text('Snow lynx','Snježni ris','Snježni ris','Снежни рис')),
 look(7,'barbarian','mountain-bass',text('Mountain Bass','Planinski bas','Planinski bas','Планински бас'),text('Musk ox calf','Tele mošusnog goveda','Tele mošusnog goveda','Теле мошусног говечета')),
]
export const frostLook=(id?:string)=>frostLooks.find(x=>x.id===id)
