// Perfect: one Copy the angle craft, scored by the game's own evaluateAngle.
// A real Perfect round averages three crafts; this page scores only this one.
import {generate,evaluateAngle,type AngleTest,type AngleEvaluation} from '../../packages/game-core/perfect.ts'

declare function asset(path:string):string
const SLATE=asset('games/slate.webp')
const SVG='http://www.w3.org/2000/svg'
const DIFFICULTY='medium' as const
const MAX_ERR=32 // evaluateAngle's medium tolerance, shown in the explanation

const css=`
#game{display:grid;gap:10px;padding-bottom:6px}
#game .pf-lead{color:#bdd1e9;font-size:15px}
#game .pf-stage{display:grid;gap:10px;justify-items:center}
#game .pf-ref{width:100%;border-radius:16px;background:#0b2440;border:2px solid #294b6b;position:relative}
#game .pf-ref svg{display:block;width:100%;height:auto}
#game .pf-chip{position:absolute;left:12px;top:10px;font:800 15px/1 Bricolage,sans-serif;color:#b8d4f5}
#game .pf-board{width:min(100%,300px);aspect-ratio:1;border-radius:14px;overflow:hidden;touch-action:none;cursor:grab;box-shadow:0 8px 18px #07152f57}
#game .pf-board:active{cursor:grabbing}
#game .pf-board svg{display:block;width:100%;height:100%}
#game .pf-board:focus-visible{outline:3px solid #ffe589;outline-offset:3px}
#game .pf-nudge{display:flex;align-items:center;justify-content:center;gap:10px}
#game .pf-nudge span{min-width:60px;text-align:center;font:800 17px/1 Bricolage,sans-serif;color:#ffd15b}
#game .pf-nudge button{width:48px;font-size:22px}
#game .pf-keys{font-size:13px;color:#8fa9c6;text-align:center}
#game .pf-result{display:grid;gap:8px}
#game .pf-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
#game .pf-score{white-space:nowrap;font:800 clamp(34px,10vw,44px)/1 Bricolage,sans-serif;color:#ffd15b}
#game .pf-score small{font-size:18px;color:#bdd1e9}
#game .pf-vs{font-size:16px;font-weight:700;color:#fff9eb;text-align:right}
#game .pf-fb{color:#66e4ce;font-weight:700}
#game .pf-meter{height:10px;border-radius:6px;background:#1d3a5c;overflow:hidden}
#game .pf-meter i{display:block;height:100%;background:linear-gradient(90deg,#ffb536,#ffd15b);transition:width .4s ease-out}
#game .pf-fine{font-size:14px;color:#bdd1e9}
#game .pf-strip{display:flex;gap:10px;align-items:center;justify-content:center}
#game .pf-strip .primary{flex:1;padding-inline:6px}
#game .pf-nudge span{min-width:38px}
#game .pf-nudge{gap:6px}
#game .pf-keys{color:#b8d4ec}
#game .pf-ref svg{height:clamp(100px,15vh,138px)}
#game .pf-ref{overflow:hidden}
#game .pf-ref:has(+[role="img"]){display:none}
@media(max-height:730px) and (orientation:portrait){
 #game{gap:7px}
 #game .pf-board{width:clamp(193px,40vh,285px)}
 #game .pf-stage{gap:7px}
 #game .pf-ref svg{height:clamp(82px,15vh,106px)}
 #game .pf-chip{left:8px;top:8px;font-size:13px}
 #game .pf-strip{gap:7px}
 #game .pf-board[role=img]{width:clamp(160px,32vh,225px)}
}
@media(max-height:430px) and (min-width:480px){
 #game .pf-stage{grid-template-columns:minmax(0,1fr) auto;align-items:start}
 #game .pf-board{width:min(44vw,210px)}
}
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
function svg(tag:string,attrs:Record<string,string|number>){
 const node=document.createElementNS(SVG,tag)
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v))
 return node
}
// Screen coordinates with y down; angles are mathematical (counter-clockwise).
const at=(cx:number,cy:number,r:number,deg:number)=>[cx+Math.cos(deg*Math.PI/180)*r,cy-Math.sin(deg*Math.PI/180)*r]
function wedge(cx:number,cy:number,r:number,base:number,sweep:number){
 const steps=Math.max(8,Math.ceil(sweep/6))
 let d=`M ${cx} ${cy}`
 for(let i=0;i<=steps;i++){const [x,y]=at(cx,cy,r,base+sweep*i/steps);d+=` L ${x.toFixed(1)} ${y.toFixed(1)}`}
 return d+' Z'
}
const clampDeg=(d:number)=>Math.min(179,Math.max(1,Math.round(d)))

let seed=1
let test:AngleTest
let angle=0
let result:AngleEvaluation|null=null

function start(nextSeed:number){
 seed=nextSeed
 test=generate(seed,DIFFICULTY,'en','endless','angle').tests[0] as AngleTest
 angle=test.startDeg
 result=null
 render()
 window.scrollTo(0,0)
}

function feedback(ev:AngleEvaluation){
 const g=Math.round(ev.guessDeg),d=Math.round(Math.abs(ev.diffDeg))
 if(ev.feedbackKey==='exact')return `Sharp eye! ${g}° vs ${ev.targetDeg}°`
 return `${d}° too ${ev.feedbackKey} (${g}° vs ${ev.targetDeg}°)`
}

function render(){
 // Reference: the same opening drawn on a different base direction, no numbers.
 const ref=svg('svg',{viewBox:'0 0 296 140','aria-hidden':'true'})
 // Centre the two arms, not the vertex, so any rotation fills the card.
 const rr=64,pts=[[0,0],at(0,0,rr,test.referenceBaseDeg),at(0,0,rr,test.referenceBaseDeg+test.targetDeg)]
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
 const rx=148-(Math.min(...xs)+Math.max(...xs))/2,ry=70-(Math.min(...ys)+Math.max(...ys))/2
 ref.append(
  svg('path',{d:wedge(rx,ry,rr*.72,test.referenceBaseDeg,test.targetDeg),fill:'rgba(255,194,26,0.28)'}),
  svg('line',{x1:rx,y1:ry,x2:at(rx,ry,rr,test.referenceBaseDeg)[0],y2:at(rx,ry,rr,test.referenceBaseDeg)[1],stroke:'#fff4d1','stroke-width':4,'stroke-linecap':'round'}),
  svg('line',{x1:rx,y1:ry,x2:at(rx,ry,rr,test.referenceBaseDeg+test.targetDeg)[0],y2:at(rx,ry,rr,test.referenceBaseDeg+test.targetDeg)[1],stroke:'#ffc21a','stroke-width':4,'stroke-linecap':'round'}),
  svg('circle',{cx:rx,cy:ry,r:6,fill:'#ffc21a'}),
 )
 const chip=el('p',{class:'pf-chip',id:'pf-target',text:result?'Target '+test.targetDeg+'°':'Target'})
 const refBox=el('div',{class:'pf-ref'},ref,chip)

 const C=150,R=126
 const board=svg('svg',{viewBox:'0 0 300 300','aria-hidden':'true'})
 const wedgeNode=svg('path',{fill:'rgba(255,194,26,0.22)'})
 const arm=svg('line',{x1:C,y1:C,stroke:'#66e4ce','stroke-width':6,'stroke-linecap':'round'})
 const knobRing=svg('circle',{r:16,fill:'#101a2b'})
 const knob=svg('circle',{r:12.5,fill:'#ffc21a'})
 const [bx,by]=at(C,C,R,test.playerBaseDeg)
 board.append(
  svg('image',{href:SLATE,x:0,y:0,width:300,height:300,preserveAspectRatio:'xMidYMid slice'}),
  wedgeNode,
  svg('line',{x1:C,y1:C,x2:bx,y2:by,stroke:'#fff8e7','stroke-width':6,'stroke-linecap':'round'}),
  arm,
 )
 if(result){
  const [tx,ty]=at(C,C,R,test.playerBaseDeg+test.targetDeg)
  board.append(svg('line',{x1:C,y1:C,x2:tx,y2:ty,stroke:'#ffc21a','stroke-width':3.5,'stroke-linecap':'round','stroke-dasharray':'8 6',id:'pf-true'}))
 }
 board.append(svg('circle',{cx:C,cy:C,r:9,fill:'#ffc21a'}),svg('circle',{cx:C,cy:C,r:3.8,fill:'#101a2b'}))
 if(!result)board.append(knobRing,knob)

 const pad=el('div',result?{class:'pf-board',id:'pf-pad',role:'img','aria-label':'Your mint arm beside the dashed gold true angle'}
  :{class:'pf-board',id:'pf-pad',role:'slider',tabindex:'0','aria-label':'Your angle','aria-valuemin':'1','aria-valuemax':'179'},board)
 const lock=el('button',{type:'button',class:'primary',id:'pf-lock',text:'Lock angle'}) as HTMLButtonElement
 const dec=el('button',{type:'button',id:'pf-dec','aria-label':'Decrease angle',text:'−'})
 const inc=el('button',{type:'button',id:'pf-inc','aria-label':'Increase angle',text:'+'})

 function draw(){
  const [x,y]=at(C,C,R,test.playerBaseDeg+angle)
  arm.setAttribute('x2',x.toFixed(1));arm.setAttribute('y2',y.toFixed(1))
  for(const k of [knob,knobRing]){k.setAttribute('cx',x.toFixed(1));k.setAttribute('cy',y.toFixed(1))}
  wedgeNode.setAttribute('d',wedge(C,C,R*.68,test.playerBaseDeg,angle))
  if(result)return
  pad.setAttribute('aria-valuenow',String(angle))
  pad.setAttribute('aria-valuetext',angle+' degrees')
 }
 const set=(deg:number)=>{if(result)return;angle=clampDeg(deg);draw()}
 // The same pointer rule as the game: angle from the fixed arm, clamped to 1..179 without wrapping.
 function fromPointer(e:PointerEvent){
  const box=pad.getBoundingClientRect()
  const dx=(e.clientX-box.left)/box.width*300-C,dy=-((e.clientY-box.top)/box.height*300-C)
  if(Math.hypot(dx,dy)<12)return
  const ptr=(Math.atan2(dy,dx)*180/Math.PI+360)%360
  let delta=((ptr-test.playerBaseDeg)%360+360)%360
  if(delta>179)delta=delta>270?1:179
  set(delta)
 }
 let pointer:number|null=null, anchor=angle
 pad.addEventListener('pointerdown',e=>{
  if(result||pointer!==null||e.button!==0||!e.isPrimary)return
  pointer=e.pointerId;anchor=angle;pad.setPointerCapture(pointer);fromPointer(e);e.preventDefault()
 })
 pad.addEventListener('pointermove',e=>{if(pointer===e.pointerId)fromPointer(e)})
 pad.addEventListener('pointerup',e=>{if(pointer===e.pointerId){fromPointer(e);pointer=null}})
 function cancel(e:PointerEvent){if(pointer===e.pointerId){pointer=null;set(anchor)}}
 pad.addEventListener('pointercancel',cancel)
 pad.addEventListener('lostpointercapture',cancel)
 pad.addEventListener('keydown',e=>{
  const step:Record<string,number>={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:10,PageDown:-10}
  if(e.key in step){set(angle+step[e.key]);e.preventDefault()}
  else if(e.key==='Home'){set(1);e.preventDefault()}
  else if(e.key==='End'){set(179);e.preventDefault()}
 })
 dec.addEventListener('click',()=>set(angle-1))
 inc.addEventListener('click',()=>set(angle+1))
 lock.addEventListener('click',()=>{
  if(result||pointer!==null)return
  result=evaluateAngle(test,{kind:'angle',angleDeg:angle},DIFFICULTY)
  render()
  document.getElementById('pf-result')?.focus()
 })

 const kids:Node[]=[
  el('h1',{text:'Copy the angle'}),
  ...(result?[]:[el('p',{class:'pf-lead',text:'Match the gold opening. The arms start in different directions.'})]),
  el('div',{class:'pf-stage'},refBox,pad),
 ]
 if(!result){
  kids.push(el('div',{class:'pf-strip'},el('div',{class:'pf-nudge'},dec,el('span',{text:'±1°','aria-hidden':'true'}),inc),lock),
   el('p',{class:'pf-keys',text:'Drag the gold tip or use the arrows. Page Up and Page Down move 10°.'}))
 }else{
  const next=el('button',{type:'button',class:'primary',id:'pf-new',text:'New angle'})
  const again=el('button',{type:'button',id:'pf-again',text:'Try this angle again'})
  // The shorter reveal can put a replay button directly below the lock tap.
  // Let the initiating gesture settle before either replacement can activate.
  for(const action of [again,next]){
   action.setAttribute('disabled','')
   setTimeout(()=>action.removeAttribute('disabled'),260)
  }
  next.addEventListener('click',()=>start(seed+1))
  again.addEventListener('click',()=>start(seed))
  const meter=el('i');meter.style.width='0%'
  kids.push(el('section',{class:'panel pf-result',id:'pf-result',tabindex:'-1','aria-live':'polite','aria-label':'Result'},
   el('div',{class:'pf-head'},
    el('p',{class:'pf-score',id:'pf-score'},String(result.score),el('small',{text:' / 100'})),
    el('p',{class:'pf-vs',id:'pf-vs',text:'Yours '+Math.round(result.guessDeg)+'° · Target '+result.targetDeg+'°'})),
   el('div',{class:'pf-meter','aria-hidden':'true'},meter),
   el('p',{class:'pf-fb',id:'pf-feedback',text:feedback(result)}),
   el('p',{class:'pf-fine',text:`Full marks within 0.5°. At ${MAX_ERR+.5}° off you score zero. A full round averages three challenges.`})),
   el('div',{class:'row'},again,next))
  const finalScore=result.score
  requestAnimationFrame(()=>{meter.style.width=finalScore+'%'})
 }
 root.replaceChildren(...kids)
 draw()
}

start(1)
