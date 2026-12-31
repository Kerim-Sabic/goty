// Compile only public approved names and their active intervals. Reviewer,
// dispute and rejected strings stay out of both the client and the public API.
import {readFile,writeFile} from 'node:fs/promises'
import {buildPromptIndex,validateApprovalsDoc,validateAppendOnly} from './calendar.mjs'
import {reviewedRoster} from '../packages/game-core/nobody.ts'
const read=async path=>JSON.parse(await readFile(path,'utf8'))
const ledger=await read('content/calendar/approvals.json')
const doc=process.argv[2]?await read(process.argv[2]):ledger
const bank=await read('content/nobody/prompts.json')
const check=validateApprovalsDoc(doc,{promptIndex:buildPromptIndex(bank)})
if(!check.valid&&check.errors?.length)throw Error(check.errors.join(', '))
if(process.argv[2]){
 const change=validateAppendOnly(ledger,doc)
 if(change.errors?.length||change===false)throw Error('Approval history cannot be rewritten')
}
const result=doc.entries.filter(e=>e.action==='approve_alias'||e.action==='approve_new').map(e=>({
 prompt:e.prompt,locale:e.locale,text:e.text,qid:e.targetQid,from:e.effectiveFromUtc,
 until:doc.entries.find(x=>x.action==='revoke'&&x.supersedesId===e.id)?.effectiveFromUtc,
 names:e.action==='approve_new'?e.names:undefined,prior:e.action==='approve_new'?e.prior??.5:undefined,
}))
for(const p of bank)for(const d of new Set(result.filter(r=>r.prompt===p.id).flatMap(r=>[r.from,r.until].filter(Boolean))))for(const lang of ['en','bs','hr','sr'])reviewedRoster(p.id,lang,d,result)
await writeFile('content/nobody/rulings.json',JSON.stringify(result,null,2)+'\n')
console.log('Compiled',result.length,'approved names')
