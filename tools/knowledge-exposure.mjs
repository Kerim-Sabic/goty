// Offline, per-locale membership and five-year selection audit.
import {dailySeed,utcDate,seedFor} from '../packages/game-core/common.ts'
import {discoveryBank,discoveryIds,spacedDiscovery,discoveryPanel,decide} from '../packages/game-core/rare.ts'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const pct=(n,d)=>Math.round(10000*n/d)/100
const range=n=>Array.from({length:n},(_,i)=>i)

export function knowledgeExposure(){
 const days=range(1826).map(i=>utcDate(Date.UTC(2027,0,1+i)))
 const groups=new Map(discoveryBank.map(c=>[c.id,c]))
 const result={}
 for(const locale of ['en','bs','hr','sr']){
  const history=[],familyHistory=[],cards=new Set(),recent=[],seen=new Set()
  let repeat=0,familyRepeat=0,skips=0,sameDay=0,accepted=0,miss=0,corpus=0
  const quality={}
  for(const day of days){
   const seed=dailySeed('nobody',day)
   const ids=discoveryIds({seed,mode:'daily',day,difficulty:'medium',locale})
   const families=ids.map(id=>groups.get(id).family)
   const answers=ids.flatMap(id=>groups.get(id).answers.map(a=>a.qid))
   if(new Set(answers).size!==answers.length||new Set(families).size!==ids.length)sameDay++
   repeat+=ids.filter(id=>history.flat().includes(id)).length
   familyRepeat+=families.filter(id=>familyHistory.flat().includes(id)).length
   history.push(ids);familyHistory.push(families)
   ids.forEach(id=>cards.add(id))
   if(history.length>7){history.shift();familyHistory.shift()}
  }
  for(let i=0;i<2000;i++){
   const seed=seedFor('discovery-visits',locale,i),d={mode:'endless',difficulty:'easy',locale}
   const raw=discoveryIds({...d,seed})[0]
   const id=discoveryIds({...d,seed:spacedDiscovery(seed,'easy',locale,recent)})[0]
   if(recent.includes(id))skips++
   seen.add(raw);recent.unshift(id);recent.length=Math.min(recent.length,20)
  }
  for(const c of discoveryBank){
   const choices=discoveryPanel({locale,ids:[c.id]},0).picks
   const low=100-choices.at(-1).hands,high=100-choices[0].hands
   const bands=choices.reduce((a,p)=>{
     const b=Math.floor((100-p.hands)/10)
     a[b]=(a[b]??0)+1
     return a
   },{})
   const entropy=Object.values(bands).reduce((n,count)=>{
    const p=count/choices.length
    return n-p*Math.log2(p)
   },0)
   quality[c.id]={scoreBands:bands,bandEntropy:+entropy.toFixed(2),
      aliases:c.answers.reduce((n,x)=>n+(x.aliases?.length??0),0),
      forms:c.answers.reduce((n,x)=>n+(x.forms?.length??0),0),
      regional:c.answers.filter(x=>x.regional?.[locale]!=null).length,answers:choices.length,range:[low,high],scores:new Set(choices.map(p=>p.hands)).size,
      notes:c.answers.filter(x=>x.note?.[locale]).length,family:c.family,tier:c.tier}
   for(const x of c.answers){
    corpus++
    const r=decide(c.id,x[locale],locale)
    if(r.confidence==='verified'&&r.options[0]?.qid===x.qid)accepted++
    else miss++
   }
  }
  result[locale]={canonical:corpus,accepted,miss,easyPrompts:seen.size,within20:skips,days:days.length,dailyCards:cards.size,sameDay,
    sevenDayRepeat:pct(repeat,days.length*5),sevenDayFamily:pct(familyRepeat,days.length*5),quality}
 }
 return result
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify(knowledgeExposure(),null,2))
}
