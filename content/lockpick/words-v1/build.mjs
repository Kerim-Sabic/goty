// Lockpick words-1 banks. Hand-curated sources in <locale>.txt, built into words.json.
//
//   node content/lockpick/words-v1/build.mjs            writes words.json
//   node content/lockpick/words-v1/build.mjs --check    fails if words.json is stale
//   node content/lockpick/words-v1/build.mjs --lint en  checks one source and prints counts
//
// Source format, one word per line, '#' starts a comment:
//   [answer5] [answer4]   words a vault may hide (5 or 4 dials)
//   [guess5]  [guess4]    real everyday words that are never answers but are good to try
//   [proper] [offensive] [inflected] [regional] [challenging]
//                         classified words, 4 or 5 dials, never answers
// A word appears once per locale. bs and hr are Latin, lj nj dž are one dial each.
// sr is authored and stored in Cyrillic, one character per dial.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

export const VERSION='2027-01-01.1'
export const LOCALES=['en','bs','hr','sr']
const LATIN='a b c č ć d dž đ e f g h i j k l lj m n nj o p r s š t u v z ž'.split(' ')
const CYRILLIC='а б ц ч ћ д џ ђ е ф г х и ј к л љ м н њ о п р с ш т у в з ж'.split(' ')
export const alphabets={en:'abcdefghijklmnopqrstuvwxyz'.split(''),bs:LATIN,hr:LATIN,sr:CYRILLIC}
export const SECTIONS=['answer5','answer4','guess5','guess4','proper','offensive','inflected','regional','challenging']
export const CLASSES=SECTIONS.slice(4)
const MIN={answer5:200,answer4:80}

export function tokens(locale,word){
 if(locale!=='bs'&&locale!=='hr')return [...word]
 const out=[]
 for(let i=0;i<word.length;i++){
  const two=word.slice(i,i+2)
  if(two==='lj'||two==='nj'||two==='dž'){out.push(two);i++}
  else out.push(word[i])
 }
 return out
}
const byCode=(a,b)=>a<b?-1:a>b?1:0

export function parse(locale,text){
 const out=Object.fromEntries(SECTIONS.map(s=>[s,[]])),errors=[],where=new Map()
 let section=null
 text.split(/\r?\n/).forEach((raw,n)=>{
  const line=raw.replace(/#.*/,'').trim()
  if(!line)return
  const head=/^\[([a-z0-9]+)\]$/.exec(line)
  if(head){
   if(!SECTIONS.includes(head[1]))errors.push(`${locale}:${n+1} unknown section [${head[1]}]`)
   section=head[1];return
  }
  if(!section){errors.push(`${locale}:${n+1} word before any section`);return}
  for(const word of line.split(/\s+/)){
   const t=tokens(locale,word),at=`${locale}:${n+1} ${word}`
   if(word!==word.toLowerCase()||word!==word.normalize('NFC'))errors.push(at+': not lower-case NFC')
   else if(t.some(x=>!alphabets[locale].includes(x)))errors.push(at+': letter outside the '+locale+' alphabet')
   else if(section.endsWith('5')&&t.length!==5||section.endsWith('4')&&t.length!==4||t.length!==4&&t.length!==5)
    errors.push(at+': '+t.length+' dials in ['+section+']')
   else if(where.has(word))errors.push(at+': also in ['+where.get(word)+']')
   else{where.set(word,section);out[section].push(word)}
  }
 })
 return {lists:out,errors}
}

/** Difficulty without a solver: how common the letters are, repeats, and how many
 * known words differ from it on one dial (a crowded family like _ight takes longer). */
function tiers(locale,answers,known){
 const letters=alphabets[locale],count=new Map(letters.map(l=>[l,0]))
 for(const w of answers)for(const t of tokens(locale,w))count.set(t,count.get(t)+1)
 const order=[...letters].sort((a,b)=>count.get(b)-count.get(a)||letters.indexOf(a)-letters.indexOf(b))
 const split=known.map(w=>tokens(locale,w))
 const cost=w=>{
  const t=tokens(locale,w)
  const near=split.filter(k=>k.length===t.length&&k.filter((x,i)=>x!==t[i]).length===1).length
  return t.reduce((s,x)=>s+order.indexOf(x),0)+20*(t.length-new Set(t).size)+12*near
 }
 const ranked=[...answers].map(w=>[cost(w),w]).sort((a,b)=>a[0]-b[0]||byCode(a[1],b[1])).map(x=>x[1])
 const third=Math.floor(ranked.length/3)
 return {easy:ranked.slice(0,third).sort(byCode),medium:ranked.slice(third,ranked.length-third).sort(byCode),
  hard:ranked.slice(ranked.length-third).sort(byCode)}
}

const here=name=>fileURLToPath(new URL('./'+name,import.meta.url))
export function read(locale){return parse(locale,readFileSync(here(locale+'.txt'),'utf8'))}

export function build(){
 const out={version:VERSION,edition:'words-1',locales:{}},errors=[]
 for(const locale of LOCALES){
  const {lists,errors:e}=read(locale)
  errors.push(...e)
  for(const [s,n] of Object.entries(MIN))if(lists[s].length<n)errors.push(`${locale}: [${s}] has ${lists[s].length}, needs ${n}`)
  const known5=[...lists.answer5,...lists.guess5],known4=[...lists.answer4,...lists.guess4]
  out.locales[locale]={
   answers:{5:tiers(locale,lists.answer5,known5),4:tiers(locale,lists.answer4,known4)},
   guesses:{5:[...lists.guess5].sort(byCode),4:[...lists.guess4].sort(byCode)},
   classes:Object.fromEntries(CLASSES.map(c=>[c,[...lists[c]].sort(byCode)]))}
 }
 if(errors.length)throw Error(errors.join('\n'))
 return out
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const arg=process.argv.indexOf('--lint')
 if(arg>0){
  const locale=process.argv[arg+1]
  if(!LOCALES.includes(locale))throw Error('--lint en|bs|hr|sr')
  const {lists,errors}=read(locale)
  for(const e of errors)console.log('ERROR',e)
  console.log(locale,Object.entries(lists).map(([s,l])=>s+'='+l.length).join(' '))
  process.exitCode=errors.length?1:0
 }else{
  const text=JSON.stringify(build(),null,1)+'\n',file=here('words.json')
  if(process.argv.includes('--check')){
   if(!existsSync(file)||readFileSync(file,'utf8')!==text)throw Error('words.json is stale: run node content/lockpick/words-v1/build.mjs')
   console.log('words.json matches the sources')
  }else{
   writeFileSync(file,text)
   for(const [l,v] of Object.entries(JSON.parse(text).locales))
    console.log(l,'answers5',Object.values(v.answers[5]).flat().length,'answers4',Object.values(v.answers[4]).flat().length,
     'guesses',v.guesses[5].length+'+'+v.guesses[4].length,'classified',Object.values(v.classes).flat().length)
  }
 }
}
