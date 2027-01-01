import type {Locale} from '../../../packages/game-core/common.ts'
import {films,hosts,tech} from './calendar.ts'
import {energy,gestations,members,moisture,protons,residents,type Observation} from './facts.ts'
import {radii,towers} from './measures.ts'
import {routes,type Origin} from './travel.ts'

type Copy=Readonly<Record<Locale,string>>
const text=(en:string,bs:string,sr:string,hr=bs):Copy=>({en,bs,hr,sr})
export type ComparisonUnit='year'|'people'|'days'|'kcal'|'g'|'km'|'m'|'protons'
export type Panel=Readonly<{
  unit:ComparisonUnit
  question:Copy
  scope:Copy
  detail:Copy
  facts:readonly Observation[]
  // Dead bands belong to the subject and apply to every difficulty.
  minGap?:number
  minPercent?:number
}>

const earlier=text('Which came first?','Šta je bilo prvo?','Шта је било прво?','Što je bilo prvo?')
const servings=text('FAO Annex 4, per 100 g of edible food. Fresh produce is raw. Variety and preparation can change the values.',
  'FAO, prilog 4. Na 100 g jestivog dijela. Svježe voće i povrće je sirovo. Vrijednosti zavise od sorte i pripreme.',
  'ФАО, прилог 4. На 100 g јестивог дела. Свеже воће и поврће је сирово. Вредности зависе од сорте и припреме.',
  'FAO, prilog 4. Na 100 g jestivog dijela. Svježe voće i povrće je sirovo. Vrijednosti ovise o sorti i pripremi.')
const distance=text('Which city is farther?','Koji grad je dalje?','Који град је даље?','Koji je grad dalje?')
const path=text('Shortest arc between city centres on a spherical Earth. Rounded to 10 km.',
  'Najkraći luk između centara gradova na kugli. Zaokruženo na 10 km.',
  'Најкраћи лук између центара градова на кугли. Заокружено на 10 km.',
  'Najkraći luk između središta gradova na kugli. Zaokruženo na 10 km.')
const flight=(origin:Origin,scope:Copy):Panel=>({
  facts:routes(origin),unit:'km',minGap:100,question:distance,scope,detail:path,
})

export const catalog={
  film:{
    facts:films,unit:'year',question:earlier,
    scope:text('Cinema · release year','Film · godina izlaska','Филм · година изласка'),
    detail:text('The release year recorded by the US National Film Registry. Use the original film for remakes.',
      'Godina izlaska prema američkom registru filmova. Za obrade se računa original.',
      'Година изласка према америчком регистру филмова. За обраде се рачуна оригинал.',
      'Godina izlaska prema američkom registru filmova. Za obrade se računa izvornik.'),
  },
  tech:{
    facts:tech,unit:'year',question:earlier,
    scope:text('Tech · first release','Tehnologija · prvo izdanje','Технологија · прво издање'),
    detail:text('The year the named model, game or software first came out.',
      'Godina izlaska navedenog modela, igre ili programa.',
      'Година изласка наведеног модела, игре или програма.'),
  },
  capsule:{
    facts:[...films,...tech],unit:'year',question:earlier,
    scope:text('Film vs tech · debut year','Film i tehnika · godina izlaska','Филм и техника · година изласка'),
    detail:text('Compare the original film’s release with the debut of the named product.',
      'Uporedi godinu izlaska originalnog filma s prvom pojavom proizvoda.',
      'Упореди годину изласка оригиналног филма са првом појавом производа.',
      'Usporedi godinu izlaska izvornog filma s prvom pojavom proizvoda.'),
  },
  olympics:{
    facts:hosts,unit:'year',
    question:text('Who hosted first?','Ko je prvi bio domaćin?','Ко је први био домаћин?','Tko je prvi bio domaćin?'),
    scope:text('Olympics · summer or winter','Olimpijada · ljetna ili zimska','Олимпијада · летња или зимска'),
    detail:text('First time as host of the modern Olympic Games. Both Summer and Winter Games count.',
      'Prvi put u ulozi domaćina modernih olimpijskih igara. Računaju se ljetne i zimske igre.',
      'Први пут у улози домаћина модерних олимпијских игара. Рачунају се летње и зимске игре.'),
  },
  nations:{
    facts:members,unit:'year',
    question:text('Which joined first?','Ko je prvi pristupio?','Ко је први приступио?','Tko je prvi pristupio?'),
    scope:text('UN · year of entry','UN · godina pristupa','УН · година приступа'),
    detail:text('Year the country joined the United Nations. Founding members count from 1945.',
      'Godina pristupanja Ujedinjenim nacijama. Za osnivače vrijedi 1945.',
      'Година приступања Уједињеним нацијама. За осниваче важи 1945.',
      'Godina pristupanja Ujedinjenim narodima. Za osnivače vrijedi 1945.'),
  },
  residents:{
    facts:residents,unit:'people',
    question:text('More residents?','Više stanovnika?','Више становника?'),
    scope:text('US states · 2020 census','Države SAD-a · popis 2020.','Државе САД · попис 2020.'),
    detail:text('People resident in each state on 1 April 2020. The whole state counts, including rural areas.',
      'Broj stanovnika u cijeloj saveznoj državi na dan 1. 4. 2020.',
      'Број становника у целој савезној држави на дан 1. 4. 2020.'),
  },
  energy:{
    facts:energy,unit:'kcal',minPercent:35,
    question:text('More calories?','Više kalorija?','Више калорија?'),
    scope:text('Energy · per 100 g','Energija · na 100 g','Енергија · на 100 g'),
    detail:servings,
  },
  water:{
    facts:moisture,unit:'g',minGap:10,minPercent:15,
    question:text('More water?','Više vode?','Више воде?'),
    scope:text('Water · per 100 g','Voda · na 100 g','Вода · на 100 g'),
    detail:servings,
  },
  gestation:{
    facts:gestations,unit:'days',minPercent:25,
    question:text('Longer pregnancy?','Duža trudnoća?','Дужа трудноћа?','Dulja trudnoća?'),
    scope:text('Gestation · typical days','Trudnoća · broj dana','Трудноћа · број дана'),
    detail:text('From conception to birth. For a published range we use its midpoint, rounded to a day.',
      'Od začeća do rođenja. Za navedeni raspon uzimamo sredinu, zaokruženu na dan.',
      'Од зачећа до рођења. За наведени распон узимамо средину, заокружену на дан.'),
  },
  radius:{
    facts:radii,unit:'km',minGap:10,
    question:text('Which is bigger?','Koje tijelo je veće?','Које тело је веће?','Koje je tijelo veće?'),
    scope:text('Mean radius · Solar System','Sunčev sistem · srednji radijus','Сунчев систем · средњи радијус','Sunčev sustav · srednji polumjer'),
    detail:text('Planets, dwarf planets and moons. We use the radius of a sphere of the same volume, rounded to 1 km.',
      'Planete, patuljaste planete i mjeseci. Radijus kugle iste zapremine, zaokružen na 1 km.',
      'Планете, патуљасте планете и месеци. Радијус лопте исте запремине, заокружен на 1 km.',
      'Planeti, patuljasti planeti i mjeseci. Polumjer kugle istog obujma, zaokružen na 1 km.'),
  },
  protons:{
    facts:protons,unit:'protons',
    question:text('More protons?','Više protona?','Више протона?'),
    scope:text('Elements · atomic number','Elementi · atomski broj','Елементи · атомски број'),
    detail:text('The atomic number counts protons in one nucleus. Isotopes of the same element share that number.',
      'Atomski broj je broj protona u jednoj jezgri. Isti je za sve izotope tog elementa.',
      'Атомски број је број протона у једном језгру. Исти је за све изотопе тог елемента.'),
  },
  tower:{
    facts:towers,unit:'m',minGap:5,
    question:text('Which is taller?','Koja zgrada je viša?','Која зграда је виша?','Koja je zgrada viša?'),
    scope:text('Buildings · spires included','Zgrade · s tornjevima','Зграде · са торњевима'),
    detail:text('Height to the architectural top in whole metres. Spires count, antennas do not. Reference checked 1 Jan 2027.',
      'Visina do arhitektonskog vrha u cijelim metrima. Tornjevi se računaju, antene ne. Provjera 1. 1. 2027.',
      'Висина до архитектонског врха у целим метрима. Торњеви се рачунају, антене не. Провера 1. 1. 2027.'),
  },
  equator:{
    facts:routes('equator'),unit:'km',minGap:100,question:distance,
    scope:text('From the equator · km','Od ekvatora · km','Од екватора · km'),
    detail:text('Distance to the equator along a meridian, rounded to 10 km. North and south both count.',
      'Udaljenost do ekvatora po meridijanu, zaokružena na 10 km. Vrijede i sjever i jug.',
      'Удаљеност до екватора по меридијану, заокружена на 10 km. Важе и север и југ.'),
  },
  paris:flight('Q90',text('From Paris · km','Od Pariza · km','Од Париза · km')),
  cairo:flight('Q85',text('From Cairo · km','Od Kaira · km','Од Каира · km')),
  tokyo:flight('Q1490',text('From Tokyo · km','Od Tokija · km','Од Токија · km')),
  newYork:flight('Q60',text('From New York City · km','Od New Yorka · km','Од Њујорка · km')),
  rio:flight('Q8678',text('From Rio de Janeiro · km','Od Rio de Janeira · km','Од Рио де Жанеира · km')),
} as const satisfies Record<string,Panel>

export type Topic=keyof typeof catalog
// One draw per family. All years and physical units stay inside their own
// question. Only the time capsule intentionally spans unrelated subjects.
export const families=[
  ['film','tech','capsule'],
  ['olympics','nations','residents'],
  ['energy','water','gestation'],
  ['radius','protons','tower'],
  ['equator','paris','cairo','tokyo','newYork','rio'],
] as const satisfies readonly (readonly Topic[])[]
