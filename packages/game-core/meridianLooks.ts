import type {Locale} from './common.ts'
import type {Role} from './progress.ts'

type Text = Record<Locale,string>
export type MeridianLook = {
 readonly id:string
 readonly index:number
 readonly role:Role
 readonly set:'station'|'concert'
 readonly art:string
 readonly cheer:string
 readonly pet:string
 readonly name:Text
 readonly companion:Text
}

function words(en:string,bs:string,hr:string,sr:string):Text{return {en,bs,hr,sr}}
function look(index:number,role:Role,slug:string,name:Text,companion:Text):MeridianLook{
 const art='meridian-wear/'+index
 return {id:'meridian.'+role+'.'+slug+'.v1',role,index,set:index<4?'station':'concert',
  art,cheer:art+'-cheer',pet:art+'-pet',name,companion}
}

// IDs are independent of translations and atlas order. No entitlement follows from a lookup.
export const meridianLooks:readonly MeridianLook[]=[
 look(0,'knight','stationmaster',words('Stationmaster','Šef stanice','Šef kolodvora','Шеф станице'),words('Clockwork pigeon','Golub na navijanje','Golub na navijanje','Голуб на навијање')),
 look(1,'mage','minute-reader',words('Minute Reader','Čitač minuta','Čitač minuta','Читач минута'),words('Brass cricket','Mesingani zrikavac','Mjedeni zrikavac','Месингани зрикавац')),
 look(2,'rogue','rooftop-runner',words('Rooftop Runner','Trkač po krovovima','Trkač po krovovima','Тркач по крововима'),words('Mechanical gecko','Mehanički gekon','Mehanički gekon','Механички гекон')),
 look(3,'barbarian','lift-keeper',words('Lift Keeper','Čuvar lifta','Čuvar dizala','Чувар лифта'),words('Copper mouse','Bakreni miš','Bakreni miš','Бакарни миш')),
 look(4,'knight','velvet-usher',words('Velvet Usher','Redar u baršunu','Redar u baršunu','Редар у сомоту'),words('Tuxedo beetle','Buba u smokingu','Kornjaš u smokingu','Буба у смокингу')),
 look(5,'mage','orrery-conductor',words('Orrery Conductor','Dirigent planeta','Dirigent planeta','Диригент планета'),words('Silver moth','Srebrni moljac','Srebrni moljac','Сребрни мољац')),
 look(6,'rogue','midnight-soloist',words('Midnight Soloist','Ponoćni solista','Ponoćni solist','Поноћни солиста'),words('Black songbird','Crna pjevica','Crna pjevica','Црна певачица')),
 look(7,'barbarian','grand-carillon',words('Grand Carillon','Velika zvona','Velika zvona','Велика звона'),words('Wind-up bear','Medo na navijanje','Medvjedić na navijanje','Меда на навијање')),
]
export function meridianLook(id?:string){return meridianLooks.find(x=>x.id===id)}
