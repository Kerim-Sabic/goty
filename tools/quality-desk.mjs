// A local viewer for the register. No external resources, cookies or network.
import {readFileSync} from 'node:fs'

export function renderDesk({head,rows}, columns, review){
 const data=JSON.stringify({head,rows,columns,review}).replaceAll('<','\\u003c')
 // Share Studio's guarded CSV dialect and spreadsheet import code.
 const csv=readFileSync(new URL('./studio-core.mjs',import.meta.url),'utf8')
   .split('// ── Ruler study')[0].replace(/^export /gm,'')
 return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Witlands · Review register</title>
<style>
:root{color-scheme:light;--deep:#112942;--teal:#087264;--line:#d3dfe3;--soft:#eff5f5;--gold:#ffe3a0}
*{box-sizing:border-box}body{margin:0;color:var(--deep);background:#f2f6f6;font:15px/1.48 system-ui,sans-serif}
header{display:flex;gap:24px;align-items:center;flex-wrap:wrap;background:var(--deep);color:white;padding:22px max(20px,4vw)}
header strong{letter-spacing:.15em;color:var(--gold);font-size:12px}h1,h2,p{margin:0}h1{font-size:26px}h2{font-size:22px;line-height:1.2;margin:5px 0 10px}
header div:first-child{flex:1}header code{color:#b9d6da}button,input,select,textarea,.file{font:inherit;color:inherit}
button,.file,input,select,textarea{background:white;border:1px solid #a5bbc4;border-radius:9px;min-height:44px;padding:9px 13px}
button,.file{font-weight:650;cursor:pointer}button:disabled{opacity:.4;cursor:default}button:hover:not(:disabled),.file:hover{box-shadow:inset 0 0 0 2px #178676}
:focus-visible,.file:focus-within{outline:3px solid #e18600;outline-offset:2px}header button{color:var(--deep);background:var(--gold);border:0}
.file{background:#234664;color:white;display:inline-flex;align-items:center}.file input{position:absolute;clip-path:inset(50%);width:1px;height:1px;min-height:0;padding:0}
main{max-width:1650px;margin:auto;padding:18px max(18px,4vw)}nav,.tools,.pager{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
nav{margin:2px 0 12px}nav button[aria-pressed=true]{background:var(--teal);color:white;border-color:var(--teal)}
.tools{margin-bottom:16px}.tools input{flex:1;min-width:165px}select{max-width:100%}#message{margin-left:auto;color:#305269;font-size:14px}
.grid{display:grid;grid-template-columns:minmax(280px,1fr) minmax(355px,1.55fr);gap:15px}
aside,article{min-width:0;background:white;border:1px solid var(--line);border-radius:15px;overflow:hidden}
article{padding:24px;overflow-wrap:anywhere;align-self:start}#list{max-height:66vh;overflow:auto;padding:5px}
#list button{width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);line-height:1.3;border-radius:7px;padding:12px 14px;overflow-wrap:anywhere}
#list button[aria-current=true]{background:#def2ee;box-shadow:inset 4px 0 var(--teal)}#list button:focus-visible{outline-offset:-3px}
small{display:block;font-size:12px;font-weight:600;color:#486477;margin-bottom:3px}small strong{color:#005848}.pager{padding:9px;border-bottom:1px solid var(--line)}
.pager span{flex:1;text-align:center;font-size:14px}.pager button{min-width:44px}
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:14px 0}
label,section{display:block;min-width:0}section{padding:11px 14px;border-radius:10px;background:var(--soft);margin-bottom:8px;white-space:pre-line}
section[data-level=issue]{background:#fff0cb}.fields section{margin:0}textarea{display:block;width:100%;resize:vertical;background:#fffaf0}
footer{margin:14px 0;font-size:13px;color:#385366}#detail p{margin-bottom:12px}#path{font:13px ui-monospace,monospace}
@media(max-width:760px){.grid,.fields{grid-template-columns:1fr}#list{max-height:29vh}header{gap:9px}header div:first-child{flex-basis:100%}article{padding:16px}.tools select{flex:1}#message{margin-left:0}main{padding:12px}h1{font-size:22px}nav button{font-size:14px;padding:8px}}
</style>
<header><div><strong>WITLANDS</strong><h1>Review register</h1><code>Revision ${head}</code></div>
<label class="file">Import CSV<input type="file" id="load" accept=".csv,text/csv"></label>
<button id="dl">Save CSV</button></header>
<main><nav aria-label="Review scope"><button id="checks"></button><button id="inventory"></button><button id="issues"></button>
<p id="message" role="status">Edits stay here until you save a CSV.</p></nav>
<div class="tools"><input type="search" id="q" aria-label="Search" placeholder="Find a scene, control, filename or review…">
<select id="family" aria-label="Realm"><option value="">All realms</option></select>
<select id="kind" aria-label="Category"><option value="">All categories</option></select><button id="reset">Clear filters</button></div>
<div class="grid"><aside><div class="pager"><button id="prev" aria-label="Previous page">←</button><span id="count" aria-live="polite"></span><button id="next" aria-label="Next page">→</button></div>
<div id="list" aria-label="Entries"></div></aside>
<article id="detail" aria-label="Selected entry"></article></div>
<footer>Each recorded check describes one build and its test conditions. Inventory entries show where a file or label occurs. A mention alone cannot establish coverage. Use the cream fields for your observations. Save exports every row, including hidden rows.</footer></main>
<script>${csv}
(${registerUI.toString()})(${data})
</script></html>`
}

function registerUI({head,rows,columns,review}){
 const get=id=>document.getElementById(id),at=k=>columns.indexOf(k)
 const view=(r,k)=>r[at(k)]
 const format=s=>s.split('-').map(x=>x.charAt(0).toUpperCase()+x.slice(1)).join(' ')
 const checks=r=>view(r,'kind')==='Check'
 const issue=r=>view(r,'open_issues')!==''
 const labels={visual:'Visual',audio:'Sound',performance:'Performance',a11y:'Accessibility',device:'Physical device',notes:'Notes',open_issues:'Open questions',evidence:'Checks',docs:'Reading',automated:'Automation',implemented:'Implementation'}
 const fields=r=>checks(r)?['notes']:[...review,'open_issues','notes']
 const byKey=new Map(rows.map(r=>[view(r,'key'),r]))
 const options={checks,inventory:r=>!checks(r),issues:issue}
 let scope=rows.some(checks)?'checks':'inventory',offset=0,selected,edits=new Set()
 const size=28
 const el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n}
 for(const key of ['family','kind']){
   const select=get(key)
   for(const name of [...new Set(rows.map(r=>view(r,key)).filter(Boolean))].sort())select.add(new Option(format(name),name))
   select.onchange=()=>{offset=0;draw()}
 }
 function note(s){get('message').textContent=s}
 function render(r){
   selected=r
   const detail=get('detail')
   detail.replaceChildren()
   if(!r){detail.append(el('h2','No matching entries'),el('p','Try clearing the filters or switching the review scope.'));return}
   const key=view(r,'key')
   for(const b of get('list').children)b.setAttribute('aria-current',String(b.dataset.key===key))
   detail.append(el('small',[view(r,'kind'),format(view(r,'family')),view(r,'git')].filter(Boolean).join('  ·  ')),el('h2',view(r,'name')))
   const path=el('p',[key,view(r,'source'),view(r,'alias')].filter(Boolean).join('  /  '))
   path.id='path'
   detail.append(path)
   function cell(k){
     const editable=fields(r).includes(k)
     const node=el(editable?'label':'section')
     node.append(el('small',labels[k]))
     if(editable){
       const input=el('textarea')
       input.rows=k==='notes'?3:2
       input.id='edit-'+k
       input.value=view(r,k)
       input.oninput=()=>{
         r[at(k)]=input.value
         edits.add(key)
         note('Unsaved rows · '+edits.size)
       }
       node.append(input)
     }else{
       if(k==='open_issues')node.dataset.level='issue'
       node.append(document.createTextNode(view(r,k).replaceAll('; ','\n')))
     }
     return node
   }
   if(!checks(r))detail.append(cell('implemented'))
   detail.append(cell('automated'))
   const group=el('div')
   group.className='fields'
   for(const k of review)if(!checks(r)||view(r,k)!=='Not started'||k==='device')group.append(cell(k))
   detail.append(group,cell('open_issues'),cell('evidence'),cell('docs'),cell('notes'))
 }
 function draw(){
   const names={checks:'Recorded checks',inventory:'Inventory',issues:'Open questions'}
   for(const [k,f] of Object.entries(options)){
     get(k).textContent=names[k]+' · '+rows.filter(f).length
     get(k).setAttribute('aria-pressed',String(k===scope))
   }
   const term=get('q').value.trim().toLowerCase()
   const matches=rows.filter(r=>options[scope](r)&&['kind','family'].every(k=>!get(k).value||view(r,k)===get(k).value)&&
     (!term||r.join(' ').toLowerCase().includes(term)))
   if(offset>=matches.length)offset=0
   const visible=matches.slice(offset,offset+size),list=get('list')
   list.replaceChildren()
   get('count').textContent=(visible.length?offset+1:0)+'–'+(offset+visible.length)+' of '+matches.length
   get('prev').disabled=offset===0
   get('next').disabled=offset+size>=matches.length
   for(const r of visible){
     const button=el('button')
     button.dataset.key=view(r,'key')
     button.append(el('small',[view(r,'kind'),format(view(r,'family')),view(r,'git')].filter(Boolean).join(' · ')),el('span',view(r,'name')))
     button.onclick=()=>render(r)
     list.append(button)
   }
   list.scrollTop=0
   render(visible.includes(selected)?selected:visible[0])
 }
 const reset=()=>{offset=0;for(const k of ['q','kind','family'])get(k).value='';draw()}
 get('reset').onclick=reset
 for(const k of Object.keys(options))get(k).onclick=()=>{scope=k;reset()}
 get('q').oninput=()=>{offset=0;draw()}
 get('prev').onclick=()=>{offset=Math.max(0,offset-size);draw()}
 get('next').onclick=()=>{offset+=size;draw()}
 get('dl').onclick=()=>{
   const a=el('a')
   a.href=URL.createObjectURL(new Blob([toCsv([columns,...rows])],{type:'text/csv;charset=utf-8'}))
   a.download='Witlands-review-'+head+'.csv'
   document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   note('Export requested for '+rows.length+' rows. Check your downloads.')
 }
 get('load').onchange=async e=>{
   const file=e.target.files[0];e.target.value=''
   if(!file)return
   try{
     if(file.size>16*1024*1024)throw Error()
     const [header,...items]=parseCsv(await file.text())
     if(header?.length!==columns.length||header.some((s,i)=>s!==columns[i]))throw Error()
     const updates=[],seen=new Set()
     for(const item of items){
       const key=view(item,'key')
       if(item.length!==columns.length||seen.has(key))throw Error()
       seen.add(key)
       const r=byKey.get(key)
       if(!r||edits.has(key)||view(item,'git')!==view(r,'git'))continue
       updates.push([r,fields(r).map(k=>[at(k),unguardCell(view(item,k))])])
     }
     for(const [r,values] of updates)for(const [i,v] of values)r[i]=v
     draw()
     note('Imported '+updates.length+' rows · skipped '+(items.length-updates.length))
   }catch{note('Could not read this review CSV. No edits applied.')}
 }
 draw()
}
