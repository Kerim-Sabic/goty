import type {Entity,Category} from './answerKnowledge.ts'

// Reviewed additions are local, immutable inputs to discovery-1. The regional
// estimates concern the category. The same object can be the obvious answer
// in a narrow category and a surprising one in a general question.
const instruments:Entity[]=[
 {qid:'wl:oud',en:'Oud',bs:'Ud',hr:'Ud',sr:'Уд',aliases:['oud lute','al oud','al-oud','arapska lutnja'],forms:['ouds'],familiarity:1,
  tags:['strings'],source:['https://islamic-art.smb.museum/wp-content/uploads/2022/05/201102_E_Arbeitsblaetter_Aktion_Gegenwart_Music_EN.pdf']},
 {qid:'wl:erhu',en:'Erhu',bs:'Erhu',hr:'Erhu',sr:'Ерху',aliases:['er hu','Chinese two-string fiddle','kineska dvostruna violina'],familiarity:1,
  tags:['strings'],source:['https://www.monash.edu/arts/music-archive/repositories/northeast-asian-arts']},
 {qid:'wl:koto',en:'Koto',bs:'Koto',hr:'Koto',sr:'Кото',aliases:['Japanese koto'],familiarity:1,
  tags:['strings'],source:['https://www.monash.edu/arts/music-archive/repositories/northeast-asian-arts']},
 {qid:'wl:hurdy_gurdy',en:'Hurdy-gurdy',bs:'Lira na točak',hr:'Lira na kotaču',sr:'Лира на точак',
  aliases:['hurdy gurdy','vielle à roue','Drehleier','vergl lira','lira na kolu'],forms:['hurdy-gurdies'],familiarity:1,
  tags:['strings'],source:['https://www.getty.edu/research/vocabularies/aat/300042179']},
 {qid:'wl:tin_whistle',en:'Tin whistle',bs:'Irska zviždaljka',hr:'Irska zviždaljka',sr:'Ирска звиждаљка',
  aliases:['penny whistle','Irish whistle','Irish tin whistle','irska frulica'],forms:['tin whistles'],familiarity:1,
  source:['https://www.thefolkshop.com/instrument-descriptions-f-m']}
]
const context:Record<string,Record<string,Partial<Entity>>>={
 kitchen:{
  'wl:dzezva':{regional:{en:1,bs:3,hr:2,sr:3}},
  'wl:fildzan':{regional:{en:1,bs:3,hr:1,sr:2}},
  Q1422576:{forms:['saucers','tanjirića','tanjurića']},
  Q81895:{forms:['spoons']}
 },
 instruments:{
  Q8355:{aliases:['fiddle'],forms:['fiddles','violins']},
  'wl:saz':{regional:{bs:2}},
  'wl:frula':{regional:{en:1,bs:3,hr:2,sr:3}},
  'wl:diple':{regional:{hr:2,bs:2}}
 },
 apollo_walkers:{
  Q1615:{familiarity:3},Q2252:{familiarity:3},Q174979:{familiarity:2},Q107667:{familiarity:2},
  Q213076:{familiarity:1},Q310924:{familiarity:1},Q295873:{familiarity:1},Q278656:{familiarity:1},
  Q297801:{familiarity:1},Q112284:{familiarity:1},Q158486:{familiarity:1},Q108886:{familiarity:1}
 }
}
export function supplement(sets:Map<string,Category>){
 for(const [id,changes] of Object.entries(context)){
  const group=sets.get(id)!
  const answers=group.answers.map(x=>{
   const more=changes[x.qid]
   return more?{...x,...more,aliases:[...new Set([...x.aliases??[],...more.aliases??[]])],
     forms:[...new Set([...x.forms??[],...more.forms??[]])]}:x
  })
  if(id==='instruments')answers.push(...instruments)
  sets.set(id,{...group,answers})
 }
}
