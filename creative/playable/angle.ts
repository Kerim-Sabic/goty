// A single Instinct trial. Bearings and scores come from the same rules as Play.
import {angleAt,angleCorrection,angleRound,turn} from '../../packages/game-core/angleTrial.ts'
import {trialScore} from '../../packages/game-core/instinct.ts'

const sheet=document.createElement('style')
sheet.textContent=`
#angle{
  --view:100vh;--chrome:56px;--key:clamp(49px,6.8vh,56px);
  --room:calc(var(--view) - var(--chrome) - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  --gold:#ffd15b;--mint:#72f1d5;--ivory:#fff9eb;
  display:grid;grid-template-columns:minmax(0,1fr);grid-template-areas:"prompt" "dial" "actions";
  justify-items:center;align-items:center;align-content:center;gap:clamp(10px,2.1vh,22px);
  min-height:var(--room);text-align:center;color:var(--ivory);font-variant-numeric:tabular-nums
}
@supports(height:100svh){#angle{--view:100svh}}
@media(max-height:580px){#angle{--chrome:46px}}
#angle [hidden]{display:none!important}
#angle .prompt{grid-area:prompt;display:grid;gap:5px;align-content:center;min-height:clamp(86px,13vh,112px)}
#angle h1{font-size:clamp(28px,7.8vw,34px);letter-spacing:-.03em;display:flex;align-items:baseline;justify-content:center;gap:.16em;line-height:1.18}
#angle h1 strong{font-size:1.4em;color:var(--gold);font-weight:800}
#angle h1 small{color:#c7deef;font-size:.68em;letter-spacing:0}
#angle-instruction{font-size:clamp(15px,2.25vh,18px);line-height:1.22;color:#dcf0ff}
#angle-instruction b{color:var(--gold)}
#angle-instruction strong{color:var(--ivory)}
#angle-error{font-weight:700;font-size:18px;color:var(--mint)}
#instinct-board{
  grid-area:dial;width:min(calc(100% - 12px),364px,max(170px,calc(var(--room) - 230px)));
  aspect-ratio:1;border-radius:50%;position:relative;cursor:grab;touch-action:none;
  -webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none;
  box-shadow:0 5px 0 #051930,0 12px 20px #03152c6b,0 0 38px #41bfca20;
  forced-color-adjust:none
}
#instinct-board svg{position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none}
#instinct-board.held{cursor:grabbing}
#instinct-board:not(.held) .halo,#instinct-board:not(.locked) .answer{display:none}
#instinct-board.locked{cursor:default;touch-action:auto}
#instinct-board.locked #angle-trace{animation:trace-error .4s ease-out}
@keyframes trace-error{from{stroke-dashoffset:var(--length)}to{stroke-dashoffset:0}}
#angle .actions{grid-area:actions;display:grid;width:min(100%,364px);gap:10px;min-width:0}
#angle .actions>div{display:grid;gap:7px;grid-template-columns:repeat(4,minmax(0,1fr));min-height:var(--key)}
#angle button{padding:0}
#angle button.primary{min-height:var(--key);font:800 21px/1 Bricolage,sans-serif}
#angle .fine{background:linear-gradient(#204763,#102e49);color:#c8e3f8}
#angle .arrow{gap:0}
#angle .arrow i{width:12px;height:12px;border:solid currentColor;border-width:3px 3px 0 0;transform:translateX(-2px) rotate(45deg)}
#angle .left i{transform:translateX(2px) rotate(-135deg)}
#angle .actions #angle-readings{grid-template-columns:1fr 1fr;align-items:center;gap:0;
  background:#0b243f;border:1px solid #406484;border-radius:14px}
#angle-readings p{font-size:14px;color:#d3e5f6;line-height:1.1}
#angle-readings p+p{border-left:1px solid #355676}
#angle-readings strong{display:block;font:800 22px/1 Bricolage,sans-serif}
#angle-choice{color:var(--gold)}
#angle-target{color:var(--mint)}
#angle-readings i{display:inline-block;margin-right:6px;width:10px;height:10px;border:2px solid var(--gold);border-radius:50%}
#angle-readings p+p i{background:var(--mint);border:0;border-radius:1px;transform:rotate(45deg)}
@media(max-height:460px) and (min-width:448px){
  #angle{--key:44px;grid-template-columns:min(46%,max(164px,calc(var(--room) - 10px))) minmax(0,1fr);
    grid-template-areas:"dial prompt" "dial actions";gap:8px 12px}
  #instinct-board{width:100%}
  #angle .prompt{align-self:end;gap:4px;min-height:76px}
  #angle h1{font-size:23px}
  #angle-instruction{font-size:14px}
  #angle-error{font-size:16px}
  #angle .actions{align-self:start;gap:7px}
  #angle .actions>div{gap:5px}
  #angle-readings strong{font-size:20px}
  #angle button.primary{font-size:19px}
}
`
document.head.appendChild(sheet)

// The 300-unit face follows the game. The white diamond is fixed, the round
// gold grip is the player's and the mint diamond only appears after lock.
document.getElementById('game')!.innerHTML=`
<div id="angle">
  <div id="angle-prompt" class="prompt">
    <h1>Make <strong id="angle-request"></strong></h1>
    <p id="angle-instruction">Tap or drag the <b>gold hand</b>.<br>Measure clockwise from <strong>white</strong>.</p>
  </div>
  <div id="angle-result" class="prompt" hidden>
    <h1 id="angle-verdict" tabindex="-1" aria-describedby="angle-error angle-readings">Trial score <strong id="angle-score"></strong><small> / 100</small></h1>
    <p id="angle-error"></p>
  </div>
  <div id="instinct-board">
    <svg viewBox="0 0 300 300" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">
      <defs>
        <linearGradient id="edge" x2=".55" y2="1">
          <stop stop-color="#d1ecf6"/><stop offset=".46" stop-color="#4e85a1"/>
          <stop offset=".52" stop-color="#163758"/><stop offset="1" stop-color="#417195"/>
        </linearGradient>
        <radialGradient id="face" cx=".32" cy=".1" r=".93">
          <stop stop-color="#2e5172"/><stop offset=".65" stop-color="#132f50"/><stop offset="1" stop-color="#0c223f"/>
        </radialGradient>
        <linearGradient id="brass" x2=".44" y2="1">
          <stop stop-color="#fff4bd"/><stop offset=".5" stop-color="#ffd15b"/><stop offset="1" stop-color="#db7e18"/>
        </linearGradient>
      </defs>
      <circle cx="150" cy="150" r="150" fill="url(#edge)"/>
      <circle cx="150" cy="150" r="146" fill="url(#face)"/>
      <g fill="none">
        <circle cx="150" cy="150" r="141" stroke="#96c3d9" stroke-opacity=".45" stroke-width="1.5"/>
        <circle cx="150" cy="150" r="136" stroke="#081932" stroke-width="4"/>
        <circle cx="150" cy="150" r="94" stroke="#99cdff" stroke-opacity=".2" stroke-width="1.5"/>
      </g>
      <path fill="#a6c8e4" d="M150 21l5 6-5 6-5-6Z M273 146l4 4-4 4-4-4Z M150 269l4 4-4 4-4-4Z M27 146l4 4-4 4-4-4Z"/>
      <g id="angle-origin">
        <path id="angle-sector" fill="#ffbf36" fill-opacity=".18"/>
        <path id="angle-sweep" fill="none" stroke="#ffd15b" stroke-width="4"/>
        <path id="angle-arrow" fill="#ffd15b" d="M160 63l-15-8v16Z"/>
        <path d="M150 150V22" stroke="#091b33" stroke-width="10"/>
        <path d="M150 150V22" stroke="#fff9eb" stroke-width="5"/>
        <path d="M150 12l8 9-8 9-8-9Z" fill="#fff9eb"/>
        <g id="angle-hand">
          <path d="M150 150V45" stroke="#492f19" stroke-width="11"/>
          <path d="M150 150V45" stroke="#ffd15b" stroke-width="7"/>
          <path d="M149 148V45" stroke="#fff1ac" stroke-width="2"/>
        </g>
        <g class="answer">
          <path id="angle-trace" fill="none" stroke="#72f1d5" stroke-width="5"/>
          <g id="angle-solution">
            <path d="M150 150V21" stroke="#081932" stroke-width="7"/>
            <path d="M150 150V21" stroke="#72f1d5" stroke-width="4"/>
            <path d="M150 11l10 10-10 10-10-10Z" fill="#72f1d5" stroke="#091b33" stroke-width="3"/>
          </g>
        </g>
        <g id="angle-grip">
          <circle class="halo" cx="150" cy="45" r="26" fill="#ffdf7d" fill-opacity=".28"/>
          <circle cx="150" cy="45" r="16" fill="url(#brass)" stroke="#091b33" stroke-width="3"/>
          <circle cx="150" cy="45" r="8" fill="#914819"/>
          <circle cx="150" cy="45" r="5" fill="#fff1b2"/>
        </g>
      </g>
      <circle cx="150" cy="150" r="13" fill="#fff9eb" stroke="#091b33" stroke-width="4"/>
      <circle cx="150" cy="150" r="6" fill="#486987"/>
    </svg>
  </div>
  <div class="actions" id="angle-controls">
    <div>
      <button class="arrow left" id="angle-left" aria-label="Turn left one degree"><i></i><i></i></button>
      <button class="arrow left fine" id="angle-left-fine" aria-label="Turn left one tenth of a degree"><i></i></button>
      <button class="arrow fine" id="angle-right-fine" aria-label="Turn right one tenth of a degree"><i></i></button>
      <button class="arrow" id="angle-right" aria-label="Turn right one degree"><i></i><i></i></button>
    </div>
    <button class="primary" id="instinct-submit">Lock in</button>
  </div>
  <div class="actions" id="angle-review" hidden>
    <div id="angle-readings">
      <p><i></i>Yours<strong id="angle-choice"></strong></p>
      <p><i></i>Target<strong id="angle-target"></strong></p>
    </div>
    <button class="primary" id="angle-again">Next angle</button>
  </div>
  <p class="sr-only" id="angle-keys">Arrow keys turn one degree. Hold Shift for tenths. Page Up or Down turns ten degrees. Enter locks in. Escape cancels a drag.</p>
</div>`

const el=(id:string)=>document.getElementById(id)!
const board=el('instinct-board')
const buttons=document.querySelectorAll<HTMLButtonElement>('#angle-controls button')
const degrees=(n:number)=>n+'°'
const rotate=(id:string,n:number)=>el(id).setAttribute('transform','rotate('+n+' 150 150)')
const positions=['top','upper right','right','lower right','bottom','lower left','left','upper left']
const sector=(bearing:number)=>Math.round(turn(bearing)/45)%8
let seed:number,round:ReturnType<typeof angleRound>,choice:number
let locked=false
type Grip={id:number,start:number,offset:number,x:number,y:number,dragged:boolean}
let grip:Grip|null=null

// Screen bearings start at north. Never collapse the long arc into its complement.
function point(a:number,r:number){
  const t=a*Math.PI/180
  return (150+r*Math.sin(t)).toFixed(4)+' '+(150-r*Math.cos(t)).toFixed(4)
}
function arc(from:number,delta:number,r:number){
  return 'A'+r+' '+r+' 0 '+(Math.abs(delta)>180?1:0)+' '+(delta>0?1:0)+' '+point(from+delta,r)
}
function place(n:number){
  choice=turn(n)
  rotate('angle-hand',choice)
  rotate('angle-grip',choice)
  const curve=choice?arc(0,choice,87):''
  el('angle-sector').setAttribute('d','M150 150L150 63'+curve+'Z')
  el('angle-sweep').setAttribute('d','M150 63'+curve)
  el('angle-arrow').style.visibility=choice>24?'visible':'hidden'
  rotate('angle-arrow',choice*.54)
  // Announce the same coarse landmarks as the game, never a live protractor.
  const at=sector(round.base+choice)
  board.setAttribute('aria-valuenow',String(at))
  board.setAttribute('aria-valuetext','Gold hand at '+positions[at])
}

function showResult(done:boolean){
  locked=done
  board.classList.toggle('locked',done)
  el('angle-prompt').hidden=el('angle-controls').hidden=done
  el('angle-result').hidden=el('angle-review').hidden=!done
}
function begin(next:number){
  seed=next
  round=angleRound('create',seed)
  showResult(false)
  el('angle-request').textContent=degrees(round.target)
  for(const id of ['angle-choice','angle-target','angle-score','angle-error'])el(id).textContent=''
  el('angle-solution').removeAttribute('transform')
  el('angle-trace').removeAttribute('d')
  board.tabIndex=0
  board.setAttribute('role','slider')
  board.setAttribute('aria-label','Angle dial. White hand at '+positions[sector(round.base)])
  board.setAttribute('aria-describedby','angle-prompt angle-keys')
  board.setAttribute('aria-valuemin','0')
  board.setAttribute('aria-valuemax','7')
  rotate('angle-origin',round.base)
  place(round.start)
}
function submit(){
  if(locked||grip)return
  const score=trialScore({kind:'create',seed},choice)
  if(score===null)return
  const delta=angleCorrection(choice,round.target)
  el('angle-score').textContent=String(score)
  el('angle-choice').textContent=degrees(choice)
  el('angle-target').textContent=degrees(round.target)
  el('angle-error').textContent=delta===0?'Exact match':
    degrees(Math.abs(delta))+' off · Turn '+(delta<0?'left':'right')
  rotate('angle-solution',round.target)
  const trace=el('angle-trace')
  if(delta){
    const length=String(Math.abs(delta)*Math.PI*129/180)
    trace.style.setProperty('--length',length)
    trace.setAttribute('stroke-dasharray',length)
    trace.setAttribute('d','M'+point(choice,129)+arc(choice,delta,129))
  }
  board.tabIndex=-1
  board.setAttribute('role','img')
  board.setAttribute('aria-label','Your angle '+degrees(choice)+'. Target '+degrees(round.target))
  for(const k of ['describedby','valuemin','valuemax','valuenow','valuetext'])board.removeAttribute('aria-'+k)
  showResult(true)
  el('angle-verdict').focus({preventScroll:true})
}

function held(active:boolean){
  board.classList.toggle('held',active)
  buttons.forEach(button=>{button.disabled=active})
}
function release(cancel:boolean){
  if(!grip)return
  const {id,start}=grip
  grip=null
  if(cancel)place(start)
  held(false)
  if(board.hasPointerCapture(id))board.releasePointerCapture(id)
}
function pointer(e:PointerEvent){
  const down=e.type==='pointerdown',up=e.type==='pointerup'
  if(locked||!e.isPrimary)return
  if(down?grip!==null||e.button!==0:e.pointerId!==grip?.id)return
  const rect=board.getBoundingClientRect()
  if(!rect.width||!rect.height){release(true);return}
  const x=e.clientX-rect.left,y=e.clientY-rect.top
  const bearing=angleAt(x,y,rect.width,round.base)
  if(down){
    board.setPointerCapture(e.pointerId)
    board.focus({preventScroll:true})
    const a=(round.base+choice)*Math.PI/180
    const dx=x-rect.width*(.5+.35*Math.sin(a)),dy=y-rect.height*(.5-.35*Math.cos(a))
    // A grab near the rim of the knob carries the original offset. A tap
    // still means the exact point touched, even when very close to the knob.
    const near=Math.hypot(dx,dy)<Math.max(16,rect.width*.055)
    const offset=near&&bearing!==null?angleCorrection(bearing,choice):0
    grip={id:e.pointerId,start:choice,offset,x,y,dragged:false}
    held(true)
  }
  if(!grip)return
  if(Math.hypot(x-grip.x,y-grip.y)>3)grip.dragged=true
  if(bearing!==null)place(bearing+(up&&!grip.dragged?0:grip.offset))
  if(up)release(false)
}
board.addEventListener('pointerdown',pointer)
board.addEventListener('pointermove',pointer)
board.addEventListener('pointerup',pointer)
const lost=(e:PointerEvent)=>{if(e.pointerId===grip?.id)release(true)}
board.addEventListener('lostpointercapture',lost)
board.addEventListener('pointercancel',lost)
window.addEventListener('blur',()=>release(true))
window.addEventListener('resize',()=>release(true))
document.addEventListener('visibilitychange',()=>release(true))

function step(amount:number){
  if(!locked&&!grip)place(choice+amount)
}
board.addEventListener('keydown',e=>{
  if(locked||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
  if(e.key==='Escape'&&grip){e.preventDefault();release(true);return}
  if(e.key==='Enter'){e.preventDefault();if(!e.repeat)submit();return}
  const dir=e.key==='ArrowRight'||e.key==='ArrowUp'?1:e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:0
  const delta=e.key==='PageUp'?10:e.key==='PageDown'?-10:dir*(e.shiftKey ? .1 : 1)
  if(delta){e.preventDefault();step(delta)}
})
el('angle-left').onclick=()=>step(-1)
el('angle-left-fine').onclick=()=>step(-.1)
el('angle-right-fine').onclick=()=>step(.1)
el('angle-right').onclick=()=>step(1)
el('instinct-submit').onclick=submit
el('angle-again').onclick=()=>{
  if(!locked)return
  // A coprime stride visits every whole degree before returning to 137.
  begin((seed+137)%360)
  board.focus({preventScroll:true})
}
begin(137)
