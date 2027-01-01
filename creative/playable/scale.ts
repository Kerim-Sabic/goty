import {scale,chain} from '../../packages/game-core/scale.ts'
import anchors from '../../art/scale/anchors.json' with {type:'json'}
declare function asset(path:string):string

const style=document.createElement('style')
style.textContent=`
#studio{text-align:center}
#studio #dial[hidden],#studio [hidden]{display:none}
#studio strong,#mark{color:#ffda77}
#scene{position:relative;overflow:hidden;aspect-ratio:300/196;touch-action:none;user-select:none;
 cursor:ns-resize;background:radial-gradient(ellipse at 55% 100%,#9deada,#3b97a2 53%,#184867);
 border-radius:22px;box-shadow:inset 0 0 0 2px #91ece987,0 4px 0 #031b34}
#scene:before{content:"";position:absolute;inset:77% 0 0;background:linear-gradient(#78cecc,#429ba8);
 border-top:3px solid #c1fff0;border-radius:60% 60% 0 0/35% 35% 0 0}
#scene img{position:absolute;pointer-events:none}
#scene:after{content:"";position:absolute;inset:9% 2% 11% auto;width:2%;
 background:repeating-linear-gradient(#fffacc 0 2px,transparent 2px 8%);border-right:1px solid #fffacc}
#ear{position:absolute;right:2%;height:2px;background:#ffdf85;box-shadow:0 1px 1px #08223b}
#ear:after{content:"";position:absolute;right:0;top:-3px;background:#ffdf85;width:8px;height:8px;border-radius:50%}
#studio .sizes{display:grid;grid-template-columns:2fr 3fr;font-weight:700;font-size:15px;padding-top:4px}
#studio .dial{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;gap:8px}
#studio .dial button{padding:0;font-size:25px}
#height{margin:0;width:100%;height:44px;accent-color:#ffd470;cursor:ew-resize}
#feedback{min-height:2.6em}
#studio .controls{align-content:center}
@media(max-height:430px) and (min-width:455px){
 #studio{grid-template-columns:215px 1fr;align-items:center;font-size:15px}
 #studio .sizes{font-size:14px;grid-template-columns:1fr 1fr}
 #studio .controls{gap:6px}
}
`
document.head.append(style)
const round=scale.generate(0,'easy','en','endless')
const cat=chain[round.piece],ball=chain[round.reference]
const el=(id:string)=>document.getElementById(id)!
el('game').innerHTML=`<section class="stack" id="studio">
 <div class="stack">
  <div id="scene" aria-hidden="true"><img id="ball" alt=""><img id="cat" alt=""><i id="ear"></i></div>
  <div class="sizes"><span>Football<br><span id="width"></span></span><strong>Pip<br><span id="reading"></span></strong></div>
 </div>
 <div class="stack controls">
  <h2 id="mark">How tall is Pip?</h2>
  <p id="feedback" role="status"></p>
  <div class="dial" id="dial">
   <button id="less" aria-label="Shorter by one centimetre">−</button>
   <input type="range" id="height" aria-label="Pip’s height" aria-describedby="width">
   <button id="more" aria-label="Taller by one centimetre">+</button>
  </div>
  <button class="primary" id="lock">Check height</button>
  <button class="primary" id="again" hidden>Play again</button>
 </div>
</section>`
const slider=el('height') as HTMLInputElement
Object.assign(slider,{min:cat.lo,max:cat.hi,step:cat.step})
el('width').textContent=ball.truth+' cm across'
;(el('ball') as HTMLImageElement).src=asset('scale/ball.webp')
;(el('cat') as HTMLImageElement).src=asset('scale/cat.webp')
const scene=el('scene'),lock=el('lock'),again=el('again')
let started=performance.now(),guard=0
let drag:{id:number,y:number,initial:number,unit:number}|undefined

// The rendered camera is tilted. Use its calibration, not the silhouette height.
function place(id:'cat'|'ball',cx:number,ratio:number){
 const a=anchors[id],k=348*ratio/a.real.pxPerMeter
 Object.assign(el(id).style,{
  width:100*a.size[0]*k/300+'%',left:100*(cx-a.centerX*k)/300+'%',
  top:100*(174-a.feetY*k)/196+'%'
 })
 if('earTip' in a){
  const [x,y]=a.earTip
  el('ear').style.top=100*(174+(y-a.feetY)*k)/196+'%'
  el('ear').style.left=100*(cx+(x-a.centerX)*k+4)/300+'%'
 }
}
place('ball',53,1)
function resize(value:number){
 slider.value=String(value)
 const height=slider.valueAsNumber
 slider.setAttribute('aria-valuetext',height+' centimetres')
 el('reading').textContent=height+' cm'
 place('cat',198,height/cat.truth)
}
function begin(){
 started=performance.now()
 resize(round.start)
 lock.hidden=el('dial').hidden=false
 again.hidden=true
 scene.style.cursor='ns-resize'
 el('mark').textContent='How tall is Pip?'
 el('feedback').textContent='Drag up or down to size Pip from paws to ear tips. Ignore the tail!'
}
slider.oninput=()=>resize(slider.valueAsNumber)
el('less').onclick=()=>{if(!drag)resize(slider.valueAsNumber-cat.step)}
el('more').onclick=()=>{if(!drag)resize(slider.valueAsNumber+cat.step)}
scene.onpointerdown=e=>{
 if(lock.hidden||drag||!e.isPrimary||e.button!==0)return
 scene.setPointerCapture(e.pointerId)
 drag={id:e.pointerId,y:e.clientY,initial:slider.valueAsNumber,unit:scene.clientHeight/44}
}
function track(e:PointerEvent){
 if(drag?.id===e.pointerId)resize(drag.initial+Math.round((drag.y-e.clientY)/drag.unit)*cat.step)
}
function cancel(){
 if(drag)resize(drag.initial)
 drag=undefined
}
scene.onpointermove=track
scene.onpointerup=e=>{if(drag?.id===e.pointerId){track(e);drag=undefined}}
scene.onpointercancel=scene.onlostpointercapture=e=>{if(drag?.id===e.pointerId)cancel()}
window.addEventListener('blur',cancel)
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')cancel()
 if(e.repeat&&e.key==='Enter')e.preventDefault()
})
lock.onclick=()=>{
 if(drag||lock.hidden||performance.now()<guard)return
 const guess=slider.valueAsNumber
 const input={round,moves:{guess},elapsedMs:performance.now()-started}
 if(!scale.validate(input))return
 guard=performance.now()+320
 lock.hidden=el('dial').hidden=true
 scene.style.cursor='default'
 again.hidden=false
 resize(cat.truth)
 el('mark').textContent=scale.score(input)+' / 100'
 const gap=guess-cat.truth
 el('feedback').textContent=(gap?'Your '+guess+' cm was '+Math.abs(gap)+' cm too '+(gap>0?'tall.':'short.'):'Spot on!')+' Pip stands '+cat.truth+' cm tall.'
 again.focus({preventScroll:true})
}
again.onclick=()=>{
 if(again.hidden||performance.now()<guard)return
 guard=performance.now()+320
 begin()
 slider.focus({preventScroll:true})
}
begin()