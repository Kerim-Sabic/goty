import {clamp} from '../../packages/game-core/common.ts'
import {touchdown, touchdownPlace, greatCircleKm, along, wrap, type TouchdownMoves as Point} from '../../packages/game-core/touchdown.ts'

declare function asset(path:string):string

const style = document.createElement('style')
style.textContent = `
#flight{display:grid;gap:clamp(13px,2.5vh,22px);text-align:center;padding-top:clamp(18px,18vh - 70px,92px);color:#fff9eb}
#flight [hidden]{display:none}
#flight .eyebrow{font-weight:800;font-size:14px;color:#ffdb7c;letter-spacing:.1em;text-transform:uppercase}
#city{font-size:clamp(29px,8vw,38px);margin:2px 0 6px}
#instruction,#flight .secondary{color:#c8deef;font-size:15px}
#atlas{position:relative;aspect-ratio:2;isolation:isolate;touch-action:none;user-select:none;
  -webkit-user-select:none;cursor:crosshair;overflow:clip;overflow-clip-margin:14px;margin:3px}
#atlas[aria-disabled=true]{cursor:default;touch-action:auto}
#atlas:focus-visible{outline-offset:6px}
#atlas *{pointer-events:none}
#ocean{position:absolute;inset:0;overflow:hidden;border-radius:12px;background:#126cc1;
  box-shadow:0 0 0 2px #6ca7c5,0 0 0 5px #08223b,0 9px 18px #01132477}
#earth{position:absolute;background-size:50% 100%;background-repeat:repeat-x}
#route{position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 1px 1px #081b3b)}
#atlas .mark{position:absolute;width:0;height:0}
#atlas .mark img{position:absolute;width:clamp(34px,10vw,44px);left:0;bottom:0;transform:translate(-50%,2.5%);filter:drop-shadow(0 2px 2px #04193288)}
#atlas .mark::before{content:"";position:absolute;left:-6px;top:-6px;width:8px;height:8px;border:2px solid white;
  background:#f95255;box-shadow:0 0 0 2px #102136;border-radius:100%}
#atlas #target::before{background:#34dfbd}
#loupe{position:absolute;width:clamp(70px,22vw,94px);aspect-ratio:1;border-radius:50%;border:3px solid #fff4cd;
  box-shadow:0 0 0 2px #0c2442,0 4px 8px #03233899;background-color:#08223b;background-repeat:repeat-x;top:7%}
#loupe::after{content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:8px;height:8px;
  border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1.5px #041e37,inset 0 0 0 1px #041e37}
#flight .controller{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:5px}
#flight .controller button{font-size:24px;width:46px;padding:4px}
#fix{font-variant-numeric:tabular-nums;font-size:clamp(15px,4.6vw,19px);font-weight:700}
#drop{font-size:20px;min-height:54px;gap:9px}
#drop img{width:32px}
#notice{display:flex;justify-content:space-evenly;align-items:center;gap:6px;flex-wrap:wrap}
#notice strong{display:block;font:800 clamp(23px,6.5vw,30px)/1.2 Bricolage,sans-serif}
#points{color:#ffda72}
#again{display:grid;grid-template-columns:1fr 1.25fr;gap:9px}
#again button{min-height:50px}
#flight .help{font-size:14px;color:#bdd1e9}
@media(max-height:580px){#flight{gap:13px;padding-top:12px}}
@media(max-height:355px) and (min-width:448px){
 #flight{grid-template-columns:56% minmax(0,1fr);align-items:center;gap:6px 12px;padding-top:0}
 #destination{grid-column:1/-1}
 #city{font-size:23px;display:inline;margin-left:7px}
 #destination .eyebrow{display:inline}
 #keys{display:none}
 #aim,#arrival,#again{gap:5px}
 #flight .controller{grid-template-columns:1fr 1fr}
 #flight .controller button{width:100%}
 #fix{grid-column:1/-1;grid-row:1;font-size:14px}
 #drop,#again button{min-height:44px;padding:5px 8px;font-size:16px}
 #drop img{width:26px}
 #atlas .mark img{width:32px}
 #again{grid-template-columns:1fr}
 #notice{padding:4px 7px;gap:1px;border-radius:12px}
 #notice>div{display:flex;align-items:center;justify-content:space-between;width:100%}
 #notice strong{font-size:16px}#notice .secondary{font-size:13px}
}
`
document.head.append(style)

const root = document.getElementById('game')!
root.innerHTML = `
<section id="flight" aria-labelledby="city">
  <header id="destination">
    <p class="eyebrow">Land in</p>
    <h1 id="city"></h1>
    <p id="instruction"></p>
  </header>
  <div id="atlas" tabindex="0" role="application" aria-label="World map" aria-describedby="fix keys"
       aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Enter">
    <div id="ocean"><div id="earth"></div>
      <svg id="route" viewBox="0 0 360 180" aria-hidden="true" fill="none" stroke-linecap="round">
        <path stroke="#10253c" stroke-width="4"></path>
        <path stroke="#fff1a3" stroke-width="2.5" stroke-dasharray="4 4"></path>
      </svg>
    </div>
    <span class="mark" id="pin"><img alt="" draggable="false"></span>
    <span class="mark" id="target" hidden><img alt="" draggable="false"></span>
    <span id="loupe" aria-hidden="true" hidden></span>
  </div>
  <div id="aim" class="stack">
    <div class="controller">
      <button id="less" type="button" aria-label="Zoom out">−</button>
      <output id="fix" aria-label="Pin coordinates" aria-atomic="true"></output>
      <button id="more" type="button" aria-label="Zoom in">+</button>
    </div>
    <button type="button" class="primary" id="drop"><img alt="">Land here</button>
    <p id="keys" class="help">Arrow keys move. Shift for fine aim.</p>
  </div>
  <div id="arrival" class="stack" hidden>
    <div role="status" aria-atomic="true" id="notice" class="panel">
      <div><span class="secondary">Distance</span><strong id="distance"></strong></div>
      <div><span class="secondary">Score</span><strong id="points"></strong></div>
    </div>
    <div id="again">
      <button id="retry" type="button">Try again</button>
      <button id="next-city" type="button" class="primary" aria-describedby="notice">Next city</button>
    </div>
  </div>
</section>`
const el = (id:string) => document.getElementById(id)!
const atlas = el('atlas')
const earth = el('earth')
const loupe = el('loupe')
const minus = el('less') as HTMLButtonElement
const plus = el('more') as HTMLButtonElement
earth.style.backgroundImage = 'url("' + asset('touchdown/overview.webp') + '")'
loupe.style.backgroundImage = earth.style.backgroundImage
el('pin').querySelector('img')!.src = asset('touchdown/pin.webp')
el('target').querySelector('img')!.src = asset('touchdown/flag.webp')
el('drop').querySelector('img')!.src = asset('games/parachute.webp')

let seed = 13
let round = touchdown.generate(seed, 'easy', 'en', 'endless')
let pin = {...round.start}
let started = performance.now()
let landed = false
let drag: {id:number, start:Point} | null = null
let zoom = 1, west = -180, north = 90

function coordinates(p:Point, decimals=1) {
  return Math.abs(p.lat).toFixed(decimals)+'° '+(p.lat<0?'S':'N')+'  ·  '+
    Math.abs(p.lon).toFixed(decimals)+'° '+(p.lon<0?'W':'E')
}

// The overview is the game's entire 2:1 equirectangular atlas. Two adjacent
// copies let the same crop span the date line without a break in the route.
const eastward = (degrees:number) => wrap(degrees-180)+180
const x = (p:Point) => eastward(p.lon-west)*zoom/360
const y = (p:Point) => (north-p.lat)*zoom/180
function frame(center:Point, level:number) {
  zoom = level
  west = wrap(center.lon-180/zoom)
  north = clamp(center.lat+90/zoom, 180/zoom-90, 90)
  earth.style.width = 200*zoom+'%'
  earth.style.height = 100*zoom+'%'
  earth.style.left = -(west+180)*zoom/3.6+'%'
  earth.style.top = -(90-north)*zoom/1.8+'%'
  minus.disabled = zoom === 1
  plus.disabled = zoom === 4
}
function marker(id:string, p:Point, below=false) {
  const mark = el(id)
  mark.style.left = 100*x(p)+'%'
  mark.style.top = 100*y(p)+'%'
  const flip = y(p)<.22 || (below && y(p)<.78)
  mark.style.transform = 'scale('+(id==='target' && x(p)>.9 ? -1 : 1)+','+(flip ? -1 : 1)+')'
}
function aim(p:Point) {
  pin = p
  marker('pin', p)
  el('fix').textContent = coordinates(pin, zoom>1 ? 2 : 1)
  // The magnifier follows the contact on the opposite side of the map.
  loupe.hidden = !drag
  if (drag) {
    const width = atlas.clientWidth * zoom * 2.5
    loupe.style.left = x(pin)<.5 ? 'auto' : '4%'
    loupe.style.right = x(pin)<.5 ? '4%' : 'auto'
    loupe.style.backgroundSize = width+'px auto'
    const r = loupe.clientWidth/2
    loupe.style.backgroundPosition = (r-width*(pin.lon+180)/360)+'px '+(r-width*(90-pin.lat)/360)+'px'
  }
}
function magnify(factor:number) {
  if (landed || drag) return
  const z = clamp(zoom*factor, 1, 4)
  frame(z===1 ? {lat:0,lon:0} : pin, z)
  aim(pin)
  atlas.focus({preventScroll:true})
}
minus.onclick = () => magnify(.5)
plus.onclick = () => magnify(2)

function point(e:PointerEvent) {
  const r = atlas.getBoundingClientRect()
  const u = clamp((e.clientX-r.left)/r.width, 0, 1-1e-9)
  const v = clamp((e.clientY-r.top)/r.height, 0, 1)
  return {lon:wrap(west+u*360/zoom), lat:clamp(north-v*180/zoom,-90,90)}
}
atlas.onpointerdown = e => {
  if (landed || drag || !e.isPrimary || e.button!==0) return
  atlas.setPointerCapture(e.pointerId)
  drag = {id:e.pointerId, start:pin}
  aim(point(e))
}
atlas.onpointermove = e => { if (drag?.id===e.pointerId) aim(point(e)) }
atlas.onpointerup = e => {
  if (drag?.id!==e.pointerId) return
  drag = null
  aim(point(e))
}
function cancelDrag() {
  if (!drag) return
  const p = drag.start
  drag = null
  aim(p)
}
atlas.onpointercancel = atlas.onlostpointercapture = e => {
  if (drag?.id===e.pointerId) cancelDrag()
}
window.addEventListener('blur', cancelDrag)
window.addEventListener('resize', cancelDrag)

atlas.onkeydown = e => {
  if (landed || drag || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
  // At full zoom a keyboard player can aim within 5 km even at the equator.
  const step = e.shiftKey ? 1/(zoom*zoom) : 6/zoom
  const p = {...pin}
  switch (e.key) {
    case 'ArrowUp': p.lat = clamp(p.lat+step,-90,90); break
    case 'ArrowDown': p.lat = clamp(p.lat-step,-90,90); break
    case 'ArrowLeft': p.lon = wrap(p.lon-step); break
    case 'ArrowRight': p.lon = wrap(p.lon+step); break
    case '+': case '=': e.preventDefault(); magnify(2); return
    case '-': e.preventDefault(); magnify(.5); return
    case 'Enter': e.preventDefault(); if (!e.repeat) land(); return
    default: return
  }
  e.preventDefault()
  if (zoom>1 && (x(p)>1 || y(p)<0 || y(p)>1)) frame(p, zoom)
  aim(p)
}

function reveal(place:Point) {
  const route = Array.from({length:65}, (_,i) => along(pin, place, i/64))
  const low = Math.min(...route.map(p => p.lat)), high = Math.max(...route.map(p => p.lat))
  const delta = wrap(place.lon-pin.lon)
  const span = Math.max(Math.abs(delta), 2*(high-low))
  frame({lon:pin.lon+delta/2, lat:(low+high)/2}, span<=63 ? 4 : span<=126 ? 2 : 1)
  const d = route.map((p,i) => (i ? 'L' : 'M')+(x(p)*360)+' '+(y(p)*180)).join(' ')
  el('route').querySelectorAll('path').forEach(path => path.setAttribute('d', d))
  marker('pin', pin, Math.abs(x(pin)-x(place))<.09)
  marker('target', place)
  el('target').hidden = false
}

// One physical double tap can span two different screens. Ignore its second
// activation at the same spot without delaying a deliberate press elsewhere.
let lastPress:MouseEvent | undefined
function repeated(e?:MouseEvent) {
  const prev = lastPress
  if (e?.detail && prev?.detail && e.timeStamp-prev.timeStamp<280 &&
      Math.hypot(e.clientX-prev.clientX,e.clientY-prev.clientY)<20) return true
  lastPress = e
  return false
}
function land(e?:MouseEvent) {
  if (landed || drag || repeated(e)) return
  const input = {round, moves:pin, elapsedMs:Math.round(performance.now()-started)}
  if (!touchdown.validate(input)) return
  landed = true
  const place = touchdownPlace(round)
  const km = Math.round(greatCircleKm(pin, place))
  reveal(place)
  atlas.tabIndex = -1
  atlas.setAttribute('aria-disabled', 'true')
  atlas.setAttribute('aria-label', 'Landing at '+coordinates(pin)+'. Flag at '+coordinates(place))
  atlas.removeAttribute('aria-describedby')
  el('instruction').textContent = 'Flag · '+coordinates(place)
  el('aim').hidden = true
  el('arrival').hidden = false
  el('distance').textContent = km.toLocaleString('en-US')+' km'
  el('points').textContent = touchdown.score(input)+' / 100'
  el('next-city').focus()
}
function play(next:boolean) {
  if (next) {
    const prev = round.qid
    do { round = touchdown.generate(++seed, 'easy', 'en', 'endless') } while (round.qid===prev)
  }
  landed = false
  started = performance.now()
  el('city').textContent = touchdownPlace(round).names.en
  el('instruction').textContent = 'Tap or drag the pin. Zoom for detail.'
  atlas.tabIndex = 0
  atlas.removeAttribute('aria-disabled')
  atlas.setAttribute('aria-label', 'World map. Land in '+el('city').textContent)
  atlas.setAttribute('aria-describedby', 'fix keys')
  el('target').hidden = el('arrival').hidden = true
  el('route').querySelectorAll('path').forEach(path => path.removeAttribute('d'))
  el('aim').hidden = false
  frame({lat:0,lon:0}, 1)
  aim({...round.start})
}
function replay(next:boolean,e:MouseEvent) {
  if (!landed || repeated(e)) return
  play(next)
  atlas.focus()
}
root.addEventListener('keydown', e => {
  if (e.repeat && (e.key==='Enter' || e.key===' ')) e.preventDefault()
})
el('drop').onclick = land
el('retry').onclick = e => replay(false,e)
el('next-city').onclick = e => replay(true,e)
play(false)
