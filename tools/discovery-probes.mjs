// An independent set of synthetic guesses. These labels describe test intent.
// Nothing in the game imports these phrases or gets points for matching them.
import fixture from '../tests/discovery-probes.json' with {type:'json'}
import {discoveryBank,discoveryMatch,discoveryOffer} from '../packages/game-core/rare.ts'
import {isField} from '../packages/game-core/fieldLexicon.ts'

const locales=['en','bs','hr','sr']
const prompts=new Set(discoveryBank.map(p=>p.id))

// Retain the original counts separately for comparison with the exploratory run.
// Flag disagreements across locales ignoring case and canonical composition.
// Within a locale, preserve both case and accents when checking duplicates.
export function probes(){
 const all=[],labels=new Map(),duplicates=[],disputed=[],unique=[]
 const add=(prompt,locale,label,text)=>{
  if(!prompts.has(prompt)||!locales.includes(locale)||!['candidate','control'].includes(label)||
      typeof text!=='string'||text.length>64||!text.trim()||text!==text.trim())throw Error('Invalid probe')
  const key=prompt+'/'+text.normalize('NFC').toLowerCase()
  const row={prompt,locale,label,text,key}
  if(!labels.has(key))labels.set(key,new Set())
  labels.get(key).add(label)
  all.push(row)
 }
 for(const [prompt,locale,label,list] of fixture.groups)
  for(const text of list)add(prompt,locale,label,text)
 for(const prompt of fixture.prompts)for(const locale of locales)
  for(const text of fixture.short)add(prompt,locale,'control',text)
 const seen=new Set()
 for(const row of all){
  const k=row.locale+'/'+row.prompt+'/'+row.text.normalize('NFC')
  if(labels.get(row.key).size!==1)disputed.push(row)
  else if(seen.has(k))duplicates.push(row)
  else {unique.push(row);seen.add(k)}
 }
 return {all,unique,duplicates,disputed}
}

function blank(){
 return {accepted:0,offered:0,unlisted:0,controlAccepted:0,controlOffered:0,controlRejected:0}
}

export function measure(variant){
 if(variant!==undefined&&!isField(variant))throw Error('Unknown vocabulary')
 const {all,unique,duplicates,disputed}=probes()
 const clean=new Set(unique),original=blank(),total=blank(),byLocale={},byPrompt={}
 const diagnostics=[]
 for(const row of all){
  const {prompt,locale,label,text}=row
  const hit=discoveryMatch(prompt,text,locale,variant)
  const offer=discoveryOffer(prompt,text,locale,variant)
  if(!!hit!==(offer.kind==='accept'))throw Error('Scorer and offer disagree on '+row.key)
  const confirm=offer.kind==='form'||offer.kind==='choose'
  const outcome=label==='candidate'?(hit?'accepted':confirm?'offered':'unlisted'):
    hit?'controlAccepted':confirm?'controlOffered':'controlRejected'
  original[outcome]++
  if(!clean.has(row))continue
  total[outcome]++
  byLocale[locale]??=blank()
  byPrompt[prompt]??=blank()
  byLocale[locale][outcome]++
  byPrompt[prompt][outcome]++
  if(outcome!=='accepted'&&outcome!=='controlRejected')
   diagnostics.push({prompt,locale,text,outcome,ids:hit?[hit.qid]:confirm?offer.options.map(a=>a.qid):[]})
 }
 return {vocabulary:variant??'shared',original,total,byLocale,byPrompt,diagnostics,duplicates,disputed}
}

if(import.meta.main){
 const args=process.argv.slice(2)
 if(args.length>1||args.length&&!['--json','--gaps'].includes(args[0]))throw Error('Use --json or --gaps')
 const reports=[undefined,'field-1','field-2','field-3'].map(measure)
 if(args[0]==='--json')console.log(JSON.stringify(reports))
 else if(args[0]==='--gaps'){
  for(const d of reports.at(-1).diagnostics)console.log(d.prompt,d.locale,d.outcome,d.text,d.ids.join(','))
 }else{
  console.log('Synthetic guesses after excluding duplicate and contradictory labels')
  console.table(Object.fromEntries(reports.map(r=>[r.vocabulary,r.total])))
  console.log('Current regional Endless')
  console.table(reports.at(-1).byLocale)
  console.log('Rows for separate review',reports.at(-1).disputed.length,'duplicates',reports.at(-1).duplicates.length)
 }
}
