import labels from '../panels.json' with {type:'json'}
import type {TopFact} from '../../../packages/game-core/top.ts'
import type {Source} from './sources.ts'

export type Observation = TopFact & Readonly<{source:Source}>

// The short mark is an emblem on the pan. It is never a rank, fact value
// or answer. Preserve marks and order once dealt, including within ties.
export function fact(source:Source,mark:string,value:number,en:string,bs:string,sr:string,hr=bs):Observation {
  return Object.freeze({qid:source+'-'+mark,source,mark,value,en,bs,hr,sr})
}

function bySymbol(source:'un'|'census'|'elements',labelSet:'views'|'area'|'mass',rows:Record<string,number>){
  const names=new Map(labels[labelSet].map(item=>[item.mark,item]))
  return Object.entries(rows).map(([code,n])=>{
    const name=names.get(code)!
    return fact(source,code,n,name.en,name.bs,name.sr,name.hr)
  })
}

// Only the four localized names and the emblem come from the 2026 panel.
// These values are independent observations, never inferred from the old ones.
export const members=bySymbol('un','views',{
  AR:1945, AU:1945, BE:1945, BO:1945, BR:1945, CA:1945, CL:1945, CO:1945,
  CR:1945, CU:1945, DK:1945, EC:1945, ET:1945, FR:1945, GR:1945, HT:1945,
  HN:1945, IN:1945, IR:1945, IQ:1945, LB:1945, LR:1945, LU:1945, MX:1945,
  NZ:1945, NO:1945, PA:1945, PY:1945, PE:1945, PL:1945, GB:1945, US:1945,
  UY:1945, VE:1945, AF:1946, IS:1946, SE:1946, PK:1947, IL:1949, AL:1955,
  AT:1955, BG:1955, KH:1955, FI:1955, HU:1955, IE:1955, IT:1955, JO:1955,
  LA:1955, LY:1955, NP:1955, PT:1955, RO:1955, ES:1955, JP:1956, MA:1956,
  SD:1956, TN:1956, GH:1957, GN:1958, TD:1960, CY:1960, GA:1960, ML:1960,
  NE:1960, NG:1960, SN:1960, SO:1960, TG:1960, MR:1961, MN:1961, SL:1961,
  DZ:1962, BI:1962, JM:1962, RW:1962, UG:1962, KE:1963, KW:1963, MW:1964,
  MT:1964, ZM:1964, SG:1965, BB:1966, BW:1966, GY:1966, LS:1966, MU:1968,
  FJ:1970, BH:1971, BT:1971, OM:1971, QA:1971, BD:1974, GD:1974, CV:1975,
  KM:1975, MZ:1975, SR:1975, AO:1976, WS:1976, SC:1976, DJ:1977, DM:1978,
  LC:1979, ZW:1980, BZ:1981, VU:1981, LI:1990, NA:1990, EE:1991, LV:1991,
  LT:1991, KR:1991, AM:1992, AZ:1992, BA:1992, HR:1992, GE:1992, KZ:1992,
  KG:1992, SM:1992, SI:1992, TJ:1992, UZ:1992, AD:1993, CZ:1993, ER:1993,
  MC:1993, SK:1993, PW:1994, KI:1999, NR:1999, TO:1999, TV:2000, CH:2002,
  TL:2002, ME:2006, SS:2011,
})

export const residents=[
  ...bySymbol('census','area',{
    AL:5024279, AK:733391, AZ:7151502, AR:3011524, CA:39538223,
    CO:5773714, CT:3605944, DE:989948, FL:21538187, GA:10711908,
    HI:1455271, ID:1839106, IL:12812508, IN:6785528, IA:3190369,
    KS:2937880, KY:4505836, LA:4657757, ME:1362359, MD:6177224,
    MA:7029917, MI:10077331, MN:5706494, MS:2961279, MO:6154913,
    MT:1084225, NE:1961504, NV:3104614, NH:1377529, NJ:9288994,
    NM:2117522, NY:20201249, NC:10439388, ND:779094, OH:11799448,
    OK:3959353, OR:4237256, PA:13002700, SC:5118425, SD:886667,
    TN:6910840, TX:29145505, UT:3271616, VT:643077, VA:8631393,
    WA:7705281, WV:1793716, WI:5893718, WY:576851,
  }),
  fact('census','RI',1097379,'Rhode Island','Rhode Island','Роуд Ајланд'),
]

export const protons=bySymbol('elements','mass',{
  H:1, He:2, Li:3, Be:4, B:5, C:6, N:7, O:8, F:9, Ne:10, Na:11, Mg:12,
  Al:13, Si:14, P:15, S:16, Cl:17, Ar:18, K:19, Ca:20, Sc:21, Ti:22, V:23, Cr:24,
  Mn:25, Fe:26, Co:27, Ni:28, Cu:29, Zn:30, Ga:31, Ge:32, As:33, Se:34, Br:35, Kr:36,
  Rb:37, Sr:38, Y:39, Zr:40, Nb:41, Mo:42, Ru:44, Rh:45, Pd:46, Ag:47, Cd:48, In:49,
  Sn:50, Sb:51, Te:52, I:53, Xe:54, Cs:55, Ba:56, La:57, Ce:58, Pr:59, Nd:60, Sm:62,
  Eu:63, Gd:64, Tb:65, Dy:66, Ho:67, Er:68, Tm:69, Yb:70, Lu:71, Hf:72, Ta:73, W:74,
  Re:75, Os:76, Ir:77, Pt:78, Au:79, Hg:80, Tl:81, Pb:82, Bi:83, Th:90, Pa:91, U:92,
})

// The midpoint convention is exposed in the rules. Keep the published
// endpoints here and reject close pairs in the dealer, even on hard.
const gestation=(mark:string,lo:number,hi:number,en:string,bs:string,sr:string,hr=bs)=>
  fact('animal',mark,Math.round((lo+hi)/2),en,bs,sr,hr)

export const gestations=[
  gestation('AS',365,365,'Donkey','Magarac','Магарац'),
  gestation('BB',187,187,'Baboon','Pavijan','Павијан'),
  gestation('PB',240,240,'Polar bear','Polarni medvjed','Поларни медвед'),
  gestation('BV',122,122,'Beaver','Dabar','Дабар'),
  gestation('BC',410,410,'Bactrian camel','Dvogrba deva','Двогрба камила'),
  gestation('CT',58,65,'House cat','Domaća mačka','Домаћа мачка'),
  gestation('CH',230,250,'Chimpanzee','Čimpanza','Шимпанза'),
  gestation('CI',110,120,'Chinchilla','Činčila','Чинчила'),
  gestation('CW',279,292,'Cow','Krava','Крава'),
  gestation('DG',58,70,'Dog','Pas','Пас'),
  gestation('EL',645,645,'Asian elephant','Azijski slon','Азијски слон'),
  gestation('FX',52,52,'Red fox','Crvena lisica','Црвена лисица'),
  gestation('GF',420,450,'Giraffe','Žirafa','Жирафа'),
  gestation('GT',145,155,'Goat','Koza','Коза'),
  gestation('GR',257,257,'Gorilla','Gorila','Горила'),
  gestation('GP',68,68,'Guinea pig','Zamorac','Заморац'),
  gestation('HP',225,250,'Hippo','Nilski konj','Нилски коњ'),
  gestation('HR',330,342,'Horse','Konj','Коњ'),
  gestation('LP',92,95,'Leopard','Leopard','Леопард'),
  gestation('LN',108,108,'Lion','Lav','Лав'),
  gestation('LL',330,330,'Llama','Lama','Лама'),
  gestation('MO',240,250,'Moose','Los','Лос'),
  gestation('WM',19,19,'White mouse','Bijeli miš','Бели миш'),
  gestation('PG',112,115,'Pig','Svinja','Свиња'),
  gestation('PU',90,90,'Puma','Puma','Пума'),
  gestation('RB',30,35,'Pet rabbit','Kunić','Кунић'),
  gestation('RC',63,63,'Raccoon','Rakun','Ракун'),
  gestation('RN',450,450,'Black rhino','Crni nosorog','Црни носорог'),
  gestation('SH',144,151,'Sheep','Ovca','Овца'),
  gestation('SQ',30,40,'Grey squirrel','Siva vjeverica','Сива веверица'),
  gestation('TG',105,113,'Tiger','Tigar','Тигар'),
  gestation('WF',60,68,'Wolf','Vuk','Вук'),
]

// Edible portion. An explicit dry/raw label matters for foods that hydrate.
// Use different Atlas IDs even when the same food occurs under two measures.
const foods:readonly [string,number,number,string,string,string,string?][]=[
  // mark, kcal, water g, EN, BS, SR, optional distinct HR
  ['AV',120,80,'Avocado','Avokado','Авокадо'],
  ['BN',82,77,'Ripe banana','Zrela banana','Зрела банана'],
  ['BF',99,72,'Breadfruit','Plod kruhovca','Плод хлебног дрвета'],
  ['CA',35,89,'Carrot','Mrkva','Шаргарепа'],
  ['CL',90,72,'Cassava leaves','List manioke','Лист маниоке'],
  ['CR',140,62,'Cassava root','Korijen manioke','Корен маниоке'],
  ['PN',570,7,'Dry peanuts','Suhi kikiriki','Суви кикирики'],
  ['GV',46,82,'Guava','Guava','Гуава'],
  ['MF',335,12,'White maize flour','Brašno bijelog kukuruza','Брашно белог кукуруза'],
  ['MG',60,83,'Ripe mango','Zreli mango','Зрели манго'],
  ['MS',595,6,'Melon seeds','Sjemenke dinje','Семенке диње'],
  ['OK',35,89,'Okra pods','Bamija','Бамија'],
  ['PP',30,91,'Papaya','Papaja','Папаја'],
  ['PL',25,89,'Pumpkin leaves','List bundeve','Лист бундеве'],
  ['RO',890,0,'Red palm oil','Crveno palmino ulje','Црвено палмино уље'],
  ['SU',375,0,'Sugar','Šećer','Шећер'],
  ['SO',900,0,'Sunflower oil','Suncokretovo ulje','Сунцокретово уље'],
  ['YA',110,69,'Yam','Jam (gomolj)','Јам (кртола)'],
  ['RC',335,12,'Dry white rice','Suha bijela riža','Суви бели пиринач'],
  ['PT',75,78,'Raw potato','Sirov krompir','Сиров кромпир','Sirov krumpir'],
  ['SW',110,69,'Raw sweet potato','Sirovi batat','Сирови батат'],
  ['CP',325,10,'Dried chickpeas','Suhi slanutak','Сува леблебија'],
  ['LN',325,10,'Dried lentils','Suha leća','Суво сочиво'],
  ['SB',405,11,'Dried soybeans','Suha soja','Сува соја'],
  ['CS',560,8,'Cashews','Indijski orah','Индијски орах','Indijski oraščići'],
  ['CO',390,43,'Coconut flesh','Meso kokosa','Месо кокоса'],
  ['PS',575,6,'Pumpkin seeds','Sjemenke bundeve','Семенке бундеве'],
  ['SS',590,4,'Sunflower seeds','Sjemenke suncokreta','Семенке сунцокрета'],
  ['CF',25,92,'Cauliflower','Karfiol','Карфиол','Cvjetača'],
  ['EP',30,90,'Eggplant','Patlidžan','Патлиџан'],
  ['MU',29,90,'Fresh mushrooms','Svježe gljive','Свеже печурке'],
  ['PU',23,93,'Pumpkin','Bundeva','Бундева'],
  ['TM',22,94,'Tomato','Paradajz','Парадајз','Rajčica'],
  ['DT',295,17,'Dried dates','Suhe hurme','Суве урме','Suhe datulje'],
  ['PI',48,87,'Pineapple','Ananas','Ананас'],
  ['WM',22,94,'Watermelon','Lubenica','Лубеница'],
  ['EG',140,75,'Hen’s egg','Kokošije jaje','Кокошје јаје','Kokošje jaje'],
  ['MI',79,85,'Whole cow’s milk','Punomasno mlijeko','Пуномасно млеко'],
  ['GM',84,84,'Goat’s milk','Kozje mlijeko','Козје млеко'],
  ['BU',700,21,'Butter','Maslac','Маслац'],
]
export const energy=foods.map(([mark,kcal,,en,bs,sr,hr])=>fact('food',mark,kcal,en,bs,sr,hr))
export const moisture=foods.filter(([,,g])=>g>0).map(([mark,,g,en,bs,sr,hr])=>
  Object.freeze({...fact('food',mark,g,en,bs,sr,hr),qid:'water-'+mark}))
