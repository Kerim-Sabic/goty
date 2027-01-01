// One Instinct flight per prediction. The next launch starts immediately.
import {flightPoint,landingY,spatialBoard,spatialTarget} from '../../packages/game-core/spatialTrial.ts'
import {trialScore} from '../../packages/game-core/instinct.ts'

const root=document.getElementById('game')!
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const ticks=Array.from({length:41},(_,i)=>`M${i*25} 465v${i%4?10:24}`).join(' ')
const arches=Array.from({length:9},(_,i)=>`M${120*i-38} 456v-88h120v88h-16v-23a44 44 0 0 0-88 0v23Z`).join(' ')
root.innerHTML=`
<style>
[hidden]{display:none!important}
main{padding-bottom:8px}
#game{display:grid;gap:18px;align-items:center;align-content:center;min-height:calc(100svh - 64px)}
#field{width:100%;display:block;aspect-ratio:2;touch-action:none;user-select:none;border-radius:18px;
 box-shadow:0 1px #83d5db66,0 10px 20px #03102666,0 0 0 2px #5398a4}
#game[data-phase=aim] #field{cursor:crosshair}
#game h1{font-size:clamp(23px,6vw,30px);color:#fff5cd}
#game section{display:grid;gap:12px;text-align:center}
#message{color:#d2eafa;min-height:2.6em;margin-top:5px;text-wrap:balance}
#record{font-variant-numeric:tabular-nums;color:#d2eafa;font-weight:650}
#game .mint{color:#7fffe1}
#game .gold{color:#ffda73}
#game button{padding:6px 9px}
#game .actions{display:flex;gap:8px}
#game .actions button{flex:1}
#game .primary{min-height:52px;font-size:19px}
#game .adjust{display:grid;align-items:center;grid-template-columns:44px 44px 1fr 44px 44px;gap:4px}
#game .adjust button{font-size:21px;padding:0}
#game output{font-variant-numeric:tabular-nums;color:#ffe797;font-weight:700}
#game #mode[aria-pressed=true]{border-color:#87ffe3;color:#95ffe6}
#game[data-phase=ready] #mode{flex:.72}
@media(min-width:520px) and (orientation:landscape){
 main{max-width:880px}
 #game{min-height:calc(100svh - 46px);grid-template-columns:minmax(0,1fr) clamp(246px,38vw,320px);gap:14px}
 #game section{gap:7px}
 #game h1{font-size:21px}
 #game #message{margin-top:3px;font-size:15px}
 #game .primary{min-height:46px;font-size:16px}
 #game .actions button{padding:4px;font-size:15px}
 #game #record{font-size:15px}
 #game output{font-size:14px}
 #field{max-width:calc(200dvh - 100px);justify-self:center}
}
</style>
<svg id="field" viewBox="0 0 1000 500" role="img" aria-label="Gold ball above a measuring rail" aria-describedby="description">
 <defs>
  <linearGradient id="dusk" x2="0" y2="1">
   <stop stop-color="#091939"/><stop offset=".66" stop-color="#145375"/><stop offset="1" stop-color="#e08272"/>
  </linearGradient>
  <radialGradient id="amber" cx=".32" cy=".22" r=".83">
   <stop stop-color="#fffbd4"/><stop offset=".42" stop-color="#ffdf5e"/><stop offset=".78" stop-color="#f8971b"/><stop offset="1" stop-color="#a73d17"/>
  </radialGradient>
  <path id="spire" d="M-23 0l8-104h-7l22-42 22 42h-7L23 0Z"/>
 </defs>
 <path fill="url(#dusk)" d="M0 0H1000V500H0Z"/>
 <path d="M0 343Q98 226 209 322T455 344T711 310T1000 309V455H0Z" fill="#143d60" opacity=".64"/>
 <g fill="#103353"><use href="#spire" x="46" y="376"/><use href="#spire" x="948" y="376"/>
 <path d="M0 354Q125 308 247 365T650 358T1000 344V379H0Z"/></g>
 <path d="${arches}" fill="#0b2946"/><path d="M0 368H1000" stroke="#295372" stroke-width="6"/>
 <path d="M0 454H1000V500H0Z" fill="#071930"/>
 <path d="M0 454H1000" stroke="#a5e1ea" stroke-width="5"/>
 <path d="${ticks}" stroke="#6098ac" stroke-width="4"/>
 <circle id="origin" r="21" fill="none" stroke="#bce4fc" stroke-width="5"/>
 <g id="paths" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path id="estimate" stroke="#ffcf54" stroke-width="8" stroke-dasharray="4 21"/>
  <path id="truth" stroke="#72ffe0" stroke-width="7"/>
 </g>
 <g id="trail" fill="#ffdc79">${Array.from({length:7},(_,i)=>`<circle r="${5+i*1.4}"/>`).join('')}</g>
 <g id="pin" stroke="#ffc749" stroke-width="6" fill="#122441">
  <path d="M0 -74V19"/><path d="M0-116L23-93 0-70 -23-93Z" fill="#ffd557" stroke="#3a2818"/>
  <circle r="31" fill="none"/>
 </g>
 <g id="ball"><circle r="24" fill="url(#amber)" stroke="#fff1a2" stroke-width="3"/>
 <ellipse cx="-7" cy="-10" rx="7" ry="4" fill="white"/></g>
 <circle id="hit" r="19" fill="#0c3143" stroke="#72ffe0" stroke-width="10"/>
</svg>
<section>
 <div role="status" aria-atomic="true"><h1 id="question"></h1><p id="message"></p>
 <p id="record" hidden></p><span id="description" class="sr-only"></span></div>
 <div class="adjust" hidden>
 <button data-step="-50" aria-label="Left 5 percent">«</button>
 <button data-step="-5" aria-label="Left half a percent">‹</button>
 <output id="position" aria-label="Prediction from left"></output>
 <button data-step="5" aria-label="Right half a percent">›</button>
 <button data-step="50" aria-label="Right 5 percent">»</button>
 </div>
 <div class="actions">
 <button id="mode">Still trail</button>
 <button id="again">Replay</button>
 <button class="primary" id="go"></button>
 </div>
</section>`

function flight(seed:number){
  const b=spatialBoard('landing',seed)
  if(b.kind!=='landing')throw Error('Invalid flight')
  return b
}
const get=(id:string)=>document.getElementById(id)!
const go=get('go') as HTMLButtonElement,mode=get('mode'),again=get('again'),field=get('field')
const adjust=root.querySelector<HTMLElement>('.adjust')!
const dots=Array.from(get('trail').children)
const pct=(v:number)=>(v/10).toFixed(1)+'%'
const move=(id:string,x:number,y:number)=>get(id).setAttribute('transform',`translate(${x} ${y})`)
const show=(id:string,visible:boolean)=>get(id).style.display=visible?'':'none'
let seed=8,b=flight(seed),still=reduced.matches
let phase:'ready'|'watch'|'aim'|'result'='ready'
let guess:number|undefined,drag:{id:number,before?:number}|undefined
let frame=0,timer=0

function marker(){
  show('pin',guess!==undefined&&phase!=='watch')
  if(guess!==undefined)move('pin',guess,landingY)
  get('position').textContent=guess===undefined?'—':pct(guess)
  go.disabled=phase==='watch'||(phase==='aim'&&(guess===undefined||!!drag))
}
function panel(title:string,detail:string,action:string){
  root.dataset.phase=phase
  get('question').textContent=title
  get('message').textContent=detail
  get('description').textContent=''
  get('record').hidden=phase!=='result'
  go.textContent=action
  mode.hidden=phase!=='ready'&&phase!=='result'
  syncMode()
  again.hidden=phase!=='aim'
  adjust.hidden=phase!=='aim'
  show('paths',phase==='result')
  show('hit',phase==='result')
  show('trail',phase==='watch')
  show('ball',phase==='ready'||phase==='watch')
  marker()
}
function draw(t:number){
  const point=flightPoint(b,t)
  move('ball',point.x,point.y)
  dots.forEach((dot,i)=>{
    const p=flightPoint(b,t*(still?i/7:.56+.44*i/7))
    dot.setAttribute('cx',String(p.x))
    dot.setAttribute('cy',String(p.y))
  })
}
function aim(){
  phase='aim'
  panel('Where will it land?','Tap the rail or use arrow keys. Shift for big steps.','Lock in')
  const sample=(f:number)=>{
    const p=flightPoint(b,b.time*b.visible*f)
    return Math.round(p.x/10)+'% across, '+Math.round((landingY-p.y)/5)+'% of field height above the rail'
  }
  get('description').textContent='Start, halfway through the visible flight and last sighting: '+[0,.5,1].map(sample).join('. ')
}
function launch(){
  phase='watch'
  move('origin',b.start.x,b.start.y)
  get('estimate').removeAttribute('d')
  get('truth').removeAttribute('d')
  panel(still?'Study the trail':'Follow the ball','Remember its path before it vanishes.','Watch…')
  const cutoff=b.time*b.visible
  if(still){
    draw(cutoff)
    timer=window.setTimeout(aim,2300)
    return
  }
  draw(0)
  let first:number|undefined
  function step(now:number){
    first??=now
    const elapsed=(now-first)/1000
    if(elapsed>cutoff){aim();return}
    draw(elapsed)
    frame=requestAnimationFrame(step)
  }
  frame=requestAnimationFrame(step)
}
function reveal(value:number){
  const target=spatialTarget(b)
  if(!('value' in target))return
  const actual=target.value,error=actual-value
  const score=trialScore({kind:'landing',seed},{value})
  function arc(vx:number){
    return Array.from({length:49},(_,i)=>{
      const p=flightPoint({...b,vx},b.time*i/48)
      return (i?'L':'M')+p.x+' '+p.y
    }).join(' ')
  }
  get('estimate').setAttribute('d',arc((value-b.start.x)/b.time))
  get('truth').setAttribute('d',arc(b.vx))
  move('hit',actual,landingY)
  phase='result'
  get('record').innerHTML=`<span class="gold">◆ You ${pct(value)}</span> · <span class="mint">● Ball ${pct(actual)}</span>`
  panel(score+' / 100',error?'Ball landed '+pct(Math.abs(error))+' of the field '+(error>0?'right':'left')+' of your mark.':'Right on your mark!','Next flight')
}

function cancel(){
  if(!drag)return
  guess=drag.before
  drag=undefined
  marker()
}
function place(e:PointerEvent){
  const r=field.getBoundingClientRect()
  guess=Math.max(0,Math.min(1000,Math.round((e.clientX-r.left)*1000/r.width)))
  marker()
}
field.onpointerdown=e=>{
  if(phase!=='aim'||e.button!==0||!e.isPrimary||drag)return
  field.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,before:guess}
  place(e)
}
field.onpointermove=e=>{if(e.pointerId===drag?.id)place(e)}
field.onpointerup=e=>{
  if(e.pointerId!==drag?.id)return
  drag=undefined
  place(e)
}
field.onpointercancel=field.onlostpointercapture=e=>{if(e.pointerId===drag?.id)cancel()}
window.addEventListener('blur',cancel)
window.addEventListener('resize',cancel)
function nudge(delta:number){
  if(phase!=='aim'||drag)return
  guess=Math.max(0,Math.min(1000,(guess??500)+delta))
  marker()
}
for(const button of root.querySelectorAll<HTMLButtonElement>('[data-step]')){
  button.onclick=()=>nudge(Number(button.dataset.step))
}
document.addEventListener('keydown',e=>{
  if(phase!=='aim'||e.altKey||e.metaKey||e.ctrlKey)return
  if(e.key==='Escape'){cancel();return}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    nudge((e.key==='ArrowLeft'?-1:1)*(e.shiftKey?50:5))
  }else if(e.key==='Enter'&&e.target===document.body&&!e.repeat)go.click()
})
function syncMode(){
  mode.setAttribute('aria-pressed',String(still))
  mode.textContent=still?'Still trail ✓':'Still trail'
}
mode.onclick=()=>{
  still=!still
  syncMode()
}
reduced.addEventListener('change',e=>{
  still=e.matches
  syncMode()
  if(phase==='watch'){
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    launch()
  }
})
again.onclick=()=>{if(phase==='aim'&&!drag)launch()}
go.onclick=()=>{
  if(phase==='aim'){
    if(guess!==undefined&&!drag)reveal(guess)
    return
  }
  if(phase==='watch')return
  if(phase==='result'){
    b=flight(++seed)
    guess=undefined
  }
  launch()
}
move('origin',b.start.x,b.start.y)
move('ball',b.start.x,b.start.y)
panel('Where will it land?','The ball will vanish in midair. Predict where it hits the rail.','Launch')
