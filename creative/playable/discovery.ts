// Untimed invitation. Each score comes directly from the issued guest rules.
import {type Locale} from '../../packages/game-core/common.ts'
import {dealDiscovery,discoveryIds,discoveryPanel,discoveryOffer,discoveryResult} from '../../packages/game-core/rare.ts'
import crowd from '../../assets/crowd/crowd.json' with {type:'json'}
declare function asset(path:string):string

const stadium=asset('crowd/stadium.webp'),hands=asset('crowd/hands.webp')
const ui={
 en:['Practice','Your answer','Check','Next question','Try a rarer answer. Fewer hands score more.','Estimated hands','Try another answer','Count as','Not on this list. Try another answer.','Already found. Try a different one.','Best','Language','Yes','No','Beat # points?'],
 bs:['Vježba','Tvoj odgovor','Provjeri','Novo pitanje','Potraži rjeđi odgovor. Manje ruku donosi više bodova.','Procjena ruku','Pokušaj ponovo','Računaj kao','Nije na spisku. Pokušaj ponovo.','Već pronađeno. Probaj nešto drugo.','Najbolje','Jezik','Da','Ne','Više od #?'],
 hr:['Vježba','Tvoj odgovor','Provjeri','Novo pitanje','Nađi rjeđi odgovor. Manje ruku donosi više bodova.','Procjena ruku','Pokušaj ponovno','Računaj kao','Nije na popisu. Pokušaj ponovno.','Već pronađeno. Probaj nešto drugo.','Najbolje','Jezik','Da','Ne','Više od #?'],
 sr:['Вежба','Твој одговор','Провери','Ново питање','Нађи ређи одговор. Мање руку доноси више поена.','Процена руку','Покушај поново','Рачунај као','Није на списку. Покушај поново.','Већ пронађено. Пробај нешто друго.','Најбоље','Језик','Да','Не','Више од #?'],
}
const css=document.createElement('style')
css.textContent=`
main{max-width:500px;padding-bottom:12px}
.brand{justify-content:flex-start;gap:7px;font-size:clamp(12px,3.65vw,15px);height:58px}
.brand b{font-size:clamp(16px,4.3vw,21px)}
#language{order:4;margin-left:auto;background:#0c3151;color:#fff6df;border:1px solid #447390;
 border-radius:13px;min-height:44px;min-width:52px;text-align:center;font-weight:750;padding:0 4px}
#game{display:grid;gap:14px;align-items:center}
#lead{display:grid;gap:10px}
#play:has(#accept:not([hidden])) #next{display:none}
#play{display:grid;gap:11px;align-items:center;align-content:center;text-align:center;min-width:0}
#scene{position:relative;isolation:isolate;width:min(100%,max(172px,calc((100dvh - 367px)/.9)));
 aspect-ratio:10/9;background:linear-gradient(#193354,#0b243f);margin-inline:auto;overflow:hidden;
 border-radius:50% 50% 24px 24px / 17% 17% 24px 24px;
 box-shadow:0 8px 23px #020f245e,0 0 0 2px #468591}
#scene img,#scene canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
#meta{display:flex;align-items:center;justify-content:space-between;font-size:14px;color:#82eddb;font-weight:750}
#question{font-size:clamp(22px,5.3vw,29px);line-height:1.07;letter-spacing:-.015em}
#status{min-height:63px;padding:8px 10px;border-radius:16px;background:#09223c;color:#cbdef1;
 display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;font-size:15px;line-height:1.15}
#status strong{color:#ffdc73;font:800 21px/1.1 Bricolage,sans-serif;overflow-wrap:anywhere}
#status output{color:#88f1dc;font-weight:800}
#play form{display:grid;gap:8px;grid-template-columns:minmax(0,1fr) auto}
#word{color:#0e2c47;background:#fff8e7;border-radius:13px;min-height:50px;width:100%;padding:6px 10px;
 border:2px solid #f4ca77;font-size:17px;font-weight:650}
#word::placeholder{font-weight:500;color:#425a72}
#play button{font-size:16px}
#play button:enabled:active{transform:none;filter:brightness(1.12)}
#accept{display:flex;gap:7px;width:100%;justify-content:center}
#accept button{flex:1;max-width:140px}
#accept[hidden]{display:none}
#streak{font-variant-numeric:tabular-nums;color:#ffd25b}
@media(max-height:650px){
 .brand{height:48px}
 #game,#play,#lead{gap:7px}
 #question{font-size:21px}
 #status{min-height:55px}
 #scene{width:min(100%,max(144px,calc((100dvh - 340px)/.9)))}
}
@media(max-width:360px) and (max-height:650px){
 #scene{width:min(100%,max(140px,calc((100dvh - 384px)/.9)))}
 #question{font-size:20px}
 #status{padding-block:6px}
}
@media(min-width:480px) and (max-height:520px){
 main{max-width:900px;padding-inline:10px;padding-bottom:4px}
 .brand{height:45px;padding:0}
 #game{grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:12px}
 #scene{width:min(100%,max(130px,calc((100dvh - 80px)/.9)))}
 #play{gap:4px}
 #lead{gap:5px}
 #meta{font-size:12px}
 #question{font-size:17px}
 #word{min-height:44px;font-size:16px}
 #status{min-height:40px;padding:2px 5px;gap:2px;font-size:13px}
 #status strong{font-size:16px}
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
byId('game').innerHTML=`<section id="lead"><div id="scene" aria-hidden="true"><img alt=""><canvas width="1200" height="1080"></canvas></div>
<div id="meta"><span id="progress"></span><span id="streak"></span></div></section><section id="play"><h1 id="question"></h1>
<div id="status" role="status" aria-live="polite" aria-atomic="true"></div>
<div id="accept" hidden><button class="primary" id="yes"></button><button id="no"></button></div>
<form id="answer" autocomplete="off"><input id="word" maxlength="64" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button class="primary" id="check"></button></form>
<button id="next"></button></section>`
document.querySelector<HTMLImageElement>('#scene img')!.src=stadium
const layer=document.querySelector('canvas')!,ctx=layer.getContext('2d')!
const sheet=new Image(),seats=crowd.order.map(id=>crowd.people.find(p=>p.id===id)!)
let animation=0,raised=0
function lift(n:number){
 cancelAnimationFrame(animation)
 raised=n
 ctx.clearRect(0,0,layer.width,layer.height)
 if(!n||!sheet.naturalWidth)return
 const start=performance.now(),still=matchMedia('(prefers-reduced-motion: reduce)').matches
 const paint=(now:number)=>{
   ctx.clearRect(0,0,layer.width,layer.height)
   for(let i=0;i<n;i++){
     const p=seats[i],[x,y]=p.atlas
     const k=still?1:Math.min(1,Math.max(0,(now-start-360*i/n)/180))
     ctx.globalAlpha=k
     ctx.drawImage(sheet,x,y,p.w,p.h,p.x,p.y+12*(1-k)-6*Math.sin(Math.PI*k),p.w,p.h)
   }
   if(!still&&now-start<560)animation=requestAnimationFrame(paint)
 }
 paint(start)
}
sheet.onload=()=>lift(raised)
sheet.src=hands
const play={difficulty:'easy',mode:'endless',variant:'field-2'} as const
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
 lift(0)
}
function submit(value:string){
 const term=value.trim()
 if(!term){field.focus();return}
 hide()
 const offer=discoveryOffer(round.ids[0],term,locale,round.variant)
 if(offer.kind==='form'||offer.kind==='choose'){
   proposal=offer.options[0].name
   label.textContent=c[7]+' '+proposal+'?'
   byId('accept').hidden=false
   byId('yes').focus()
   return
 }
 const result=discoveryResult(round,0,term)
 if(!result?.pick||credited.has(result.pick.qid)){
   label.textContent=result?.pick?c[9]:c[8]
   lift(0)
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
 lift(pick.hands)
}
byId('answer').onsubmit=e=>{e.preventDefault();if(!proposal)submit(field.value)}
field.oninput=()=>{if(proposal){hide();label.textContent=c[4]}}
byId('yes').onclick=()=>{if(proposal)submit(proposal)}
byId('no').onclick=()=>{hide();label.textContent=c[4];field.focus();field.select()}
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
