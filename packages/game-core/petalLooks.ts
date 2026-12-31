import type {Locale} from './common.ts'
import type {Role} from './progress.ts'
import type {EmberLook} from './emberLooks.ts'
import type {MeridianLook} from './meridianLooks.ts'
import type {CloudLook} from './cloudLooks.ts'

type Text = Record<Locale,string>
export type PetalLook = {
 readonly id:string
 readonly index:number
 readonly role:Role
 readonly set:'keepers'|'festival'
 readonly art:string
 readonly cheer:string
 readonly pet:string
 readonly name:Text
 readonly companion:Text
}

function words(en:string,bs:string,hr:string,sr:string):Text{return {en,bs,hr,sr}}
function look(index:number,role:Role,slug:string,name:Text,companion:Text):PetalLook{
 const art='petalreach/'+index
 return {id:'petalreach.'+role+'.'+slug+'.v1',role,index,set:index<4?'keepers':'festival',
  art,cheer:art+'-cheer',pet:art+'-pet',name,companion}
}

// Only IDs travel in saves. Index and translated display names belong to this edition of the art.
export const petalLooks:readonly PetalLook[]=[
 look(0,'knight','reed-marshal',words('Reed Marshal','Maršal trske','Maršal trske','Маршал трске'),words('Green heron','Zelena čaplja','Zelena čaplja','Зелена чапља')),
 look(1,'mage','lotus-cartographer',words('Lotus Cartographer','Kartograf lotosa','Kartograf lotosa','Картограф лотоса'),words('Glass tadpole','Stakleni punoglavac','Stakleni punoglavac','Стаклени пуноглавац')),
 look(2,'rogue','koi-courier',words('Koi Courier','Koi glasnik','Koi glasnik','Кои гласник'),words('Little koi','Mali koi','Mali koi','Мали кои')),
 look(3,'barbarian','lockmaster',words('Lockmaster','Čuvar prevodnice','Čuvar prevodnice','Чувар преводнице'),words('River otter','Riječna vidra','Riječna vidra','Речна видра')),
 look(4,'knight','moon-gate',words('Moon Gate','Mjesečeva kapija','Mjesečeva vrata','Месечева капија'),words('Crane','Ždral','Ždral','Ждрал')),
 look(5,'mage','lantern-orchard',words('Lantern Orchard','Voćnjak fenjera','Voćnjak lampiona','Воћњак фењера'),words('Glowworm','Krijesnica','Krijesnica','Свитац')),
 look(6,'rogue','silk-acrobat',words('Silk Acrobat','Akrobat u svili','Akrobat u svili','Акробата у свили'),words('Masked civet','Maskirana cibetka','Maskirana cibetka','Маскирана цибетка')),
 look(7,'barbarian','parade-lion',words('Parade Lion','Lav iz povorke','Lav iz povorke','Лав из поворке'),words('Paper cub','Papirni lavić','Papirnati lavić','Папирни лавић')),
]
export function petalLook(id?:string){return petalLooks.find(x=>x.id===id)}
export function canEquipPetal(id:string,earned:boolean){return earned===true&&petalLook(id)?.set==='keepers'}

// Only the local picker sees this key. The saved numeric skin, including
// base skin zero, remains independent of the validated expedition outfit.
export type HeroChoice = number|'keeper'
export function heroSelection(save:{role:Role,skin:number},keeper:PetalLook|CloudLook|MeridianLook|EmberLook|undefined,
 role:Role,skins:readonly number[],preview?:HeroChoice){
 const same=save.role===role
 const active=same&&save.skin===0&&keeper?.role===role&&(keeper.set==='keepers'||keeper.set==='ridge'||keeper.set==='station'||keeper.set==='kiln')?keeper:undefined
 const options:HeroChoice[]=active?['keeper',...skins]:[...skins]
 const current:HeroChoice=active?'keeper':same&&skins.includes(save.skin)?save.skin:0
 const choice=preview!==undefined&&options.includes(preview)?preview:current
 const skin=choice==='keeper'?0:choice
 return {choice,skin,wearing:choice==='keeper'?active:undefined,
  equipped:same&&choice===current&&skin===save.skin,
  step:(by:1|-1)=>options[(options.indexOf(choice)+options.length+by)%options.length]}
}
