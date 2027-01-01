// Offline only. Compare two explicit schedules, including a proposed rollback.
// No environment is read or written. Use a copy of the current host value.
import {pathToFileURL} from 'node:url'
import {dailySeed,utcDate} from '../packages/game-core/common.ts'
import {dailyRevisionOn,startedDailyEntries,parseDailySchedule} from '../packages/game-core/dailyRevision.ts'
import {registry,deal} from '../server/registry.ts'
import {nobodyPanel} from '../packages/game-core/nobody.ts'

const schedule=value=>value==='off'?[]:parseDailySchedule(value)
export function inspectChange({current,proposed,preview,locale='en'},now=Date.now()){
 if(!Number.isSafeInteger(now)||now<0||!Number.isFinite(new Date(now).getTime()))throw Error('Invalid clock')
 if(!['en','bs','hr','sr'].includes(locale))throw Error('Invalid locale')
 const from=schedule(current),to=schedule(proposed)
 const conflicts=startedDailyEntries(to,from,now)
 for(const entry of [...from,...to]){
  if(!registry.nobody.dailyRevs?.includes(entry.rev))throw Error('Missing registry entry')
 }
 const end=to.at(-1)?.until
 const report={ok:!conflicts.length,utc:utcDate(now),conflicts,proposed:to,
  fallback:end?{on:end,edition:'legacy'}:{edition:'legacy'}}
 if(preview!==undefined){
  const dailyRev=dailyRevisionOn(to,'nobody',preview)
  const d={game:'nobody',kind:'daily',day:preview,seed:dailySeed('nobody',preview),locale,dailyRev,
   difficulty:'medium',mode:'daily',variant:null}
  const r=deal(registry.nobody,d,{locale,counts:{},cutoffMs:Date.parse(preview+'T00:00:00Z')})
  report.preview={day:preview,revision:dailyRev??'legacy',locale,questions:
    r.ids.map((id,i)=>({id,text:nobodyPanel(r,i).question}))}
 }
 return report
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  const args=process.argv.slice(2),input={}
  while(args.length){
   const key=args.shift()
   if(!['--current','--proposed','--preview','--locale'].includes(key)||Object.hasOwn(input,key.slice(2))||!args.length)throw Error('arguments')
   input[key.slice(2)]=args.shift()
  }
  const report=inspectChange(input)
  console.log(JSON.stringify(report,null,2))
  if(!report.ok)process.exitCode=1
 }catch{
  console.error('Invalid or missing input. Use --current off --proposed almanac-1@YYYY-MM-DD/YYYY-MM-DD [--preview YYYY-MM-DD --locale en]')
  process.exitCode=2
 }
}
