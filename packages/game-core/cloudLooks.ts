import type {Locale} from './common.ts'
import type {Role} from './progress.ts'

type Text = Record<Locale,string>
export type CloudLook = {
 readonly id:string
 readonly index:number
 readonly role:Role
 readonly set:'ridge'|'stratosphere'
 readonly art:string
 readonly cheer:string
 readonly pet:string
 readonly name:Text
 readonly companion:Text
}

function words(en:string,bs:string,hr:string,sr:string):Text{return {en,bs,hr,sr}}
function look(index:number,role:Role,slug:string,name:Text,companion:Text):CloudLook{
 const art='cloudbreak-wear/'+index
 return {id:'cloudbreak.'+role+'.'+slug+'.v1',role,index,set:index<4?'ridge':'stratosphere',
  art,cheer:art+'-cheer',pet:art+'-pet',name,companion}
}

// Only IDs travel in saves. Index and translated display names belong to this edition of the art.
export const cloudLooks:readonly CloudLook[]=[
 look(0,'knight','trail-steward',words('Trail Steward','Čuvar staze','Čuvar staze','Чувар стазе'),words('Marmot','Svizac','Svizac','Мрмот')),
 look(1,'mage','weather-scribe',words('Weather Scribe','Pisar vremena','Pisar vremena','Писар времена'),words('Rain frog','Kišna žaba','Kišna žaba','Кишна жаба')),
 look(2,'rogue','kite-messenger',words('Kite Messenger','Glasnik sa zmajem','Glasnik sa zmajem','Гласник са змајем'),words('Swift','Čiopa','Čiopa','Чиопа')),
 look(3,'barbarian','bell-shepherd',words('Bell Shepherd','Pastir sa zvonom','Pastir sa zvonom','Пастир са звоном'),words('Lamb','Janje','Janje','Јагње')),
 look(4,'knight','nimbus-captain',words('Nimbus Captain','Kapetan oblaka','Kapetan oblaka','Капетан облака'),words('Puffin','Morski papagaj','Morski papagaj','Морски папагај')),
 look(5,'mage','cirrus-weaver',words('Cirrus Weaver','Tkalac cirusa','Tkalac cirusa','Ткач цируса'),words('White ferret','Bijeli tvor','Bijeli tvor','Бели твор')),
 look(6,'rogue','wind-surfer',words('Wind Surfer','Jahač vjetra','Jahač vjetra','Јахач ветра'),words('Flying squirrel','Leteća vjeverica','Leteća vjeverica','Летећа веверица')),
 look(7,'barbarian','thunder-baker',words('Thunder Baker','Pekar groma','Pekar groma','Пекар грома'),words('Dough bird','Ptica od tijesta','Ptica od tijesta','Птица од теста')),
]
export function cloudLook(id?:string){return cloudLooks.find(x=>x.id===id)}
