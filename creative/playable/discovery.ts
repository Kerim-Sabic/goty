// Untimed Oddsea invitation. Each score comes directly from the issued guest rules.
import {type Locale} from '../../packages/game-core/common.ts'
import {dealDiscovery,discoveryPanel,discoveryOffer,discoveryResult} from '../../packages/game-core/rare.ts'
declare function asset(path:string):string

const art={reef:asset('dive/reef.webp'),twilit:asset('dive/twilit.webp'),temple:asset('dive/temple.webp'),sub:asset('dive/sub.webp')}
const ui={
 en:{dive:'Dive',word:'Your answer',check:'Check',next:'Descend',again:'New dive',done:'Dive complete',
   rule:'One answer. Rarer goes deeper. 1 point = 1 m.',estimate:'Estimate',as:'Count as',miss:'Not on this list. Try another answer.',language:'Language',yes:'Yes',no:'Edit',choose:'Which one?'},
 bs:{dive:'Zaron',word:'Tvoj odgovor',check:'Provjeri',next:'Zaroni dublje',again:'Novi zaron',done:'Zaron završen',
   rule:'Jedan odgovor. Što rjeđi, to dublje. 1 bod = 1 m.',estimate:'Procjena',as:'Računaj kao',miss:'Nije na spisku. Pokušaj ponovo.',language:'Jezik',yes:'Da',no:'Izmijeni',choose:'Koji odgovor?'},
 hr:{dive:'Zaron',word:'Tvoj odgovor',check:'Provjeri',next:'Zaroni dublje',again:'Novi zaron',done:'Zaron završen',
   rule:'Jedan odgovor. Što rjeđi, to dublje. 1 bod = 1 m.',estimate:'Procjena',as:'Računaj kao',miss:'Nije na popisu. Pokušaj ponovno.',language:'Jezik',yes:'Da',no:'Uredi',choose:'Koji odgovor?'},
 sr:{dive:'Зарон',word:'Твој одговор',check:'Провери',next:'Зарони дубље',again:'Нови зарон',done:'Зарон завршен',
   rule:'Један одговор. Што ређи, то дубље. 1 поен = 1 м.',estimate:'Процена',as:'Рачунај као',miss:'Није на списку. Покушај поново.',language:'Језик',yes:'Да',no:'Измени',choose:'Који одговор?'},
}
const css=document.createElement('style')
css.textContent=`
[hidden]{display:none!important}
body{background:#031828;color:#fffbea}
main{max-width:none;display:flex;flex-direction:column;isolation:isolate;padding:0 clamp(12px,4vw,40px);
 min-height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))}
.brand{gap:6px;padding:0;height:54px;font-size:clamp(12px,3.6vw,16px);text-shadow:0 2px 6px #021322}
.brand b{font-size:clamp(15px,4.4vw,22px)}
#language{order:4;margin-left:auto;min-width:54px;height:44px;text-align:center;font-weight:750;
 border:1px solid #b4f4ffe0;border-radius:22px;background:#032638bb;color:white;font-size:15px}
#game{flex:1;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr auto;padding-bottom:clamp(14px,4dvh,44px)}
#scene,#scene::after,#water{position:fixed;inset:0;pointer-events:none;overflow:hidden}
#scene{z-index:-1;background:linear-gradient(#078798,#063855 54%,#031323)}
#scene .sea{position:absolute;left:0;top:0;width:100%;height:128%;object-fit:cover;object-position:50% 40%;
 transform:translateY(var(--drift,0%));transition:transform 1.3s cubic-bezier(.23,.68,.29,1),opacity 1s ease-in-out}
#twilit,#temple{opacity:0}
#scene::after{content:"";background:linear-gradient(#00152ccd,transparent 29%,#00122b13 40%,#001629cd 62%,#00132bed)}
#water i{position:absolute;bottom:-24px;border-radius:50%;border:1px solid #b1f8ffd4;
 box-shadow:inset 1px 2px 2px #dbffff80;background:radial-gradient(circle at 28% 25%,white 4%,transparent 20%);
 animation:rise 9s linear infinite}
@keyframes rise{0%{transform:translate(0,0);opacity:0}18%{opacity:.72}58%{transform:translate(16px,-64dvh)}100%{transform:translate(-8px,-110dvh);opacity:0}}
#meta{display:flex;align-items:center;justify-content:space-between;gap:8px;
 font-weight:800;letter-spacing:.02em;text-shadow:0 2px 6px #011729,0 0 12px #001729}
#progress{color:#fff3bf;font-size:15px}
#depth{font:800 clamp(26px,7vw,42px)/1 Bricolage,sans-serif;font-variant-numeric:tabular-nums}
#depth small{font:700 14px Onest,sans-serif;color:#cefffa}
#channel{position:relative;pointer-events:none;min-height:60px}
#vessel{position:absolute;left:var(--east,18%);top:var(--south,32%);width:min(40vw,27dvh,245px);height:60%;
 transform:translate(-50%,-50%);transition:left 1.25s ease-in-out,top 1.25s ease-in-out}
#sub{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 9px 8px #00142766);animation:bob 4s ease-in-out infinite}
@keyframes bob{50%{transform:translateY(5px) rotate(3deg)}}
#play{display:grid;align-self:end;justify-self:center;width:min(100%,510px);gap:14px;text-align:center;min-width:0;
 text-shadow:0 2px 6px #001426,0 0 15px #001426}
#question{font-size:clamp(23px,6.8vw,34px);letter-spacing:-.02em;line-height:1.09}
#status{display:grid;gap:4px;align-content:center;font-size:16px;line-height:1.2;color:#e2fffa;font-weight:650;
 min-height:44px;overflow-wrap:anywhere;text-wrap:balance}
#status strong{font:800 23px/1.07 Bricolage,sans-serif;color:#ffdc82}
#status output{color:#92ffdf;font-weight:800}
#answer,#accept{display:flex;gap:8px;flex-wrap:wrap}
#word{color:white;caret-color:#75ffdf;background:#052b42df;border:1.5px solid #ace8e7;border-radius:17px;
 padding:9px 13px;min-width:0;width:100%;min-height:50px;font-weight:600;font-size:17px}
#word::placeholder{color:#c6e1e7;opacity:1}
#play button{flex:1;min-height:50px;font-size:17px;border-radius:17px;overflow-wrap:anywhere}
#next::after{content:"↓";font-size:1.25em}
#next[data-end=true]::after{content:"↻"}
#accept button{font-size:15px;padding-inline:6px}
#accept:has(#other:not([hidden])) #no{flex-basis:100%}
@media(max-height:660px){
 .brand{height:46px}#game{padding-bottom:12px}#play{gap:9px}#question{font-size:22px}
 #status,#status output{font-size:15px}#status strong{font-size:20px}
}
@media(min-width:480px) and (max-height:530px){
 main{padding-inline:12px}
 #game{grid-template-columns:35% minmax(0,1fr);grid-template-rows:auto 1fr;column-gap:14px;padding-bottom:8px}
 #scene::after{background:linear-gradient(#01162eb3,transparent 33%),linear-gradient(90deg,transparent,#00152abe 38%,#00152aed)}
 #meta{flex-direction:column;gap:3px}
 #play{grid-area:1/2/3/3;align-self:center;gap:6px}
 #question{font-size:18px}
 #status{min-height:32px;font-size:14px;gap:2px}
 #status strong{font-size:17px}
 #vessel{width:min(16vw,40dvh)}
 #answer{display:grid;grid-template-columns:minmax(0,1fr) auto}
 #word,#play button{min-height:44px;font-size:16px;padding:6px 9px}
 #accept button{font-size:14px;padding-inline:4px}
 #play:has(#other:not([hidden])) #question{display:none}
}
@media(prefers-reduced-motion:reduce){#water{display:none}}
@media(forced-colors:active){#scene,#channel{visibility:hidden}}
`
document.head.append(css)
const byId=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E
const language=document.createElement('select')
language.id='language'
for(const code of ['en','bs','hr','sr'])language.add(new Option(code==='sr'?'СР':code.toUpperCase(),code))
document.querySelector('.brand')!.append(language)
byId('game').innerHTML=`<div id="scene" aria-hidden="true"><img class="sea" id="reef" alt=""><img class="sea" id="twilit" alt=""><img class="sea" id="temple" alt=""><div id="water"></div></div>
<div id="meta"><span id="progress"></span><span id="depth"><b id="metres"></b><small id="unit"></small></span></div>
<div id="channel" aria-hidden="true"><div id="vessel"><img id="sub" alt=""></div></div>
<section id="play"><h1 tabindex="-1" id="question"></h1>
<div id="status" role="status" aria-live="polite" aria-atomic="true"></div>
<div id="accept" hidden><button class="primary" id="yes"></button><button class="primary" id="other" hidden></button><button id="no"></button></div>
<form id="answer" autocomplete="off"><input id="word" maxlength="64" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-describedby="question"><button class="primary" id="check"></button></form>
<button class="primary" id="next" hidden></button></section>`
for(const [id,src] of Object.entries(art))byId<HTMLImageElement>(id).src=src
for(let i=0;i<22;i++){
 const bubble=document.createElement('i')
 const size=4+i*13%11
 Object.assign(bubble.style,{left:i*37%100+'%',width:size+'px',height:size+'px',
   animationDuration:7+i*7%9+'s',animationDelay:-(i*1.71)+'s'})
 byId('water').append(bubble)
}

// Eight Oddsea deals, covering every Easy prompt before the first repeat.
const seeds=[557,1,13,30,36,360,2857,3244]
let locale:Locale='en',c=ui[locale],dive=0,index=0,depth=0
const deal=()=>dealDiscovery({difficulty:'easy',mode:'endless',variant:'dive-1',seed:seeds[dive],locale})
let round=deal()
let locked:{qid:string,score:number,hands:number}|undefined
let options:string[]=[]
const field=byId<HTMLInputElement>('word'),label=byId('status'),next=byId('next')
const scene=byId('scene')
function text(tag:string,value:string){const n=document.createElement(tag);n.textContent=value;return n}
function waterline(){
 const fraction=depth/500
 scene.dataset.depth=String(depth)
 scene.style.setProperty('--drift',-21*fraction+'%')
 // A continuous vertical track and overlapping light zones, including partial fades.
 byId('twilit').style.opacity=String(Math.min(1,Math.max(0,(depth-60)/60)))
 byId('temple').style.opacity=String(Math.min(1,Math.max(0,(depth-200)/80)))
 byId('channel').style.setProperty('--east',26+48*fraction+'%')
 byId('channel').style.setProperty('--south',31+38*fraction+'%')
 byId('metres').textContent=String(depth)
 byId('unit').textContent=locale==='sr'?' м':' m'
}
function render(){
 options=[]
 byId('accept').hidden=true
 byId('other').hidden=true
 byId('answer').hidden=!!locked
 next.hidden=!locked
 field.value=''
 field.placeholder=c.word
 field.setAttribute('aria-label',c.word)
 language.setAttribute('aria-label',c.language)
 byId('check').textContent=c.check
 byId('no').textContent=c.no
 byId('progress').textContent=c.dive+' · '+(index+1)+' / 5'
 const panel=discoveryPanel(round,index)
 byId('question').textContent=panel.question
 waterline()
 if(!locked){label.textContent=c.rule;return}
 const {qid,score,hands}=locked
 const end=index===4
 // A language switch translates the credited identity without rescoring it.
 const name=panel.picks.find(p=>p.qid===qid)!.name
 const unit=locale==='sr'?' м':' m'
 label.replaceChildren(text('strong',name),text('output',c.estimate+' · 100 − '+hands+' = '+score),
   text('span',end?c.done+' · '+depth+unit+' · '+Math.round(depth/round.ids.length)+'/100':depth+unit))
 next.dataset.end=String(end)
 next.textContent=end?c.again:c.next
}
function submit(value:string){
 if(locked||options.length)return
 const term=value.trim()
 if(!term){field.focus();return}
 const offer=discoveryOffer(round.ids[index],term,locale,round.variant)
 if(offer.kind==='form'||offer.kind==='choose'){
   const choose=offer.kind==='choose'
   options=offer.options.map(p=>p.name)
   label.textContent=choose?c.choose:c.as+' '+options[0]+'?'
   byId('yes').textContent=choose?options[0]:c.yes
   byId('other').hidden=!choose
   byId('other').textContent=options[1]??''
   byId('answer').hidden=true
   byId('accept').hidden=false
   byId('yes').focus()
   return
 }
 const result=discoveryResult(round,index,term)
 if(!result?.pick){
   label.textContent=c.miss
   field.focus()
   field.select()
   return
 }
 const {pick,score}=result
 locked={qid:pick.qid,score,hands:pick.hands}
 depth+=score
 field.blur()
 render()
 next.focus({preventScroll:true})
}
byId('answer').onsubmit=e=>{e.preventDefault();submit(field.value)}
field.oninput=()=>{if(!locked&&!options.length&&label.textContent!==c.rule)label.textContent=c.rule}
function edit(){
 options=[]
 byId('accept').hidden=true
 byId('other').hidden=true
 byId('answer').hidden=false
 label.textContent=c.rule
 field.focus()
 field.select()
}
for(const [i,id] of ['yes','other'].entries())byId(id).onclick=()=>{
 const name=options[i]
 if(!name||locked)return
 options=[]
 byId('accept').hidden=true
 byId('other').hidden=true
 byId('answer').hidden=false
 submit(name)
}
byId('no').onclick=()=>{if(options.length)edit()}
byId('accept').onkeydown=e=>{if(options.length&&e.key==='Escape')edit();if(e.repeat&&e.key==='Enter')e.preventDefault()}
// Holding Enter on the answer must not also advance past the reveal.
next.onkeydown=e=>{if(e.repeat&&e.key==='Enter')e.preventDefault()}
next.onclick=()=>{
 if(!locked)return
 locked=undefined
 if(++index===5){
   index=depth=0
   dive=(dive+1)%seeds.length
   round=deal()
 }
 render()
 byId('question').focus({preventScroll:true})
}
language.onchange=()=>{
 locale=language.value as Locale
 c=ui[locale]
 document.documentElement.lang=locale
 round=deal()
 render()
}
render()
