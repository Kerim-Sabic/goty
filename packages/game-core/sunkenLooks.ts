import type {Locale} from './common.ts'
import type {Role} from './progress.ts'

type Text = Record<Locale,string>
export type SunkenLook = {
 readonly id:string
 readonly index:number
 readonly role:Role
 readonly set:'harbor'|'abyss'
 readonly art:string
 readonly cheer:string
 readonly pet:string
 readonly name:Text
 readonly companion:Text
}

const text=(en:string,bs:string,hr:string,sr:string):Text=>({en,bs,hr,sr})
function look(index:number,role:Role,slug:string,name:Text,companion:Text):SunkenLook{
 const art='sunken-wear/'+index
 return {id:'sunken.'+role+'.'+slug+'.v1',index,role,set:index<4?'harbor':'abyss',
  art,cheer:art+'-cheer',pet:art+'-pet',name,companion}
}

export const sunkenLooks:readonly SunkenLook[]=[
 look(0,'knight','buoy-warden',text('Buoy Warden','Čuvar plutača','Čuvar plutača','Чувар плутача'),text('Sandpiper','Žalar','Žalar','Жалар')),
 look(1,'mage','reef-botanist',text('Reef Botanist','Botaničar grebena','Botaničar grebena','Ботаничар гребена'),text('Seahorse','Morski konjić','Morski konjić','Морски коњић')),
 look(2,'rogue','shell-scout',text('Shell Scout','Izviđač školjki','Izviđač školjki','Извиђач шкољки'),text('Hermit crab','Rak samac','Rak samac','Рак самац')),
 look(3,'barbarian','dockmaster',text('Dockmaster','Lučki kapetan','Lučki kapetan','Лучки капетан'),text('Pelican','Pelikan','Pelikan','Пеликан')),
 look(4,'knight','pearl-envoy',text('Pearl Envoy','Glasnik bisera','Glasnik bisera','Гласник бисера'),text('Pearl ray','Biserna raža','Biserna raža','Бисерна ража')),
 look(5,'mage','abyssal-librarian',text('Abyssal Librarian','Bibliotekar dubina','Knjižničar dubina','Библиотекар дубина'),text('Lanternfish','Riba svjetiljka','Riba svjetiljka','Риба светиљка')),
 look(6,'rogue','nautilus-pilot',text('Nautilus Pilot','Pilot nautilusa','Pilot nautilusa','Пилот наутилуса'),text('Silver shrimp','Srebrni račić','Srebrni račić','Сребрни рачић')),
 look(7,'barbarian','whale-cantor',text('Whale Cantor','Pjevač kitova','Pjevač kitova','Певач китова'),text('Miniature whale','Mali kit','Mali kit','Мали кит')),
]
export const sunkenLook=(id?:string)=>sunkenLooks.find(x=>x.id===id)
