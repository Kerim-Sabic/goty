// Lockpick answer pools. Hand-picked everyday words, written for this game.
//
//   node content/lockpick/build.mjs          writes words.json
//   node content/lockpick/build.mjs --check  fails if words.json is stale
//
// Every answer fills exactly five dials. In Bosnian, Croatian and Serbian the
// letters lj, nj and dž are one dial each, so "knjiga" is k-nj-i-g-a.
// Serbian is authored in Latin here and stored in Cyrillic, where those three
// letters are single characters anyway (књига).
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

export const VERSION='2026-12-31.1'
const LATIN='a b c č ć d dž đ e f g h i j k l lj m n nj o p r s š t u v z ž'.split(' ')
const CYRILLIC='а б ц ч ћ д џ ђ е ф г х и ј к л љ м н њ о п р с ш т у в з ж'.split(' ')
export const alphabets={en:'abcdefghijklmnopqrstuvwxyz'.split(''),bs:LATIN,hr:LATIN,sr:CYRILLIC}

const source={
en:`
bread chair cloud dream earth field flame grape heart house
lemon light money mouse music night ocean paint party piano
plant river smile snake stone storm table tiger train water
world beach horse lunch magic north plane shirt sugar crown
brush candy coast dance glove honey maple pearl sheep spoon
steam toast wheat white brown green royal queen lucky shiny
windy sunny snowy fairy giant pilot nurse baker actor clown
camel eagle otter panda zebra whale shark snail sloth goose
raven mango peach olive onion melon berry pizza pasta salad
cream flour spice juice jelly judge jewel knife quilt quiet
quick vault waltz wagon yacht young fuzzy dizzy puppy daisy
tulip lilac cabin tower torch badge medal prize trail shore
cliff creek ridge grove bloom petal acorn robot comet orbit
laser radio video phone clock watch alarm couch shelf towel
broom plate glass arrow sword flute banjo cello latch hinge`,

// Bosnian: ijekavian, with the everyday words of Bosnian towns and kitchens.
bs:`
sunce zemlja vatra oblak magla oluja talas potok okean obala
plaža kamen trava grana hrast bukva breza javor palma gljiva
behar mačka krava kokoš patka guska jelen ptica vrana golub
labud galeb pčela zmija šaran štuka dabar vidra tigar zebra
vrata ormar lampa tavan bašta kamin kvaka fioka tepih ćilim
slika tanjir lonac šerpa flaša korpa kofer brava lokot bunar
česma klupa lopta kocka lutka balon čekić ekser šaraf cigla
dugme džezva ibrik kazan sofra sahat čorba kolač torta šećer
biber burek ćevap somun kahva mrkva kupus tikva šljiva višnja
limun badem hurma halva lokum ručak užina kakao kifla sarma
ajvar gulaš knjiga škola papir torba tabla kreda pismo riječ
slovo račun priča bajka radio bubanj truba frula zvono ritam
majka momak princ junak vitez pekar kuhar ljekar zubar pilot
vozač ribar lovac kovač pisac čuvar lopov gusar seljak igrač
jaran cesta ulica sokak pošta banka hotel muzej toranj dućan
hamam avion čamac jedro veslo sidro mreža zlato novac marka
blago kruna biser rubin safir oklop koplje pehar čelik bakar
glava jezik trbuh šešir kaput jakna suknja čizma pamuk svila
ljubav sreća snaga pamet znanje tajna šifra ideja merak jutro
podne ponoć sabah akšam minut petak jesen crven zelen bijel
veseo topao bogat šaren lijep`,

// Croatian: ijekavian standard, with the coast and the Croatian kitchen.
hr:`
sunce zemlja vatra oblak magla oluja potok ocean obala plaža
kamen špilja uvala zaljev trava grana hrast bukva breza javor
palma gljiva lovor mačka krava svinja kokoš patka guska jelen
vepar ptica vrana golub labud galeb pčela zmija šaran štuka
dabar vidra tigar zebra lignja dagnja vrata ormar lampa tavan
kamin kvaka zasun tepih slika žlica tanjur lonac brava lokot
bunar klupa lopta kocka lutka balon čekić čavao vijak cigla
tipka kolač torta šećer papar pršut šunka mrkva kupus tikva
cikla šljiva višnja limun badem ručak užina obrok kakao kifla
perec sarma ajvar gulaš rižot vrhnje menta kopar knjiga škola
papir torba ploča kreda pismo riječ slovo račun priča bajka
radio bubanj truba frula zvono ritam majka momak princ junak
vitez pekar kuhar zubar pilot vozač ribar lovac kovač pisac
čuvar lopov gusar seljak sudac igrač cesta ulica pošta banka
hotel muzej toranj vrtić avion čamac barka jedro veslo sidro
mreža zlato novac blago kruna biser rubin safir žezlo oklop
koplje pehar čelik bakar glava jezik trbuh šešir kaput jakna
hlače suknja čizma remen pamuk svila ljubav sreća snaga pamet
znanje tajna šifra ideja jutro večer podne ponoć petak jesen
utrka crven zelen bijel veseo topao bogat šaren lijep`,

// Serbian: ekavian. Written in Latin here, stored and shown in Cyrillic.
sr:`
sunce zemlja vatra vetar oblak mesec magla oluja talas potok
okean obala plaža pesak kamen stena trava grana koren hrast
bukva breza javor palma gljiva mačka krava svinja kokoš petao
patka guska jelen vepar ptica vrana golub labud galeb pčela
zmija šaran štuka dabar vidra tigar zebra vrata ormar lampa
tavan bašta kamin kvaka fioka tepih ćilim slika sveća tanjir
lonac tiganj šerpa flaša korpa kofer brava lokot bunar česma
klupa lopta kocka lutka balon čekić ekser šaraf cigla dugme
mleko čorba kolač torta šećer biber burek ćevap šunka pasulj
kupus tikva šljiva višnja limun badem ručak užina kakao testo
kifla sarma ajvar gulaš knjiga škola papir torba tabla kreda
pismo slovo račun pesma priča bajka radio bubanj truba frula
gusle zvono ritam majka čovek dečak momak princ junak vitez
pekar kuvar lekar zubar pilot vozač ribar lovac kovač pisac
pevač čuvar lopov gusar seljak igrač ulica pošta banka hotel
muzej toranj zamak avion čamac jedro veslo sidro mreža zlato
novac dinar blago kruna biser rubin safir žezlo oklop koplje
pehar čelik bakar glava jezik šešir kaput jakna suknja čizma
pamuk svila ljubav sreća snaga pamet znanje tajna šifra ideja
jutro podne ponoć minut sreda petak jesen crven zelen veseo
topao bogat šaren`}

/** Split a Latin word into dials: lj, nj and dž are single letters. */
export function latinTokens(word){
 const out=[]
 for(let i=0;i<word.length;i++){
  const two=word.slice(i,i+2)
  if(two==='lj'||two==='nj'||two==='dž'){out.push(two);i++}
  else out.push(word[i])
 }
 return out
}
const tokens=(locale,word)=>locale==='en'?[...word]:locale==='sr'?[...word]:latinTokens(word)
const cyrillic=word=>latinTokens(word).map(t=>CYRILLIC[LATIN.indexOf(t)]).join('')
// Code unit order, the same in every engine. Never use localeCompare here.
const byCode=(a,b)=>a<b?-1:a>b?1:0

/** Easy words use the letters this pool uses most and repeat none of them.
 * Whole numbers only, so every engine sorts the tiers the same way. */
function tiers(locale,list){
 const letters=alphabets[locale],count=new Map(letters.map(l=>[l,0]))
 for(const word of list)for(const t of tokens(locale,word))count.set(t,count.get(t)+1)
 const order=[...letters].sort((a,b)=>count.get(b)-count.get(a)||letters.indexOf(a)-letters.indexOf(b))
 const cost=word=>{
  const t=tokens(locale,word)
  return t.reduce((sum,x)=>sum+order.indexOf(x),0)+20*(t.length-new Set(t).size)
 }
 const ranked=[...list].sort((a,b)=>cost(a)-cost(b)||byCode(a,b))
 const third=Math.floor(list.length/3)
 return {easy:ranked.slice(0,third).sort(byCode),
  medium:ranked.slice(third,list.length-third).sort(byCode),
  hard:ranked.slice(list.length-third).sort(byCode)}
}

export function build(){
 const out={version:VERSION}
 for(const [locale,text] of Object.entries(source)){
  let list=text.trim().split(/\s+/)
  if(locale==='sr')list=list.map(cyrillic)
  const seen=new Set()
  for(const word of list){
   const t=tokens(locale,word)
   if(word!==word.toLowerCase()||word!==word.normalize('NFC'))throw Error(locale+' '+word+': not plain lower case')
   if(t.length!==5)throw Error(locale+' '+word+': '+t.length+' dials')
   if(t.some(x=>!alphabets[locale].includes(x)))throw Error(locale+' '+word+': letter outside the alphabet')
   if(seen.has(word))throw Error(locale+' '+word+': listed twice')
   seen.add(word)
  }
  if(list.length<90)throw Error(locale+': only '+list.length+' answers')
  out[locale]=tiers(locale,list)
 }
 return out
}

const file=fileURLToPath(new URL('./words.json',import.meta.url))
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const text=JSON.stringify(build(),null,1)+'\n'
 if(process.argv.includes('--check')){
  if(readFileSync(file,'utf8')!==text)throw Error('words.json is stale: run node content/lockpick/build.mjs')
  console.log('words.json matches build.mjs')
 }else{
  writeFileSync(file,text)
  const made=JSON.parse(text)
  for(const locale of Object.keys(source))console.log(locale,Object.values(made[locale]).map(t=>t.length).join(' + '),'=',Object.values(made[locale]).flat().length)
 }
}
