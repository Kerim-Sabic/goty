import {line,clearPath,undoStep,extendPathToCell,stepDirection,nextWaypointIndex,hasWall,type ExtendResult} from '../../packages/game-core/line.ts'

const css=document.createElement('style')
css.textContent=`
#trail{display:grid;gap:12px;max-width:380px;margin:auto}
#trail p{font-size:16px}
#trail strong{color:#ffda7c}
#sand{position:relative;display:grid;grid-template-columns:repeat(5,1fr);grid-template-rows:repeat(5,1fr);aspect-ratio:1;
  touch-action:none;user-select:none;-webkit-user-select:none;isolation:isolate;border-radius:19px;
  background:#133e59;box-shadow:0 0 0 4px #08223b,0 0 0 5px #5897ae,0 7px 0 #041b31;margin:5px}
#sand button{display:grid;grid-template:100% / 100%;width:100%;height:100%;place-items:center;position:relative;min-height:0;min-width:0;padding:0;
  background:none;border:0;box-shadow:none;transform:none;outline-offset:-3px;touch-action:none}
#sand button:focus-visible{outline:3px solid #fff}
#sand button:before{content:"";position:absolute;inset:2px;border-radius:20%;z-index:-2;
  background:radial-gradient(circle,#739aaa 0 5%,transparent 6%),linear-gradient(#effcff,#bfdfe8);box-shadow:inset 0 -3px #89b6c8}
#sand button.wet:before{background:#7ce9dc;box-shadow:inset 0 -3px #36afa8}
#sand svg{position:absolute;inset:0;z-index:-1;width:100%;pointer-events:none}
#sand span{display:grid;place-items:center;color:#102b45;font:bold clamp(17px,5vw,23px) Bricolage,sans-serif;
  width:63%;aspect-ratio:1;border-radius:50%;background:linear-gradient(#fff2a3,#ffb32e);box-shadow:0 0 0 2px #88401e,0 3px #88401e}
#sand .wet span{background:#075259;color:white;box-shadow:0 0 0 2px #99fff2}
#sand .next span{outline:2px dashed #914121;outline-offset:4px}
#sand .head span{background:#102e55;color:white;box-shadow:0 0 0 3px #fff}
#sand .head span:empty{width:38%}
#sand i{position:absolute;pointer-events:none;z-index:2;background:#ff774e;border:2px solid #74293a;border-radius:8px;box-shadow:inset 0 2px #ffd29d}
#trail aside{display:grid;gap:9px}
#trail header{display:flex;align-items:center;justify-content:space-between;font-weight:800}
#trail nav{display:flex;gap:8px}
#trail nav button{flex:1;padding:6px}
#trail #note{color:#bbf8f1;font-size:15px;min-height:2.6em}
#trail [hidden]{display:none}
@media(max-height:430px) and (min-width:455px){
 #trail{max-width:none;grid-template-columns:230px 1fr;gap:7px 15px;align-items:center}
 #sand{grid-row:1/3;grid-column:1}
 #trail p,#trail #note{font-size:14px}
 #trail nav button{font-size:14px}
 #trail aside{gap:5px}
 #sand{scroll-margin:5px}
}
`
document.head.append(css)
const root=document.getElementById('game')!
root.innerHTML=`<section id="trail">
 <p id="rule">Join <strong>1 to 6</strong> in order. Fill every tile once. Move up, down or sideways. Avoid red walls.</p>
 <div id="sand" role="group" aria-label="One Line board" aria-describedby="rule note">
  <svg viewBox="0 0 100 100" aria-hidden="true"><polyline fill="none" stroke="#075259" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg>
 </div>
 <aside>
  <header aria-live="polite"><span id="count"></span><strong id="goal"></strong></header>
  <p id="note" role="status"></p>
  <nav aria-label="Puzzle controls"><button id="undo">Undo</button><button class="primary" id="another" hidden>Next board</button><button id="restart">Restart</button></nav>
 </aside>
</section>`
const el=(id:string)=>document.getElementById(id)!
const board=el('sand'),undo=el('undo') as HTMLButtonElement,next=el('another')
let seed=5
const deal=()=>line.generate(seed,'easy','en','endless','calm')
let round=deal(),path=clearPath(round),done=false
let stroke:{id:number,before:number[],last:number}|undefined
const cells=Array.from({length:25},(_,i)=>{
 const b=document.createElement('button')
 b.dataset.cell=String(i)
 b.append(document.createElement('span'))
 b.addEventListener('click',e=>{
  if(e.detail===0&&!done&&!stroke)move(extendPathToCell(round,path,i))
 })
 board.append(b)
 return b
})
const arrows:Record<string,[number,number]>={
 ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]
}
function draw(note=''){
 const head=path[path.length-1],target=nextWaypointIndex(round,path)
 const input={round,moves:{path},elapsedMs:performance.now()-start}
 done=!stroke&&line.validate(input)
 board.querySelector('polyline')!.setAttribute('points',path.map(i=>[10+20*(i%5),10+20*Math.floor(i/5)].join(',')).join(' '))
 cells.forEach((b,i)=>{
  const n=round.waypoints.indexOf(i),filled=path.includes(i)
  b.className=[filled?'wet':'',head===i?'head':'',n>=0&&n===target?'next':''].join(' ')
  const badge=b.firstElementChild as HTMLElement
  badge.hidden=n<0&&head!==i
  badge.textContent=n<0?'':String(n+1)
  b.tabIndex=i===head?0:-1
  b.setAttribute('aria-label',[b.dataset.place,n<0?'':'Number '+(n+1),i===head?'Head':filled?'Filled':'',b.dataset.walls].filter(Boolean).join('. '))
 })
 el('count').textContent=path.length+' / 25 tiles'
 el('goal').textContent=done?line.score(input)+' / 100':target===6?'Undo to finish':'Next · '+(target+1)
 el('note').textContent=done?'Solved! Every tile connected in calm mode.':note||(target===6?'Finish at 6 after filling the board. Undo to go back.':'Drag, tap or use arrows. Return to a filled tile to rewind.')
 undo.hidden=done
 undo.disabled=done||path.length===1
 next.hidden=!done
 if(done)next.focus({preventScroll:true})
}
let start=performance.now()
function restart(){
 stroke=undefined
 path=clearPath(round)
 start=performance.now()
 draw()
 cells[path[0]].focus({preventScroll:true})
}
function setup(){
 board.querySelectorAll('i').forEach(e=>e.remove())
 for(const [a,b] of round.walls){
  const vertical=b===a+1,bar=document.createElement('i')
  bar.setAttribute('aria-hidden','true')
  Object.assign(bar.style,{left:(a%5*20+(vertical?19:2))+'%',top:(Math.floor(a/5)*20+(vertical?2:19))+'%',
   width:vertical?'2%':'16%',height:vertical?'16%':'2%'})
  board.append(bar)
 }
 cells.forEach((b,i)=>{
  b.dataset.place='Row '+(Math.floor(i/5)+1)+', column '+(i%5+1)
  b.dataset.walls=Object.entries(arrows).filter(([, [r,c]])=>hasWall(round,i,i+r*5+c))
   .map(([k])=>'Wall '+k.slice(5).toLowerCase()).join('. ')
 })
 path=clearPath(round)
 start=performance.now()
 draw()
}
function move(result:ExtendResult){
 path=result.path
 draw(result.action!=='blocked'?'':result.blockedReason==='wall'?'Red wall. Go around it.':
  result.blockedReason==='order'?'Follow the numbers in order.':'Try a neighboring tile.')
}
function cancel(){
 if(!stroke)return
 path=stroke.before
 stroke=undefined
 draw('Stroke cancelled.')
}
function visit(e:PointerEvent){
 const box=board.getBoundingClientRect(),x=5*(e.clientX-box.left)/box.width,y=5*(e.clientY-box.top)/box.height
 if(x<0||y<0||x>=5||y>=5)return false
 const i=Math.floor(y)*5+Math.floor(x)
 if(stroke&&stroke.last!==i){
  stroke.last=i
  move(extendPathToCell(round,path,i))
 }
 return true
}
board.onpointerdown=e=>{
 if(done||stroke||e.button!==0||!e.isPrimary)return
 e.preventDefault()
 board.setPointerCapture(e.pointerId)
 stroke={id:e.pointerId,before:path,last:-1}
 visit(e)
}
board.onpointermove=e=>{if(stroke?.id===e.pointerId)visit(e)}
board.onpointerup=e=>{
 if(stroke?.id!==e.pointerId)return
 if(!visit(e))return cancel()
 stroke=undefined
 draw(el('note').textContent??'')
}
board.onpointercancel=board.onlostpointercapture=e=>{if(stroke?.id===e.pointerId)cancel()}
window.addEventListener('blur',cancel)
function back(){
 if(done||stroke)return
 path=undoStep(round,path)
 draw()
}
undo.onclick=back
el('restart').onclick=restart
function advance(){
 if(!done)return
 seed++
 round=deal()
 setup()
 cells[path[0]].focus({preventScroll:true})
}
next.onclick=advance
// Finish the tap explicitly after a fast stroke. Prevent a second click on Undo.
next.addEventListener('touchend',e=>{
 if(!e.cancelable||e.touches.length||e.changedTouches.length!==1)return
 e.preventDefault()
 const t=e.changedTouches[0]
 if(document.elementFromPoint(t.clientX,t.clientY)===next)advance()
},{passive:false})
document.addEventListener('keydown',e=>{
 if(e.repeat&&e.key==='Enter')return e.preventDefault()
 if(e.altKey||e.metaKey||e.ctrlKey||done)return
 if(e.key==='Escape')return cancel()
 if(stroke)return
 const direction=Object.prototype.hasOwnProperty.call(arrows,e.key)?arrows[e.key]:undefined
 if(!direction&&e.key!=='Backspace')return
 e.preventDefault()
 if(e.repeat)return
 if(direction)move(stepDirection(round,path,...direction))
 else back()
 if(!done)cells[path[path.length-1]].focus({preventScroll:true})
})
setup()
