import {seedFor,shuffle,type Locale} from './common.ts'
import {lassoView,type LassoRound} from './lasso.ts'

// Private practice only. Each table is a closed set of four families.
// Do not mix these words with the published bank or register this as a plugin.
export const LASSO_WORKSHOP_VERSION='workshop.2'
type Text=[name:string,words:string,explanation:string]
function family(id:string,domain:string,en:Text,bs:Text,hr:Text,sr:Text){
  const local=([name,list,explanation]:Text)=>Object.freeze({
    id,domain,name,words:Object.freeze(list.split(' ')),explanation
  })
  return Object.freeze({en:local(en),bs:local(bs),hr:local(hr),sr:local(sr)})
}

const tables=[
  [
    family('teeth','things',
      ['No biting','comb saw rake fork zipper gear','Look along an edge or around a wheel for a row of teeth.'],
      ['Ne grizu','češalj pila grablje viljuška zatvarač zupčanik','Potraži niz zubaca, čak i na patentnom zatvaraču.'],
      ['Ne grizu','češalj pila grablje vilica zatvarač zupčanik','Potraži niz zubaca, čak i na patentnom zatvaraču.'],
      ['Не гризу','чешаљ тестера грабуље виљушка затварач зупчаник','Потражи низ зубаца, чак и на патентном затварачу.']),
    family('mirror','culture',
      ['Both ways','madam radar kayak noon civic rotor','Read from the last letter to the first. The word stays the same.'],
      ['U oba smjera','radar ratar kajak potop oko neven','Čitaj od zadnjeg slova prema prvom. Riječ ostaje ista.'],
      ['U oba smjera','radar ratar kajak potop oko neven','Čitaj od zadnjeg slova prema prvom. Riječ ostaje ista.'],
      ['У оба смера','радар ратар кајак потоп око невен','Читај од последњег слова ка првом. Реч остаје иста.']),
    family('reel','things',
      ['On a reel','film wire yarn tape thread hose','Pull the loose end and the rest unwinds from a reel.'],
      ['Na kolutu','film žica vuna traka konac crijevo','Povuci slobodni kraj i ostatak se odmotava s koluta.'],
      ['Na kolutu','film žica vuna traka konac crijevo','Povuci slobodni kraj i ostatak se odmotava s koluta.'],
      ['На котуру','филм жица вуна трака конац црево','Повуци слободан крај и остатак се одмотава с котура.']),
    family('pages','culture',
      ['Turn the page','novel atlas diary comic album manual','Picture the paper edition. You can flip through its pages.'],
      ['List po list','roman katalog dnevnik časopis album rječnik','Zamisli papirno izdanje. Svako se može prelistati.'],
      ['List po list','roman katalog dnevnik časopis album rječnik','Zamisli papirnato izdanje. Svako se može prelistati.'],
      ['Лист по лист','роман каталог дневник часопис албум речник','Замисли папирно издање. Свако може да се прелиста.'])
  ],
  [
    family('tail','nature',
      ['Trailing behind','comet kite plane fox peacock lizard','Each can have a tail, even a kite on a string.'],
      ['Šta se vuče?','kometa zmaj avion lisica paun gušter','Svi mogu imati rep, čak i papirni zmaj na uzici.'],
      ['Što se vuče?','komet zmaj avion lisica paun gušter','Svi mogu imati rep, čak i papirnati zmaj na uzici.'],
      ['Шта се вуче?','комета змај авион лисица паун гуштер','Сви могу имати реп, чак и папирни змај на канапу.']),
    family('numeral','culture',
      ['Hidden number','money honest stone lonely bone throne','Find the letters O, N, E side by side in each word.'],
      ['Skriveni broj','trik strina matrica vitrina oštrica tribina','U svakoj se riječi krije isti niz slova — TRI.'],
      ['Skriveni broj','trik strina matrica vitrina oštrica tribina','U svakoj se riječi krije isti niz slova — TRI.'],
      ['Скривени број','трик стрина матрица витрина оштрица трибина','У свакој речи крије се исти низ слова — ТРИ.']),
    family('peel','food',
      ['Under cover','egg potato garlic banana orange almond','Peel away a skin or crack a shell to reach the food inside.'],
      ['Ispod kore','jaje krompir limun banana narandža badem','Oguli koru ili razbij ljusku da dođeš do jestivog dijela.'],
      ['Ispod kore','jaje krumpir limun banana naranča badem','Oguli koru ili razbij ljusku da dođeš do jestivog dijela.'],
      ['Испод коре','јаје кромпир лимун банана орах бадем','Огули кору или разбиј љуску да дођеш до јестивог дела.']),
    family('marks','culture',
      ['On the page','comma colon dash period hyphen ellipsis','These punctuation marks help separate or connect parts of a sentence.'],
      ['U rečenici','tačka zarez upitnik navodnik crta spojnica','Ovim znakovima razdvajamo ili povezujemo dijelove teksta.'],
      ['U rečenici','točka zarez upitnik navodnik crta spojnica','Ovim znakovima razdvajamo ili povezujemo dijelove teksta.'],
      ['У реченици','тачка зарез упитник наводник црта тротачка','Овим знацима раздвајамо или повезујемо делове текста.'])
  ],
  [
    family('pairs','things',
      ['Wear two','boot glove sock slipper earring sandal','Match one for the left side of your body with one for the right.'],
      ['U paru','čizma rukavica čarapa papuča naušnica sandala','Jednu nosiš na lijevoj strani tijela, drugu na desnoj.'],
      ['U paru','čizma rukavica čarapa papuča naušnica sandala','Jednu nosiš na lijevoj strani tijela, drugu na desnoj.'],
      ['У пару','чизма рукавица чарапа папуча минђуша сандала','Једну носиш на левој страни тела, другу на десној.']),
    family('hinges','things',
      ['Swing open','door gate window laptop chest cupboard','One edge stays put while the other swings out on hinges.'],
      ['Na šarkama','vrata kapija prozor laptop sanduk ormar','Jedan rub miruje dok se drugi okreće oko šarki.'],
      ['Na šarkama','vrata kapija prozor laptop kovčeg ormar','Jedan rub miruje dok se drugi okreće oko šarki.'],
      ['На шаркама','врата капија прозор лаптоп сандук ормар','Једна ивица мирује док се друга окреће око шарки.']),
    family('makers','animals',
      ['Animal makers','nest web dam pearl cocoon silk','Think of animal handiwork, from a spider spinning to a beaver building.'],
      ['Djelo životinja','gnijezdo mreža brana biser čahura saće','Ovo stvaraju životinje. Pauk plete mrežu, a dabar gradi branu.'],
      ['Djelo životinja','gnijezdo mreža brana biser čahura saće','Ovo stvaraju životinje. Pauk plete mrežu, a dabar gradi branu.'],
      ['Дело животиња','гнездо мрежа брана бисер чаура саће','Ово стварају животиње. Паук плете мрежу, а дабар гради брану.']),
    family('air','things',
      ['Pump it up','balloon tyre raft ball mattress dinghy','Picture the inflatable versions. Air gives each one its shape.'],
      ['Napuhavanje','balon guma lopta dušek čamac kolut','Zamisli modele na napuhavanje. Zrak im daje oblik.'],
      ['Napuhavanje','balon guma lopta madrac čamac kolut','Zamisli modele na napuhavanje. Zrak im daje oblik.'],
      ['Надувавање','балон гума лопта душек чамац колут','Замисли моделе на надувавање. Ваздух им даје облик.'])
  ]
] as const

/** For editorial checks only. Keep the full pools away from the play surface. */
export function workshopTables(locale:Locale){
  return tables.map(table=>table.map(entry=>entry[locale]))
}

// Each triple partitions six slots. The 15 pairs are distinct, and consecutive
// pairs never touch. A visit returns the two words omitted on the last visit.
const omissions=[
  [5,0],[1,4],[2,3],
  [5,1],[2,0],[3,4],
  [5,2],[3,1],[4,0],
  [5,3],[4,2],[0,1],
  [5,4],[0,3],[1,2]
] as const
function pickFour(words:readonly string[],id:string,locale:Locale,visit:number){
  const cycle=Math.floor(visit/omissions.length)
  const order=(n:number)=>shuffle(words,seedFor(LASSO_WORKSHOP_VERSION,locale,id,n))
  const deck=order(cycle),previous=order(cycle-1)
  const first=omissions[0],last=omissions[omissions.length-1]
  // Repair only the first pair, borrowing from the two spare slots. Leave the
  // final pair untouched so even a cold start needs just one preceding shuffle.
  const avoid=last.map(i=>previous[i])
  for(const i of first){
    if(!avoid.includes(deck[i]))continue
    const j=deck.findIndex((word,k)=>!first.some(n=>n===k)&&!last.some(n=>n===k)&&!avoid.includes(word))
    ;[deck[i],deck[j]]=[deck[j],deck[i]]
  }
  const [a,b]=omissions[visit-cycle*omissions.length]
  return deck.filter((_,i)=>i!==a&&i!==b)
}

export function generateLassoWorkshop(seed:number,locale:Locale,calm=false):LassoRound{
  if(!Number.isSafeInteger(seed)||!['en','bs','hr','sr'].includes(locale)||typeof calm!=='boolean')
    throw new RangeError('Unknown workshop board')
  const salt=seedFor(LASSO_WORKSHOP_VERSION,seed,locale)
  const index=((seed%tables.length)+tables.length)%tables.length
  const chosen=shuffle(workshopTables(locale)[index],seedFor(salt,'groups'))
  const visit=Math.floor(seed/tables.length)
  const cells=chosen.flatMap((entry,group)=>pickFour(entry.words,entry.id,locale,visit)
    .map(word=>({word,group})))
  const lines=[[0,1,2,3],[0,4,8,12]].flatMap((line,i)=>[0,1,2,3].map(n=>line.map(k=>k+n*(i?1:4))))
  lines.push([0,5,10,15],[3,6,9,12])
  let laid=shuffle(cells,seedFor(salt,'layout',0))
  for(let attempt=1;lines.some(line=>line.every(k=>laid[k].group===laid[line[0]].group));attempt++){
    if(attempt===40){
      laid=[0,4,8,12,5,9,13,1,14,2,6,10,11,15,3,7].map(i=>cells[i])
      break
    }
    laid=shuffle(cells,seedFor(salt,'layout',attempt))
  }
  const groups=chosen.map(({id,name},g)=>Object.freeze({id,name,
    members:Object.freeze(laid.flatMap((cell,i)=>cell.group===g?[i]:[]))}))
  return Object.freeze({seed,locale,version:LASSO_WORKSHOP_VERSION,mode:'endless',difficulty:'medium',
    timed:!calm,words:Object.freeze(laid.map(({word})=>word[0].toUpperCase()+word.slice(1))),
    groups:Object.freeze(groups)})
}

export function workshopExplanation(round:LassoRound,pulls:readonly (readonly number[])[],groupIndex:number){
  if(round.version!==LASSO_WORKSHOP_VERSION||round.mode!=='endless'||
    !lassoView(round,pulls)?.bundled.includes(groupIndex))return undefined
  return workshopTables(round.locale).flat().find(entry=>entry.id===round.groups[groupIndex].id)?.explanation
}
