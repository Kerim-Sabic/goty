// Nobody Said That: one untimed prompt, judged by the game's own matcher and
// hand estimate. Only the starting estimate is used: no player answers exist
// here, so nothing claims how many real people gave an answer.
import {nobody,nobodyPanel,nobodyResult,MAX_ANSWER,type NobodyRound,type NobodyResult} from '../../packages/game-core/nobody.ts'
import {resolveNobody,type NobodySuggestion} from '../../packages/game-core/nobodyForms.ts'
import {seedFor,shuffle} from '../../packages/game-core/common.ts'

declare function asset(path:string):string
const HAND=asset('icons/hand.webp')

const css=`
#game{display:grid;gap:12px;padding-bottom:6px}
#game [hidden]{display:none!important}
#game .ns-lead{color:#bdd1e9;font-size:15px}
#game .ns-q{font-size:24px;color:#fff9eb}
#game .ns-form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
#game input{min-height:48px;width:100%;border-radius:14px;border:1.5px solid #6aa7c9;background:#061a30;color:#fff9eb;padding:10px 12px;font-size:17px}
#game input::placeholder{color:#8fa9c6}
#game .ns-picks{display:flex;flex-wrap:wrap;gap:8px}
#game .ns-picks button{font-size:15px;padding:9px 10px;flex:1 0 auto;max-width:100%;overflow-wrap:break-word;text-wrap:balance}
#game .ns-label{font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#ffd15b}
#game .ns-note{min-height:20px;color:#ffe7a8;font-size:15px}
#game .ns-offer{display:grid;gap:8px;border:1px solid #d39d47;border-radius:16px;padding:10px;background:#102a4e}
#game .ns-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
#game .ns-big{font:800 40px/1 Bricolage,sans-serif;color:#ffd15b}
#game .ns-score{font:800 22px/1 Bricolage,sans-serif;color:#66e4ce;text-align:right}
#game .ns-name{font-size:18px;font-weight:700;color:#fff9eb;overflow-wrap:anywhere}
#game .ns-grid{display:grid;grid-template-columns:repeat(20,1fr);gap:3px}
#game .ns-grid i{aspect-ratio:1;border-radius:50%;background:#1d3a5c;transition:background .25s ease-out}
#game .ns-grid i.on{background:#ffc21a;box-shadow:0 0 0 1px #d99400 inset}
#game .ns-list{display:grid;gap:4px;margin:0;padding:0;list-style:none}
#game .ns-list li{display:flex;justify-content:space-between;gap:10px;padding:6px 9px;border-radius:9px;background:#0d2c4c}
#game .ns-list b{color:#ffd15b}
#game .ns-fine{font-size:14px;color:#bdd1e9}
#game .ns-hand{width:22px;height:22px;vertical-align:-5px;margin-left:4px}
#game .ns-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-width:340px){#game .ns-picks button{font-size:14px}}
`
const style=document.createElement('style')
style.textContent=css
document.head.appendChild(style)

const root=document.getElementById('game')!
function el<K extends keyof HTMLElementTagNameMap>(tag:K,props:Record<string,string>={},...kids:(Node|string)[]){
 const node=document.createElement(tag)
 for(const [k,v] of Object.entries(props)){
  if(k==='text')node.textContent=v
  else node.setAttribute(k,v)
 }
 for(const kid of kids)node.append(kid)
 return node
}
const hands=(n:number)=>n===1?'1 hand':n+' hands'

// Easy prompts in a fixed order; Next question walks the same list the game uses.
let seed=1
let round:NobodyRound
let settled=false

function start(nextSeed:number){
 seed=nextSeed
 round=nobody.generate(seed,'easy','en','endless')
 settled=false
 render()
}

function quickPicks(){
 const picks=nobodyPanel(round,0).picks
 const n=picks.length
 const chosen=[picks[n-1],picks[Math.floor(n/2)],picks[Math.floor(n*.15)]]
 const unique=chosen.filter((p,i)=>chosen.findIndex(q=>q.qid===p.qid)===i)
 return shuffle(unique,seedFor('playable-nobody',seed))
}

function render(){
 const panel=nobodyPanel(round,0)
 const note=el('p',{class:'ns-note',role:'status','aria-live':'polite'})
 const input=el('input',{id:'ns-answer',type:'text',maxlength:String(MAX_ANSWER),autocomplete:'off',autocapitalize:'words',
  spellcheck:'false',enterkeyhint:'send',placeholder:'Type any answer','aria-label':'Your answer'}) as HTMLInputElement
 const send=el('button',{class:'primary',type:'submit',id:'ns-send',text:'Show hands'}) as HTMLButtonElement
 send.disabled=true
 const offer=el('div',{class:'ns-offer',id:'ns-offer',hidden:''})
 const form=el('form',{class:'ns-form',autocomplete:'off'},input,send)
 const picks=el('div',{class:'ns-picks',role:'group','aria-label':'Quick picks'})
 for(const p of quickPicks()){
  const b=el('button',{type:'button',class:'ns-pick',text:p.name}) as HTMLButtonElement
  b.addEventListener('click',()=>commit(p.name))
  picks.append(b)
 }
 const pass=el('button',{type:'button',id:'ns-pass',text:'Pass (0 points)'})
 pass.addEventListener('click',()=>{if(!settled)show(nobodyResult(round,0,null)!)})
 input.addEventListener('input',()=>{send.disabled=!input.value.trim();offer.hidden=true;offer.replaceChildren()})
 form.addEventListener('submit',e=>{
  e.preventDefault()
  const value=input.value.trim()
  if(settled||!value)return
  const seen=resolveNobody(round.ids[0],value,'en',round.day)
  if(seen.kind==='form'||seen.kind==='choose'){ask(seen.options,value);return}
  if(seen.kind==='accept'&&commit(value))return
  miss(value)
 })
 function miss(value:string){
  offer.hidden=true;offer.replaceChildren()
  note.textContent='“'+value.slice(0,MAX_ANSWER)+'” is not on this list. Try another answer.'
  input.value='';send.disabled=true;input.focus()
 }
 function ask(options:readonly NobodySuggestion[],value:string){
  offer.replaceChildren(el('p',{text:options.length>1?'Which one did you mean?':'Did you mean '+options[0].name+'?'}))
  const row=el('div',{class:'row'})
  for(const o of options){
   const b=el('button',{type:'button',class:'primary',text:options.length>1?o.name:'Yes','aria-label':'Yes, count it as '+o.name})
   b.addEventListener('click',()=>{if(!commit(o.name,o.qid))miss(value)})
   row.append(b)
  }
  const no=el('button',{type:'button',text:'No','aria-label':'No, try another answer'})
  no.addEventListener('click',()=>miss(value))
  row.append(no)
  offer.append(row);offer.hidden=false
  note.textContent=''
  ;(row.firstElementChild as HTMLButtonElement).focus()
 }
 root.replaceChildren(
  el('p',{class:'ns-lead',text:'Think of a less familiar answer. Fewer hands mean more points.'}),
  el('h1',{class:'ns-q',id:'ns-question',text:panel.question}),
  el('div',{class:'stack'},form,offer,note),
  el('p',{class:'ns-label',id:'ns-picks-label',text:'Or pick an answer'}),
  picks,
  el('div',{class:'row'},pass),
 )
 window.scrollTo(0,0)
}

// Only the game's own result is shown. A text it does not accept never scores.
function commit(text:string,qid?:string){
 if(settled)return true
 const result=nobodyResult(round,0,text)
 if(!result||!result.pick||(qid&&result.pick.qid!==qid))return false
 show(result)
 return true
}

function show(result:NobodyResult){
 settled=true
 const n=result.pick?.hands??0
 const grid=el('div',{class:'ns-grid','aria-hidden':'true'})
 const dots:HTMLElement[]=[]
 for(let i=0;i<100;i++){const d=el('i');dots.push(d);grid.append(d)}
 const name=result.pick?(result.corrected?'Matched · ':'')+result.pick.name:'No answer'
 const big=result.pick?(n?hands(n):'Nobody!'):'Passed'
 const missed=el('ol',{class:'ns-list',id:'ns-missed'})
 for(const m of result.missed)missed.append(el('li',{},el('span',{text:m.name}),el('b',{text:hands(m.hands)})))
 const next=el('button',{type:'button',class:'primary',id:'ns-next',text:'Next question'})
 const again=el('button',{type:'button',id:'ns-again',text:'Try this one again'})
 next.addEventListener('click',()=>start(seed+1))
 again.addEventListener('click',()=>start(seed))
 root.replaceChildren(
  el('h2',{class:'ns-q',text:nobodyPanel(round,0).question}),
  el('section',{class:'panel stack',id:'ns-result','aria-live':'polite','aria-label':'Result'},
   el('p',{class:'ns-name',id:'ns-name',text:name}),
   el('div',{class:'ns-head'},
    el('p',{class:'ns-big',id:'ns-hands'},big,result.pick&&n?el('img',{class:'ns-hand',src:HAND,alt:''}):''),
    el('p',{class:'ns-score',id:'ns-score',text:'+'+result.score})),
   el('p',{class:'ns-fine',text:result.pick?'Estimated hands out of 100 simulated people. Each hand takes a point off 100.':'A pass scores zero.'}),
   grid),
  el('section',{class:'stack'},el('h2',{text:'Five more answers'}),missed),
  el('p',{class:'ns-fine',id:'ns-about',text:'These estimates come from English Wikipedia page views, not from a survey. A hand can count for several answers. The full game allows 20 seconds and takes off 2 for a miss. Here you can take your time.'}),
  el('div',{class:'ns-actions'},again,next),
 )
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 dots.forEach((d,i)=>{
  if(i>=n)return
  if(reduced)d.className='on'
  else setTimeout(()=>d.className='on',12*i)
 })
 const heading=root.querySelector('h2')!
 heading.tabIndex=-1
 heading.focus({preventScroll:true})
 window.scrollTo(0,0)
}

start(1)
