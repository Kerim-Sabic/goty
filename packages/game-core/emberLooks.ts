import type {Locale} from './common.ts'
import type {Role} from './progress.ts'

type Text = Record<Locale,string>
export type EmberLook = {
 readonly id:string
 readonly index:number
 readonly role:Role
 readonly set:'kiln'|'eclipse'
 readonly art:string
 readonly cheer:string
 readonly pet:string
 readonly name:Text
 readonly companion:Text
}

const text=(en:string,bs:string,hr:string,sr:string):Text=>({en,bs,hr,sr})
function look(index:number,role:Role,slug:string,name:Text,companion:Text):EmberLook{
 const art='emberfall-wear/'+index
 return {id:'emberfall.'+role+'.'+slug+'.v1',index,role,set:index<4?'kiln':'eclipse',
  art,cheer:art+'-cheer',pet:art+'-pet',name,companion}
}

export const emberLooks:readonly EmberLook[]=[
 look(0,'knight','glaze-keeper',text('Glaze Keeper','Čuvar glazure','Čuvar glazure','Чувар глазуре'),text('Clay tortoise','Glinena kornjača','Glinena kornjača','Глинена корњача')),
 look(1,'mage','smoke-calligrapher',text('Smoke Calligrapher','Kaligraf dima','Kaligraf dima','Калиграф дима'),text('Soot moth','Moljac od čađi','Moljac od čađe','Мољац од чађи')),
 look(2,'rogue','coal-sparrow',text('Coal Sparrow','Vrabac od uglja','Vrabac od ugljena','Врабац од угља'),text('Finch','Zeba','Zeba','Зеба')),
 look(3,'barbarian','clay-turner',text('Clay Turner','Grnčar','Lončar','Грнчар'),text('Salamander','Daždevnjak','Daždevnjak','Даждевњак')),
 look(4,'knight','obsidian-regent',text('Obsidian Regent','Vladar opsidijana','Vladar opsidijana','Владар опсидијана'),text('Lava snail','Puž od lave','Puž od lave','Пуж од лаве')),
 look(5,'mage','prism-diver',text('Prism Diver','Ronilac prizmi','Ronilac prizmi','Ронилац призми'),text('Crystal jelly','Kristalna meduza','Kristalna meduza','Кристална медуза')),
 look(6,'rogue','cinder-mirage',text('Cinder Mirage','Prikaza žara','Prikaza žara','Приказа жара'),text('Smoky fox','Dimna lisica','Dimna lisica','Димна лисица')),
 look(7,'barbarian','furnace-heart',text('Furnace Heart','Srce peći','Srce peći','Срце пећи'),text('Magma calf','Tele od magme','Tele od magme','Теле од магме')),
]
export const emberLook=(id?:string)=>emberLooks.find(x=>x.id===id)
