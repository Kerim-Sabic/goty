// Oddsea (legacy one-question edition): how the live matcher treats list names typed in another
// grammatical form. Offline, deterministic, no browser.
//   node --no-warnings tests/nobody-forms-study.mjs
// For each list and language, the forms packages/game-core/nobodyForms.ts derives
// from each answer's own name in that language are sent to matchNobody (what the
// shipped game does) and to resolveNobody (the new pre-commit step). Truth is the
// answer the form came from. People lists are left out: their prompts ask "who".
import prompts from '../content/nobody/prompts.json' with {type:'json'}
import {matchNobody,reviewedRoster} from '../packages/game-core/nobody.ts'
import {nobodyFormsOf,resolveNobody} from '../packages/game-core/nobodyForms.ts'

const kind=(locale,form,name)=>{
 if(locale==='en')return /^(the|an?)[a-z]/.test(form)&&!/(s|es|ves|ies)$/.test(form)?'article':'plural'
 if(form.endsWith('oj')||form.endsWith('iji'))return 'dative'
 if(form.endsWith('om')||form.endsWith('og'))return 'instrumental/adjective'
 if(form.endsWith('u'))return 'accusative'
 if(form.endsWith('e'))return 'genitive/plural'
 return 'masculine -a/-i'
}
const report={}
for(const locale of ['en','bs','hr','sr']){
 const by={},wrong=[],choose=[]
 for(const p of prompts)for(const a of reviewedRoster(p.id,locale,'')){
   for(const form of new Set(nobodyFormsOf(p.id,locale,a[locale]))){
     const k=kind(locale,form,a[locale]),row=by[k]??={forms:0,shippedRight:0,shippedWrong:0,shippedRejected:0,newRight:0,newChoice:0,newWrong:0,newRejected:0}
     row.forms++
     const m=matchNobody(p.id,form,locale)
     if(!m)row.shippedRejected++
     else if(m.qid===a.qid)row.shippedRight++
     else{row.shippedWrong++;wrong.push(p.id+': '+form+' ('+a[locale]+') credited as '+m.qid)}
     const r=resolveNobody(p.id,form,locale)
     if(r.kind==='reject')row.newRejected++
     else if(r.kind==='accept')(m.qid===a.qid?row.newRight++:row.newWrong++)
     else if(r.kind==='form')(r.options[0].qid===a.qid?row.newRight++:row.newWrong++)
     else if(r.options.some(o=>o.qid===a.qid)){row.newChoice++;choose.push(p.id+': '+form+' -> '+r.options.map(o=>o.name).join(' | '))}
     else row.newWrong++
   }
 }
 const total=Object.values(by).reduce((t,r)=>{for(const k in r)t[k]=(t[k]??0)+r[k];return t},{})
 report[locale]={total,by,shippedWrong:wrong.slice(0,12),choices:choose.slice(0,12)}
}
console.log(JSON.stringify(report,null,1))
