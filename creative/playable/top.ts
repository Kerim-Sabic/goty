import {top, topMark, topName, topScope, topTurns, topValue, type TopSide} from '../../packages/game-core/top.ts'
import {topInsight} from '../../packages/game-core/topInsight.ts'

declare function asset(path:string):string

const questions = {
  area:'Which state is bigger?', mass:'Which element is heavier?',
  birth:'Who was born first?', views:'Which page got more views?'
}
const style = document.createElement('style')
style.textContent = `
#weigh{display:grid;gap:clamp(11px,2.1vh,20px);text-align:center;grid-template-columns:minmax(0,1fr);padding-top:clamp(10px,16vh - 80px,56px)}
#weigh [hidden]{display:none}
#weigh h1{font-size:clamp(23px,6vw,29px);letter-spacing:-.02em}
#weigh .sub{color:#c3dbee;font-size:15px;margin-top:4px}
#run{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px}
#score{color:#ffdc80}
#steps{display:flex;flex:1;gap:4px}
#steps i{height:6px;flex:1;border-radius:6px;background:#08243e;box-shadow:0 1px #5993a4}
#steps .now{background:#fff1be}
#steps .win{background:#66e4ce}
#steps .miss{background:#ff9286}
#balance{position:relative;overflow:clip;justify-self:center;aspect-ratio:1;width:min(97%,clamp(194px,38vh,330px));
  isolation:isolate;user-select:none;-webkit-user-select:none;container-type:inline-size;
  background:radial-gradient(ellipse at 50% 45%,#4ccfb634,transparent 70%)}
#balance:after{position:absolute;content:"";inset:90% 15% 0;z-index:-1;
  background:radial-gradient(ellipse,#001629 12%,transparent 69%)}
#balance img,#beam,#balance .pan{display:block;position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}
#beam{transform-origin:50% 22.96875%;transform:rotate(var(--tilt));--tilt:0deg}
#beam .pan{transform-origin:var(--pivot) 25.15625%;transform:rotate(calc(-1 * var(--tilt)))}
#beam,#balance .pan{transition:transform .34s cubic-bezier(.2,1.42,.4,1)}
#balance label{position:absolute;left:var(--pivot);top:53.027%;width:23.05%;aspect-ratio:1;transform:translate(-50%,-50%);
  border-radius:50%;display:grid;place-items:center;pointer-events:auto;cursor:pointer;touch-action:manipulation;
  color:#fff9eb;background:linear-gradient(145deg,#486687,#233859 48%,#12253f);
  font:800 9.5cqi/1 Bricolage,sans-serif}
#balance label.long{font-size:7.2cqi}
#weigh.revealed label{cursor:default}
#balance label.winner{color:#09243b;background:linear-gradient(145deg,#b6f9e6,#66e4ce 46%,#2aa89e)}
#sides{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch}
#sides button{display:flex;flex-direction:column;min-height:86px;padding:10px 6px;gap:5px;
  font:800 clamp(17px,5.2vw,22px)/1.12 Bricolage,sans-serif;overflow-wrap:anywhere;text-wrap:balance}
#sides button.compact{font-size:clamp(15px,4.1vw,18px)}
#sides button:disabled{opacity:1;background:#102c48;border-color:#365974;box-shadow:none}
#sides button.winner{background:#123d47;border-color:#66e4ce;box-shadow:inset 0 0 0 1px #66e4ce}
#sides small{font:700 clamp(15px,4.4vw,18px)/1.14 Onest,sans-serif;color:#d6e8f8}
#sides .winner small{color:#87f6df}
#sides .winner span:before{content:"✓ ";color:#87f6df}
#tip{font-weight:700}
#feedback{display:grid;grid-template-columns:1fr auto;text-align:left;align-items:center;gap:10px}
#feedback strong{font:800 19px/1.15 Bricolage,sans-serif;color:#83f6d9}
#feedback strong.miss{color:#ffb1a1}
#feedback button{min-height:52px}
@media(max-height:590px){#weigh{gap:10px;padding-top:10px}#sides button{min-height:76px}}
@media(max-height:355px) and (min-width:448px){
 #weigh{grid-template-columns:194px minmax(0,1fr);align-items:center;gap:5px 10px;padding-top:0}
 #balance{width:194px;grid-column:1;grid-row:1/5}
 #run{font-size:14px;gap:6px}
 #weigh h1{font-size:19px}
 #weigh .sub{font-size:13px;margin-top:2px}
 #sides{gap:6px}
 #sides button,#sides button.compact{font-size:15px;min-height:60px;padding:6px 3px}
 #sides small{font-size:14px}
 #tip,#feedback strong{font-size:15px}
 #feedback{gap:4px}
 #feedback button{min-height:44px;font-size:15px;padding:6px}
}
@media(forced-colors:active){#sides button.winner{border:3px double Highlight}#balance label{background:Canvas;color:CanvasText}}
`
document.head.append(style)

const root = document.getElementById('game')!
// The beam and hangers share the game's 5.12-unit orthographic artboard.
// Rotate at the hub, then counter-rotate each pan at its own pin.
root.innerHTML = `
<section id="weigh" aria-labelledby="question">
  <div id="run"><span id="pair"></span><span id="steps" aria-hidden="true"></span><span id="score"></span></div>
  <header><h1 id="question"></h1><p id="scope" class="sub"></p></header>
  <div id="balance" aria-hidden="true">
    <img id="base" alt="">
    <div id="beam">
      <img id="arm" alt="">
      <div class="pan" style="--pivot:18.7109375%"><img id="left" alt=""><label for="top-left"></label></div>
      <div class="pan" style="--pivot:81.2890625%"><img id="right" alt=""><label for="top-right"></label></div>
    </div>
  </div>
  <div id="sides">
    <button id="top-left" aria-keyshortcuts="ArrowLeft" type="button"><span></span><small></small></button>
    <button id="top-right" aria-keyshortcuts="ArrowRight" type="button"><span></span><small></small></button>
  </div>
  <div id="rules"><p id="tip">Pick one. The winner stays.</p>
    <p class="sub">10 points per win. First miss ends the run.</p></div>
  <div id="feedback" hidden>
    <div><strong id="verdict"></strong><p class="sub" id="difference"></p></div>
    <button id="top-next" type="button" class="primary"></button>
  </div>
  <p id="spoken" role="status" class="sr-only" aria-atomic="true"></p>
</section>`
const el = (id:string) => document.getElementById(id)!
const buttons = root.querySelectorAll<HTMLButtonElement>('#sides button')
const labels = root.querySelectorAll('label')
const next = el('top-next') as HTMLButtonElement
const sides = [0,1] as const
const art = [asset('top/base.webp'), asset('top/arm.webp'), asset('top/left.webp'), asset('top/right.webp')]
root.querySelectorAll('img').forEach((img,i) => { img.src=art[i]; img.draggable=false })

let seed = 24
let round = top.generate(seed,'easy','en','endless')
let turns = topTurns(round)
const steps = turns.map(() => el('steps').appendChild(document.createElement('i')))
const picks:TopSide[] = []
let panel = 0
let started = performance.now()
let answered = false
let ended = false
let revealedAt = -Infinity
let pending = false

function name(side:TopSide) {
  return topName(turns[panel].pair[side],'en')
}
function value(side:TopSide) {
  return topValue(round.kind,turns[panel].pair[side].value)
}
function showPair() {
  const turn = turns[panel]
  const picked = picks[panel]
  const correct = answered && picked===turn.winner
  const {kind} = round
  const insight = answered ? topInsight(kind,turn,'en') : null
  const angle = insight ? (turn.winner===0 ? -insight.tilt : insight.tilt) : 0
  el('beam').style.setProperty('--tilt',angle+'deg')
  el('weigh').classList.toggle('revealed',answered)
  el('pair').textContent = 'Pair '+(panel+1)+' of '+turns.length
  el('question').textContent = questions[kind]
  el('scope').textContent = topScope[kind].en
  steps.forEach((s,i) => {
    s.className = i<panel ? 'win' : i>panel ? '' : !answered ? 'now' : correct ? 'win' : 'miss'
  })
  const compact = turn.pair.some(f => f.en.length>14 || f.en.split(' ').some(s=>s.length>10))
  for (const side of sides) {
    const b = buttons[side]
    const title = name(side)
    const known = answered || (panel>0 && turns[panel-1].winner===side)
    const winner = answered && side===turn.winner
    const symbol = topMark(turn.pair[side],'en')
    labels[side].textContent = symbol
    labels[side].classList.toggle('long',symbol.length>2)
    labels[side].classList.toggle('winner',winner)
    b.classList.toggle('compact',compact)
    b.classList.toggle('winner',winner)
    b.querySelector('span')!.textContent = title
    const amount = b.querySelector('small')!
    amount.hidden = !known
    amount.textContent = known ? value(side) : ''
    b.setAttribute('aria-label',title+(known ? ', '+value(side) : '')+(winner ? ', winner' : '')+
      (picked===side ? ', your pick' : ''))
    b.disabled = answered
  }
  el('rules').hidden = answered
  el('feedback').hidden = !answered
  if (!insight) {
    el('score').textContent = (10*panel)+' pts'
    el('spoken').textContent = 'Pair '+(panel+1)+'. '+questions[kind]+' '+name(0)+' or '+name(1)+'?'
    return
  }
  const input = {round, moves:{picks}, elapsedMs:Math.floor(performance.now()-started)}
  // The core accepts completed runs only. Show the real running tally between turns.
  if (ended && !top.validate(input)) throw new Error('Incomplete comparison run')
  const score = ended ? top.score(input) : 10*picks.length
  el('score').textContent = score+' pts'
  el('verdict').classList.toggle('miss',!correct)
  el('verdict').textContent = !correct ? 'Missed · '+score+' total'
    : ended ? 'Perfect! · '+score+' pts' : 'Correct! +10'
  el('difference').textContent = insight.text
  next.textContent = ended ? 'Play again' : 'Next pair'
  el('spoken').textContent = [el('verdict').textContent,name(turn.winner)+' wins',
    name(0)+' '+value(0),name(1)+' '+value(1),el('difference').textContent].join('. ')
  next.focus()
}
function choose(side:TopSide) {
  if (answered) return
  answered = true
  picks.push(side)
  ended = side!==turns[panel].winner || picks.length===turns.length
  function reveal() {
    // A very early input is accepted once, without inventing elapsed time.
    const remaining = started+60*picks.length-performance.now()
    if (remaining>0) { setTimeout(reveal, Math.ceil(remaining)); return }
    revealedAt = performance.now()
    showPair()
  }
  reveal()
}
function advance() {
  if (!answered || pending || el('feedback').hidden) return
  // Preserve one fast Next press while the comparison is settling.
  pending = true
  const delay = 160-(performance.now()-revealedAt)
  if (delay>0) setTimeout(proceed,delay)
  else proceed()
}
function proceed() {
  pending = false
  if (ended) {
    round = top.generate(++seed,'easy','en','endless')
    turns = topTurns(round)
    picks.length = 0
    panel = 0
    started = performance.now()
  } else panel++
  answered = ended = false
  showPair()
  buttons[0].focus()
}
for (const side of sides) buttons[side].onclick = () => choose(side)
next.onclick = advance
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return
  if (e.repeat && ['Enter',' ','ArrowLeft','ArrowRight'].includes(e.key)) { e.preventDefault(); return }
  if (!answered && (e.key==='ArrowLeft' || e.key==='ArrowRight')) {
    e.preventDefault()
    choose(e.key==='ArrowLeft' ? 0 : 1)
  }
})
showPair()
