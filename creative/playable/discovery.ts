// Untimed invitation. Each score comes directly from the issued guest rules.
import {type Locale} from '../../packages/game-core/common.ts'
import {dealDiscovery,discoveryIds,discoveryPanel,discoveryOffer,discoveryResult} from '../../packages/game-core/rare.ts'
declare function asset(path:string):string

const portraits={host:asset('grandstand/host.webp'),think:asset('grandstand/think.webp'),ovation:asset('grandstand/ovation.webp')}
const ui={
 en:['Practice','Your answer','Check','Next question','Try a rarer answer. Keep your best score.','Rarity estimate','Try another answer','Count as','Not on this list. Try another answer.','Already found. Try a different one.','Best','Language','Yes','No','Beat # points?'],
 bs:['Vježba','Tvoj odgovor','Provjeri','Novo pitanje','Traži rjeđi odgovor. Računa se najbolji rezultat.','Procjena rijetkosti','Pokušaj ponovo','Računaj kao','Nije na spisku. Pokušaj ponovo.','Već pronađeno. Probaj nešto drugo.','Najbolje','Jezik','Da','Ne','Više od #?'],
 hr:['Vježba','Tvoj odgovor','Provjeri','Novo pitanje','Nađi rjeđi odgovor. Računa se najbolji rezultat.','Procjena rijetkosti','Pokušaj ponovno','Računaj kao','Nije na popisu. Pokušaj ponovno.','Već pronađeno. Probaj nešto drugo.','Najbolje','Jezik','Da','Ne','Više od #?'],
 sr:['Вежба','Твој одговор','Провери','Ново питање','Нађи ређи одговор. Рачуна се најбољи резултат.','Процена реткости','Покушај поново','Рачунај као','Није на списку. Покушај поново.','Већ пронађено. Пробај нешто друго.','Најбоље','Језик','Да','Не','Више од #?'],
}
const css=document.createElement('style')
css.textContent=`
body{background:radial-gradient(ellipse 95% 65% at 50% 60%,#222042,#10112c 64%,#0b0c24) fixed;color:#fffaea}
main{max-width:500px;padding-bottom:12px}
.brand{justify-content:flex-start;gap:7px;font-size:clamp(12px,3.65vw,15px);height:58px;padding-block:0}
.brand b{font-size:clamp(16px,4.3vw,21px);color:#ffd47b}
#language{order:4;margin-left:auto;background:#242341;color:#fff6df;border:1px solid #777299;
 border-radius:13px;min-height:44px;min-width:52px;text-align:center;font-weight:750;padding:0 4px}
#game{display:grid;gap:clamp(10px,2.5dvh,28px);align-items:center}
#lead{display:grid;gap:9px;min-width:0}
#play:has(#accept:not([hidden])) #next{display:none}
#play{display:grid;gap:14px;align-items:center;align-content:center;text-align:center;min-width:0}
#scene{position:relative;isolation:isolate;width:min(100%,max(144px,calc((100dvh - 390px)*1.77)));margin:auto;aspect-ratio:16/9;background:#0b0c24;
 overflow:hidden;border-radius:20px;box-shadow:0 1px 0 #ffd47b61,0 9px 22px #08061966}
#scene img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0}
#scene[data-mood=host] .host,#scene[data-mood=think] .think,#scene[data-mood=ovation] .ovation{opacity:1}
#scene::after{content:"";position:absolute;inset:0;background:linear-gradient(#0b0c24a0,transparent 14%,transparent 78%,#0b0c24ed)}
#meter{display:block;width:100%;height:7px}
#meta{display:flex;align-items:center;justify-content:space-between;font-size:14px;color:#ffd47b;font-weight:750}
#progress::before{content:"✦";margin-right:6px}
#streak{font-variant-numeric:tabular-nums;color:#78eed6}
#question{font-size:clamp(23px,7vw,32px);line-height:1.08;letter-spacing:-.025em}
#status{min-height:68px;padding:8px 10px;border-radius:16px;background:#151531;color:#d7daf6;
 display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;font-size:16px;line-height:1.15}
#status strong{color:#ffd47b;font:800 22px/1.1 Bricolage,sans-serif;overflow-wrap:anywhere;max-width:100%}
#status output{color:#78eed6;font-weight:800;font-variant-numeric:tabular-nums}
#play form{display:grid;gap:8px;grid-template-columns:minmax(0,1fr) auto}
#word{color:#fffaea;background:#1b1d38;border-radius:14px;min-height:52px;width:100%;padding:6px 10px;
 border:1.5px solid #8786a9;font-size:17px;font-weight:650;caret-color:#78eed6}
#word:focus{border-color:#78eed6;background:#272947}
#word::placeholder{font-weight:500;color:#c4c8e8;opacity:1}
#play button{font-size:16px}
#play button:not(.primary){border-color:#706592;background:linear-gradient(#373054,#272144);color:#ffe0a1}
#play button:enabled:active{transform:none;filter:brightness(1.12)}
#accept{display:flex;gap:7px;width:100%;justify-content:center}
#accept button{flex:1;max-width:140px}
#accept[hidden]{display:none}
@media(prefers-reduced-motion:no-preference){
 #scene img{transition:opacity .18s ease-out}
}
@media(max-height:650px){
 .brand{height:48px}
 #game,#play,#lead{gap:7px}
 #question{font-size:21px}
 #status{min-height:55px;font-size:15px}
 #scene{width:min(100%,max(144px,calc((100dvh - 356px)*1.77)));margin:auto}
}
@media(max-width:360px) and (max-height:650px){
 #question{font-size:20px}
 #status{padding-block:6px}
}
@media(min-width:480px) and (max-height:520px){
 main{max-width:900px;padding-inline:10px;padding-bottom:4px}
 .brand{height:45px}
 #game{grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:12px}
 #scene{width:min(100%,max(130px,calc((100dvh - 88px)*1.77)))}
 #play{gap:4px}
 #lead{gap:5px}
 #meta{font-size:12px}
 #question{font-size:17px}
 #word{min-height:44px;font-size:16px}
 #status{min-height:40px;padding:2px 5px;gap:2px;font-size:13px}
 #status strong{font-size:15px}
 #play button{font-size:14px}
 #play:has(#accept:not([hidden])) form{display:none}
}
`
document.head.append(css)
const byId=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E
const language=document.createElement('select')
language.id='language'
for(const code of ['en','bs','hr','sr'])language.add(new Option(code==='sr'?'СР':code.toUpperCase(),code))
document.querySelector('.brand')!.append(language)
byId('game').innerHTML=`<section id="lead"><div id="scene" aria-hidden="true"></div>
<canvas id="meter" width="800" height="14" aria-hidden="true"></canvas>
<div id="meta"><span id="progress"></span><span id="streak"></span></div></section><section id="play"><h1 id="question"></h1>
<div id="status" role="status" aria-live="polite" aria-atomic="true"></div>
<div id="accept" hidden><button class="primary" id="yes"></button><button id="no"></button></div>
<form id="answer" autocomplete="off"><input id="word" maxlength="64" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button class="primary" id="check"></button></form>
<button id="next"></button></section>`
const scene=byId('scene')
for(const [mood,src] of Object.entries(portraits)){
 const img=new Image()
 img.alt=''
 img.className=mood
 img.src=src
 scene.append(img)
}
const meter=byId<HTMLCanvasElement>('meter'),ctx=meter.getContext('2d')!
// Each segment spans five points. Clip the fill at the exact estimate.
function stage(mood:keyof typeof portraits,score=0){
 scene.dataset.mood=mood
 ctx.clearRect(0,0,meter.width,meter.height)
 ctx.beginPath()
 for(let i=0;i<20;i++)ctx.roundRect(i*40+2,0,36,14,7)
 ctx.fillStyle='#424469'
 ctx.fill()
 if(score){
   ctx.save()
   ctx.clip()
   ctx.fillStyle='#78eed6'
   ctx.fillRect(0,0,8*score,14)
   ctx.fillStyle='#ffd47b'
   ctx.fillRect(40*Math.floor((score-1)/5),0,8*((score-1)%5+1),14)
   ctx.restore()
 }
}
const play={difficulty:'easy',mode:'endless',variant:'field-3'} as const
const seeds:number[]=[],prompts=new Set<string>()
for(const seed of [96,37,...Array.from({length:512},(_,n)=>n)]){
 const id=discoveryIds({...play,seed,locale:'en'})[0]
 if(prompts.has(id))continue
 prompts.add(id);seeds.push(seed)
}
const field=byId<HTMLInputElement>('word')
const label=byId('status')
let locale:Locale='en',idx=0,c=ui[locale]
const deal=()=>dealDiscovery({...play,locale,seed:seeds[idx]})
let round=deal(),proposal='',best=0,top=0
const credited=new Set<string>()
function text(tag:string,value:string){const n=document.createElement(tag);n.textContent=value;return n}
function hide(){
 proposal=''
 byId('accept').hidden=true
}
function reset(){
 hide()
 round=deal()
 credited.clear()
 best=0
 field.value=''
 field.placeholder=c[1]
 field.setAttribute('aria-label',c[1])
 field.setAttribute('aria-describedby','question')
 language.setAttribute('aria-label',c[11])
 byId('check').textContent=c[2]
 byId('next').textContent=c[3]
 byId('yes').textContent=c[12]
 byId('no').textContent=c[13]
 byId('progress').textContent=c[0]+' · '+(idx+1)+' / '+seeds.length
 const panel=discoveryPanel(round,0)
 top=100-panel.picks[0].hands
 byId('question').textContent=panel.question
 label.textContent=c[4]
 byId('streak').textContent=''
 stage('host')
}
function submit(value:string){
 const term=value.trim()
 if(!term){field.focus();return}
 hide()
 const offer=discoveryOffer(round.ids[0],term,locale,round.variant)
 if(offer.kind==='form'||offer.kind==='choose'){
   stage('think')
   proposal=offer.options[0].name
   label.textContent=c[7]+' '+proposal+'?'
   byId('accept').hidden=false
   byId('yes').focus()
   return
 }
 const result=discoveryResult(round,0,term)
 if(!result?.pick||credited.has(result.pick.qid)){
   label.textContent=result?.pick?c[9]:c[8]
   stage('think')
   field.select()
   return
 }
 const {pick,score}=result
 credited.add(pick.qid)
 best=Math.max(best,score)
 field.value=''
 field.placeholder=best<top?c[14].replace('#',String(best)):c[6]
 field.setAttribute('aria-label',c[1]+' · '+field.placeholder)
 field.blur()
 label.replaceChildren(text('strong',pick.name),text('output',c[5]+' · 100 − '+pick.hands+' = '+score))
 byId('streak').textContent=c[10]+' '+best+' / 100'
 stage('ovation',score)
}
byId('answer').onsubmit=e=>{e.preventDefault();if(!proposal)submit(field.value)}
field.oninput=()=>{stage(field.value.trim()?'think':'host');if(proposal)hide();if(label.textContent!==c[4])label.textContent=c[4]}
byId('yes').onclick=()=>{if(proposal)submit(proposal)}
byId('no').onclick=()=>{hide();stage('think');label.textContent=c[4];field.focus();field.select()}
let lastNext=-Infinity
byId('next').onclick=()=>{
 if(performance.now()-lastNext<250)return
 lastNext=performance.now()
 idx=(idx+1)%seeds.length
 reset()
}
language.onchange=()=>{
 locale=language.value as Locale
 c=ui[locale]
 document.documentElement.lang=locale
 reset()
}
reset()
