// Lasso group bank. Hand-written for this game: 33 plain categories in six
// domains, each with a list of everyday single words.
//
//   node content/lasso/build.mjs          writes groups.json
//   node content/lasso/build.mjs --check  fails if groups.json is stale
//
// A board is four categories and four words from each. It must have one
// solution, so the bank obeys three rules that the build enforces:
//   1. A word belongs to exactly one category in its language.
//   2. `also` names words from other categories that would fit this one too
//      (a rook is a chess piece and a bird). The generator never puts such a
//      word on a board that holds this category.
//   3. `clash` names categories that overlap too much to share a board
//      (in Bosnian, Croatian and Serbian a fruit is also the name of its tree).
// Words with a second everyday meaning that could point at another category are
// left out altogether (bat, date, orange; luk, kosa, list, grad).
//
// bcs lists are shared by Bosnian, Croatian and Serbian. a|b|c gives the
// Bosnian|Croatian|Serbian form where they differ and - leaves a language out.
// Serbian is written in Latin here and stored in Cyrillic.
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

export const VERSION='2026-12-31.1'
export const MAX_LETTERS=8
export const LOCALES=['en','bs','hr','sr']
export const DOMAINS=['animals','food','nature','things','culture','people']

const bank=[
 {id:'birds',domain:'animals',name:'Birds','bcs-name':'Ptice',
  en:'sparrow pigeon eagle owl stork parrot heron falcon',also:{en:'rook'},
  bcs:'vrabac golub orao sova roda papagaj|papiga|papagaj čaplja galeb lasta'},
 {id:'fish',domain:'animals',name:'Fish','bcs-name':'Ribe',
  en:'trout carp cod tuna herring sardine mackerel anchovy',
  bcs:'šaran som štuka tuna skuša losos bakalar jegulja'},
 {id:'insects',domain:'animals',name:'Insects','bcs-name':'Insekti|Kukci|Insekti',
  en:'ant bee wasp moth beetle hornet termite locust',
  bcs:'mrav pčela osa leptir komarac skakavac bubamara stršljen muha|muha|muva'},
 {id:'reptiles',domain:'animals',name:'Reptiles','bcs-name':'Gmizavci|Gmazovi|Gmizavci',
  en:'snake lizard turtle gecko iguana cobra viper python',
  bcs:'zmija gušter kornjača krokodil iguana kobra piton kameleon aligator poskok'},
 {id:'farm',domain:'animals',name:'Farm animals','bcs-name':'Domaće životinje',
  en:'cow horse sheep goat pig donkey mule ox',
  bcs:'krava konj ovca koza svinja magarac mazga bik tele'},
 {id:'forest',domain:'animals',name:'Forest animals','bcs-name':'Šumske životinje',
  en:'wolf fox bear deer boar lynx otter beaver',
  bcs:'vuk lisica medvjed|medvjed|medved jelen vepar ris vidra dabar zec jež'},

 {id:'fruit',domain:'food',name:'Fruit','bcs-name':'Voće',
  en:'apple pear cherry grape apricot banana melon mango fig quince',
  bcs:'jabuka kruška šljiva breskva trešnja grožđe dinja smokva malina jagoda'},
 {id:'vegetables',domain:'food',name:'Vegetables','bcs-name':'Povrće',
  en:'carrot cabbage onion garlic potato spinach lettuce radish celery leek turnip',
  bcs:'kupus krompir|krumpir|krompir špinat celer grašak tikva blitva kelj repa rotkvica mrkva|mrkva|-'},
 {id:'spices',domain:'food',name:'Herbs and spices','bcs-name':'Začini',
  en:'cinnamon saffron thyme oregano nutmeg cumin paprika vanilla parsley dill turmeric',
  bcs:'cimet šafran bosiljak origano kim ruzmarin peršun|peršin|peršun kopar đumbir biber|papar|biber kurkuma anis'},
 {id:'sweets',domain:'food',name:'Sweets','bcs-name':'Slatkiši',
  en:'cake cookie fudge toffee pudding muffin donut waffle caramel nougat',
  bcs:'torta kolač keks puding baklava čokolada karamela halva sladoled štrudla krofna|krafna|krofna'},
 {id:'drinks',domain:'food',name:'Drinks','bcs-name':'Pića',
  en:'tea coffee juice milk cocoa lemonade soda smoothie water cider',
  bcs:'voda čaj kafa|kava|kafa sok mlijeko|mlijeko|mleko kakao limunada jogurt kefir boza'},
 {id:'nuts',domain:'food',name:'Nuts','bcs-name':'Orašasti plodovi',
  en:'walnut almond hazelnut peanut cashew pecan chestnut',
  bcs:'orah badem lješnjak|lješnjak|lešnik kikiriki kesten pekan pinjol pistać|-|pistać'},

 {id:'trees',domain:'nature',name:'Trees','bcs-name':'Drveće',clash:['fruit','nuts'],
  en:'oak birch maple willow beech elm cedar poplar spruce cypress larch linden',
  bcs:'hrast breza javor vrba bukva brijest|brijest|brest topola lipa čempres jasen bor'},
 {id:'flowers',domain:'nature',name:'Flowers','bcs-name':'Cvijeće|Cvijeće|Cveće',
  en:'rose tulip daisy orchid poppy peony jasmine lotus dahlia crocus',
  bcs:'ruža ljiljan orhideja mak božur jasmin lotos zumbul karanfil maslačak visibaba jorgovan neven narcis lala|tulipan|lala'},
 {id:'weather',domain:'nature',name:'Weather','bcs-name':'Vrijeme|Vrijeme|Vreme',
  en:'rain snow fog frost thunder sleet breeze blizzard drizzle mist hail',
  bcs:'kiša snijeg|snijeg|sneg magla oluja vjetar|vjetar|vetar mraz grom munja rosa inje pljusak mećava oblak'},
 {id:'planets',domain:'nature',name:'Planets','bcs-name':'Planete|Planeti|Planete',
  en:'mars venus saturn jupiter neptune uranus earth',
  bcs:'mars venera saturn jupiter neptun uran zemlja merkur'},
 {id:'metals',domain:'nature',name:'Metals','bcs-name':'Metali',also:{bcs:'uran'},
  en:'iron gold silver copper tin zinc nickel bronze cobalt titanium platinum',
  bcs:'željezo|željezo|gvožđe zlato srebro bakar olovo cink čelik bronza platina kobalt'},
 {id:'gems',domain:'nature',name:'Gemstones','bcs-name':'Drago kamenje',
  en:'diamond ruby emerald sapphire opal topaz garnet quartz onyx agate amethyst pearl',
  bcs:'dijamant rubin smaragd safir opal topaz biser granat oniks ahat kvarc ametist'},

 {id:'furniture',domain:'things',name:'Furniture','bcs-name':'Namještaj|Namještaj|Nameštaj',
  en:'table chair sofa bed desk shelf wardrobe stool bench couch armchair dresser',
  bcs:'stolica kauč krevet polica ormar klupa fotelja komoda vitrina regal sofa -|stol|-'},
 {id:'kitchen',domain:'things',name:'In the kitchen','bcs-name':'U kuhinji',
  en:'kettle ladle whisk grater sieve spatula colander teapot skillet spoon fork',
  bcs:'lonac tava|tava|tiganj kutlača rende|ribež|rende sito kašika|žlica|kašika nož šolja|šalica|šolja tanjir|tanjur|tanjir čajnik tepsija oklagija'},
 {id:'tools',domain:'things',name:'Tools','bcs-name':'Alat',also:{bcs:'rende|-|rende'},
  en:'hammer wrench pliers chisel axe shovel mallet crowbar anvil clamp trowel pickaxe',
  bcs:'čekić pila|pila|testera bušilica kliješta|kliješta|klešta dlijeto|dlijeto|dleto sjekira|sjekira|sekira lopata grablje motika nakovanj turpija kramp malj'},
 {id:'clothes',domain:'things',name:'Clothes','bcs-name':'Odjeća|Odjeća|Odeća',
  en:'shirt skirt jacket scarf glove sweater trousers hoodie blouse mitten raincoat apron',
  bcs:'košulja suknja jakna kaput šal rukavica čarapa džemper haljina kapa prsluk majica bluza kravata šešir marama'},
 {id:'vehicles',domain:'things',name:'Vehicles','bcs-name':'Vozila',
  en:'bus truck tram bicycle scooter tractor taxi moped van wagon subway',
  bcs:'auto autobus kamion tramvaj voz|vlak|voz bicikl traktor kombi taksi skuter kočija metro džip'},
 {id:'boats',domain:'things',name:'Boats','bcs-name':'Plovila',
  en:'canoe kayak raft yacht ferry tugboat dinghy schooner sailboat trawler barge',
  bcs:'brod čamac kanu kajak splav jahta trajekt barka gondola galija parobrod'},

 {id:'instruments',domain:'culture',name:'Instruments','bcs-name':'Instrumenti',also:{en:'triangle'},
  en:'violin guitar piano flute trumpet cello oboe banjo tuba clarinet trombone mandolin ukulele',
  bcs:'violina gitara klavir flauta truba bubanj harfa oboa klarinet trombon orgulje gusle frula tambura gajde'},
 {id:'sports',domain:'culture',name:'Sports','bcs-name':'Sportovi',also:{en:'kayak canoe',bcs:'kajak kanu'},
  en:'tennis golf rugby hockey judo karate archery curling football handball baseball boxing',
  bcs:'tenis golf ragbi hokej boks džudo karate veslanje skijanje plivanje fudbal|nogomet|fudbal rukomet košarka odbojka atletika kuglanje'},
 {id:'chess',domain:'culture',name:'Chess pieces','bcs-name':'Šahovske figure',also:{bcs:'konj'},
  en:'king queen rook bishop knight pawn',
  bcs:'kralj kraljica top lovac skakač pješak|pješak|pešak'},
 {id:'colours',domain:'culture',name:'Colours','bcs-name':'Boje',also:{en:'gold silver bronze copper emerald ruby rose chestnut'},
  en:'red blue green yellow purple brown pink black white grey',
  bcs:'crvena plava zelena žuta smeđa|smeđa|braon roza|roza|roze siva crna bijela|bijela|bela bordo bež'},
 {id:'shapes',domain:'culture',name:'Shapes','bcs-name':'Oblici',also:{en:'diamond'},
  en:'circle square triangle oval cube sphere cone hexagon cylinder pyramid rhombus prism',
  bcs:'krug kvadrat trougao|trokut|trougao oval kocka kugla valjak piramida romb prizma elipsa trapez'},
 {id:'dances',domain:'culture',name:'Dances','bcs-name':'Plesovi',
  en:'waltz tango polka samba rumba foxtrot ballet mambo',
  bcs:'valcer tango polka samba rumba balet mambo fokstrot'},

 {id:'body',domain:'people',name:'Body parts','bcs-name':'Dijelovi tijela|Dijelovi tijela|Delovi tela',
  en:'knee elbow shoulder wrist ankle thumb chin cheek neck heel finger',
  bcs:'koljeno|koljeno|koleno lakat rame zglob palac prst vrat brada obraz kuk nos uho|uho|uvo oko usna leđa stopalo šaka'},
 {id:'family',domain:'people',name:'Family','bcs-name':'Porodica|Obitelj|Porodica',
  en:'mother father sister brother aunt uncle cousin nephew niece daughter husband grandma',
  bcs:'majka otac sestra brat tetka stric ujak rođak baka djed|djed|deda sin muž unuk zet svekar'},
 {id:'jobs',domain:'people',name:'Jobs','bcs-name':'Zanimanja',also:{en:'bishop',bcs:'lovac'},
  en:'teacher baker farmer painter lawyer plumber dentist barber nurse miner sailor welder',
  bcs:'učitelj pekar pilot slikar zubar mesar krojač rudar mornar konobar zidar stolar kovač ribar vozač poštar'},
]

const LATIN='a b c č ć d dž đ e f g h i j k l lj m n nj o p r s š t u v z ž'.split(' ')
const CYRILLIC='а б ц ч ћ д џ ђ е ф г х и ј к л љ м н њ о п р с ш т у в з ж'.split(' ')
/** Latin to Serbian Cyrillic, lj, nj and dž as one letter. Upper case is kept. */
export function cyrillic(text){
 let out=''
 for(let i=0;i<text.length;){
  const two=text.slice(i,i+2).toLowerCase(),one=text[i].toLowerCase()
  const take=LATIN.includes(two)&&two.length===2?two:one
  const at=LATIN.indexOf(take)
  if(at<0){out+=text[i];i++;continue}
  const upper=text[i]!==text[i].toLowerCase()
  out+=upper?CYRILLIC[at].toUpperCase():CYRILLIC[at]
  i+=take.length
 }
 return out
}
const pick=(token,locale)=>{
 if(!token.includes('|'))return token
 const forms=token.split('|')
 if(forms.length!==3)throw Error(token+': needs three forms, bs|hr|sr')
 return forms[LOCALES.indexOf(locale)-1]
}
const list=(text,locale)=>!text?[]:text.trim().split(/\s+/).map(t=>locale==='en'?t:pick(t,locale)).filter(t=>t!=='-').map(t=>locale==='sr'?cyrillic(t):t)
const alphabet={en:/^[a-z]+$/,bs:/^[a-zčćđšž]+$/,hr:/^[a-zčćđšž]+$/,sr:/^[абвгдђежзијклљмнњопрстћуфхцчџш]+$/}
const byCode=(a,b)=>a<b?-1:a>b?1:0

export function build(){
 const out={version:VERSION,domains:DOMAINS}
 for(const locale of LOCALES){
  const side=locale==='en'?'en':'bcs',owner=new Map(),groups=[]
  for(const entry of bank){
   if(!DOMAINS.includes(entry.domain))throw Error(entry.id+': unknown domain')
   const words=list(entry[side],locale)
   for(const word of words){
    if(word!==word.toLowerCase()||word!==word.normalize('NFC')||!alphabet[locale].test(word))throw Error(locale+' '+entry.id+' '+word+': not a plain lower-case word of this alphabet')
    if([...word].length>MAX_LETTERS)throw Error(locale+' '+entry.id+' '+word+': longer than '+MAX_LETTERS+' letters')
    if(owner.has(word))throw Error(locale+' '+word+': in '+owner.get(word)+' and '+entry.id)
    owner.set(word,entry.id)
   }
   if(words.length<6)throw Error(locale+' '+entry.id+': only '+words.length+' words')
   const title=locale==='en'?entry.name:pick(entry['bcs-name'],locale)
   groups.push({id:entry.id,domain:entry.domain,name:locale==='sr'?cyrillic(title):title,words:[...words].sort(byCode),also:[],clash:[]})
  }
  for(const entry of bank){
   const group=groups.find(g=>g.id===entry.id)
   for(const word of list(entry.also?.[side],locale)){
    if(!owner.has(word)||owner.get(word)===entry.id)throw Error(locale+' '+entry.id+' also '+word+': not a word of another category')
    group.also.push(word)
   }
   group.also.sort(byCode)
   for(const other of entry.clash??[]){
    const pair=groups.find(g=>g.id===other)
    if(!pair||pair===group)throw Error(entry.id+' clash '+other+': unknown category')
    if(!group.clash.includes(other))group.clash.push(other)
    if(!pair.clash.includes(entry.id))pair.clash.push(entry.id)
   }
  }
  for(const group of groups)group.clash.sort(byCode)
  for(const domain of DOMAINS)if(groups.filter(g=>g.domain===domain).length<3)throw Error(locale+' '+domain+': fewer than three categories')
  out[locale]=groups
 }
 return out
}

const file=fileURLToPath(new URL('./groups.json',import.meta.url))
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const text=JSON.stringify(build(),null,1)+'\n'
 if(process.argv.includes('--check')){
  if(readFileSync(file,'utf8')!==text){console.error('groups.json is stale: run node content/lasso/build.mjs');process.exit(1)}
  console.log('groups.json matches build.mjs')
 }else{
  writeFileSync(file,text)
  const made=JSON.parse(text)
  for(const locale of LOCALES)console.log(locale,made[locale].length,'categories,',made[locale].reduce((n,g)=>n+g.words.length,0),'words, smallest',Math.min(...made[locale].map(g=>g.words.length)))
 }
}
