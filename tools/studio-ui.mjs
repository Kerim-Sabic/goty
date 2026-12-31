// Browser side of Studio V2. The generator inlines this file after
// studio-core.mjs and the packed scoring module, so their names are in scope.
// Text that comes from data always goes in as text, never as markup.
export function startStudio(DATA,GAME){
 const $=id=>document.getElementById(id)
 const fill=(node,props,kids)=>{
  for(const [key,value] of Object.entries(props??{})){
   if(value==null||value===false)continue
   if(key==='text')node.textContent=value
   else if(key.startsWith('on'))node.addEventListener(key.slice(2),value)
   else if(['value','checked','hidden','disabled','selected'].includes(key))node[key]=value
   else node.setAttribute(key,value===true?'':value)
  }
  node.append(...kids.flat().filter(kid=>kid!=null&&kid!==false))
  return node
 }
 const el=(tag,props,...kids)=>fill(document.createElement(tag),props,kids)
 const svg=(tag,props,...kids)=>fill(document.createElementNS('http://www.w3.org/2000/svg',tag),props,kids)
 // replaceChildren() prints null and undefined as words, so empty parts are dropped first.
 const put=(node,...kids)=>{node.replaceChildren(...kids.flat().filter(kid=>kid!=null&&kid!==false&&kid!==''));return node}
 // Rich text from plain parts: a string is text, a one-item array is code.
 const prose=(node,parts)=>{node.replaceChildren(...parts.map(part=>Array.isArray(part)?el('code',{text:part[0]}):part));return node}
 const fixed=(n,digits)=>n.toLocaleString('en-GB',{minimumFractionDigits:digits,maximumFractionDigits:digits})
 const whole=n=>n.toLocaleString('en-GB')
 const count=(n,one,many)=>whole(n)+' '+(n===1?one:many)
 const euro=n=>(n<0?'−':'')+'€'+fixed(Math.abs(n),2)
 const store={
  get(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}},
  set(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}},
 }
 function download(name,text){
  const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}))
  const link=el('a',{href:url,download:name})
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
 }
 const press=(buttons,on)=>buttons.forEach(button=>button.setAttribute('aria-pressed',String(on(button))))

 // ── Tabs ───────────────────────────────────────────────────────────────────
 const tabs=[...document.querySelectorAll('[role=tab]')],names=tabs.map(tab=>tab.dataset.tab)
 function show(name,focus){
  if(!names.includes(name))name=names[0]
  for(const tab of tabs){
   const on=tab.dataset.tab===name
   tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1
   $('panel-'+tab.dataset.tab).hidden=!on
   if(on&&focus)tab.focus()
  }
  if(location.hash.slice(1)!==name)try{history.replaceState(null,'','#'+name)}catch{location.hash=name}
  if(name==='lab')drawLab()
 }
 tabs.forEach((tab,i)=>{
  tab.addEventListener('click',()=>show(tab.dataset.tab))
  tab.addEventListener('keydown',event=>{
   const to={ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[event.key]
   if(to!==undefined){event.preventDefault();show(names[to],true)}
  })
 })
 addEventListener('hashchange',()=>show(location.hash.slice(1)))

 // ── Score lab ──────────────────────────────────────────────────────────────
 const study=DATA.study,chain=GAME.chain,[bestA,bestB]=study.frozen
 const lab={pos:bestA,split:'held',measure:'mean'}
 const MEASURES={mean:['Average score at every spot on the ruler','',2],share90:['Share of rounds scoring 90 or more at every spot','%',2],share100:['Share of rounds scoring exactly 100 at every spot','%',2]}
 const stat=(i,ruler,split=lab.split)=>summary(study[split],i,ruler,study.rounds)
 const INSET=22 // half the ruler's cursor, so 0% and 100% sit where the cursor can reach
 const placed=chain.map(item=>100*(item.truth-item.lo)/(item.hi-item.lo))
 const entries={train:prepare(GAME,STUDY.train),held:prepare(GAME,STUDY.held)}
 const size=(n,unit)=>n.toLocaleString('en-GB',{maximumFractionDigits:2})+' '+unit

 $('lab-headline').textContent=fixed(stat(bestA,0,'held').mean,2)
 $('pos-frozen').textContent='Best spot found: '+bestA+'%'
 $('strip-note').textContent='Each blue dot is one of the '+chain.length+' objects, placed where its true size sits on the original ruler. The orange band is where the research ruler may put it. Drag the ruler, use the buttons or press the arrow keys.'
 {
  const near=placed.filter(p=>Math.abs(p-bestA)<=3).length
  $('why').textContent='The original ruler for an object starts just under half its true size and ends at about one and a half times it. So the true size sits between '+Math.round(Math.min(...placed))+'% and '+Math.round(Math.max(...placed))+'% of the way along every ruler, and within three points of '+bestA+'% for '+near+' of the '+chain.length+' objects. Stopping at '+bestA+'% lands on or next to the answer without looking at the object. The research ruler moves the true size to a different place each round, so no single spot follows it.'
  const own=stat(bestB,1,'held'),atA=stat(bestA,1,'held'),same=DATA.sources.every(source=>source.sameAsBase),head=DATA.sources.every(source=>source.sameAsHead)
  const ids=DATA.sources.map(source=>source.path.split('/').pop()+' '+source.blob.slice(0,10)).join(', ')
  $('method').replaceChildren(
   prose(el('li'),['Rounds. ',["generate(seed, 'hard')"],' in packages/game-core/scale.ts deals every round, for seeds 1 to 20,000. The game has '+chain.length+' objects.']),
   prose(el('li'),['A, the original ruler, as scale.ts builds it. The guess is ',['lo + p × (hi − lo)'],', snapped to the ruler’s own step and kept to two decimals. ',['scale.score()'],' scores it with 1,200 ms on the clock. That is the function the game calls, with its validity check.']),
   prose(el('li'),['B, research ruler. Two numbers u and v come from ',["rng(seedFor('scale-v2', seed))"],'. The true size sits at q = 0.2 + 0.6u of the ruler, which is 1.75 + 0.75v octaves long. The guess is ',['truth × 2^(span × (p − q))'],', snapped to the nearest step above zero and kept to two decimals. ',['scaleScore()'],' scores it. The same seed always gives the same ruler.']),
   prose(el('li'),['Freezing. The best average of the 101 spots is picked on seeds 1 to 10,000 only: '+bestA+'% for A and '+bestB+'% for B. Seeds 10,001 to 20,000 are then played once. There B averages '+fixed(own.mean,2)+' at its own best spot and '+fixed(atA.mean,2)+' at A’s.']),
   prose(el('li'),['No production change. The study only reads the game’s files. B is not in the game and nothing here ships. B is also not sight-1, the newer ruler that Endless practice uses (docs/scale-presentation.md). This lab does not measure sight-1.']),
   prose(el('li'),['Files studied, by Git content ID: '+ids+'. '+(same?'All three are identical to commit '+DATA.base.rev:'At least one differs from commit '+DATA.base.rev)+(head?' and to the commit this page was built on.':'. At least one has uncommitted changes.')]),
  )
  $('csv-note').textContent='Every row carries the round, both rulers and both guesses, so any score can be checked by hand.'
 }

 function setPos(next){
  lab.pos=Math.min(100,Math.max(0,Math.round(next)))
  drawLab()
 }
 function drawLab(){
  if($('panel-lab').hidden)return
  const range=$('pos')
  range.value=lab.pos
  range.setAttribute('aria-valuetext',lab.pos+'% of the way along the ruler')
  $('pos-out').textContent=lab.pos+'%'
  $('pos-frozen').setAttribute('aria-pressed',String(lab.pos===bestA))
  $('pos-middle').setAttribute('aria-pressed',String(lab.pos===50))
  press([...document.querySelectorAll('[data-split]')],button=>button.dataset.split===lab.split)
  press([...document.querySelectorAll('[data-measure]')],button=>button.dataset.measure===lab.measure)
  $('split-note').textContent=lab.split==='held'?'The spot was chosen on the training rounds only, then tested once on these.':'These are the rounds the best spot was chosen on.'
  for(const [id,ruler] of [['tile-a',0],['tile-b',1]]){
   const s=stat(lab.pos,ruler)
   for(const out of $(id).querySelectorAll('[data-out]'))out.textContent=fixed(s[out.dataset.out],2)+(out.dataset.out==='mean'?'':'%')
  }
  $('csv-rounds').textContent='Download the 20,000 rounds at '+lab.pos+'% (CSV)'
  drawRuler();drawChart();drawObjects();drawSweep()
 }
 function drawRuler(){
  const ticks=$('ticks'),width=ticks.parentNode.clientWidth,inner=width-2*INSET,x=i=>INSET+inner*i/100
  if(inner<=0)return
  ticks.setAttribute('viewBox','0 0 '+width+' 74')
  ticks.replaceChildren()
  const every=inner/10<30?20:10
  for(let i=0;i<=100;i++){
   const long=i%10===0,mid=i%5===0
   // On a narrow ruler the single steps would run together, so only the fives are drawn.
   if(mid||inner>=300)ticks.append(svg('line',{x1:x(i),x2:x(i),y1:7,y2:long?31:mid?23:16,stroke:'#101A2B','stroke-width':long?1.6:1,opacity:long?.9:mid?.7:.45}))
   if(i%every===0)ticks.append(svg('text',{x:x(i),y:52,'text-anchor':'middle',fill:'#101A2B',style:'font:600 13px Onest,system-ui,sans-serif',text:String(i)}))
  }
  // Dots stack upwards wherever they would overlap.
  const strip=$('strip'),tight=inner<420,pitch=tight?7:10,rows=[],dots=[]
  for(const [at,item] of placed.map((p,i)=>[p,chain[i]]).sort((a,b)=>a[0]-b[0])){
   let row=0
   while(rows[row]!==undefined&&x(at)-rows[row]<pitch)row++
   rows[row]=x(at)
   dots.push({at,item,row})
  }
  const height=46+rows.length*pitch+8,floor=height-8
  strip.setAttribute('viewBox','0 0 '+width+' '+height)
  strip.style.height=height+'px'
  const bandNote=svg('text',{x:x(20),y:11,text:'B · research ruler: the true size can land anywhere from 20% to 80%'})
  const dotNote=svg('text',{x:INSET,y:floor-1,text:'A · original ruler: the true size of each object'})
  strip.replaceChildren(
   bandNote,
   svg('rect',{x:x(20),y:18,width:x(80)-x(20),height:14,rx:7,fill:'var(--b)',opacity:.3}),
   svg('line',{x1:x(20),x2:x(80),y1:25,y2:25,stroke:'var(--b)','stroke-width':2,'stroke-linecap':'round'}),
   svg('line',{x1:INSET,x2:width-INSET,y1:floor+5.5,y2:floor+5.5,stroke:'var(--axis)','stroke-width':1}),
   dotNote,
   ...dots.map(dot=>svg('circle',{cx:x(dot.at),cy:floor-dot.row*pitch,r:tight?3:4,fill:'var(--a)',stroke:'var(--surface)','stroke-width':tight?1:1.5},
    svg('title',{text:dot.item.name+': true size at '+fixed(dot.at,1)+'% of its ruler'}))),
   svg('line',{x1:x(lab.pos),x2:x(lab.pos),y1:18,y2:height,stroke:'var(--ink)','stroke-width':2}),
  )
  // Shorter wording where the long one would run into the band's end or the dots.
  if(bandNote.getComputedTextLength()>x(80)-x(20))bandNote.textContent='B · anywhere from 20% to 80%'
  if(bandNote.getComputedTextLength()>x(80)-x(20))bandNote.textContent='B · 20% to 80%'
  const room=x(Math.min(...placed))-INSET-10
  if(dotNote.getComputedTextLength()>room)dotNote.textContent='A · true sizes'
  if(dotNote.getComputedTextLength()>room)dotNote.textContent='A'
 }
 let hover=-1
 function drawChart(){
  const box=$('chart'),width=box.clientWidth,plot=$('plot')
  if(width<=0)return
  const [title,unit]=MEASURES[lab.measure],height=width<480?250:310,m={l:44,r:16,t:22,b:46},w=width-m.l-m.r,h=height-m.t-m.b
  const x=i=>m.l+w*i/100,y=v=>m.t+h*(1-v/100),value=(i,ruler)=>stat(i,ruler)[lab.measure]
  $('chart-title').textContent=title
  plot.setAttribute('viewBox','0 0 '+width+' '+height)
  plot.style.height=height+'px'
  plot.replaceChildren()
  for(const v of [0,25,50,75,100])plot.append(
   svg('line',{x1:m.l,x2:m.l+w,y1:y(v),y2:y(v),stroke:v?'var(--grid)':'var(--axis)','stroke-width':1}),
   svg('text',{x:m.l-8,y:y(v)+4,'text-anchor':'end',text:v+unit}))
  for(const i of [0,25,50,75,100])plot.append(svg('text',{x:x(i),y:m.t+h+18,'text-anchor':'middle',text:i+'%'}))
  plot.append(svg('text',{x:m.l+w/2,y:height-6,'text-anchor':'middle',text:width<420?'Spot on the ruler':'Spot on the ruler where the player lets go'}))
  // The frozen spot is a fixed annotation; the chosen spot is the moving one.
  const left=lab.pos>62,note=svg('text',{y:m.t-9,text:'best spot for A, '+bestA+'%'})
  plot.append(svg('line',{x1:x(bestA),x2:x(bestA),y1:m.t-6,y2:m.t+h,stroke:'var(--axis)','stroke-width':1}),note)
  // The note sits on whichever side of its line has room, with fewer words on a narrow chart.
  for(const text of [note.textContent,'best for A: '+bestA+'%','']){
   note.textContent=text
   const length=note.getComputedTextLength(),right=x(bestA)+6+length<=width-2
   if(!right&&x(bestA)-6-length<m.l)continue
   note.setAttribute('x',x(bestA)+(right?6:-6))
   note.setAttribute('text-anchor',right?'start':'end')
   break
  }
  for(const ruler of [1,0]){
   let d=''
   for(let i=0;i<=100;i++)d+=(i?'L':'M')+x(i).toFixed(1)+' '+y(value(i,ruler)).toFixed(1)
   plot.append(svg('path',{d,fill:'none',stroke:ruler?'var(--b)':'var(--a)','stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round'}))
  }
  if(hover>=0&&hover!==lab.pos)plot.append(svg('line',{x1:x(hover),x2:x(hover),y1:m.t,y2:m.t+h,stroke:'var(--ink-3)','stroke-width':1}))
  // The higher value is labelled above its dot and the lower one below, so the
  // two labels never share a line however close the values are.
  const a=value(lab.pos,0),b=value(lab.pos,1),up=a>=b
  plot.append(svg('line',{x1:x(lab.pos),x2:x(lab.pos),y1:m.t,y2:m.t+h,stroke:'var(--ink)','stroke-width':1.5}))
  for(const [v,ruler,name] of [[b,1,'B'],[a,0,'A']]){
   const above=(ruler===0)===up
   plot.append(svg('circle',{cx:x(lab.pos),cy:y(v),r:5,fill:ruler?'var(--b)':'var(--a)',stroke:'var(--surface)','stroke-width':2}),
    svg('text',{class:'mark',x:x(lab.pos)+(left?-10:10),y:above?Math.max(m.t+4,y(v)-9):Math.min(m.t+h-5,y(v)+18),'text-anchor':left?'end':'start',text:name+' '+fixed(v,2)+unit}))
  }
  box._scale={x:px=>Math.round(100*(px-m.l)/w),at:x}
 }
 function showTip(i,clientX){
  const tip=$('tip'),box=$('chart'),[,unit]=MEASURES[lab.measure]
  if(i<0||i>100){tip.hidden=true;return}
  const line=(ruler,name)=>el('div',{},el('span',{class:'key '+(ruler?'b':'a')}),el('b',{text:fixed(stat(i,ruler)[lab.measure],2)+unit}),' '+name)
  tip.replaceChildren(el('div',{text:'Spot '+i+'%'}),line(0,'A · original ruler'),line(1,'B · research ruler'))
  tip.hidden=false
  const bounds=box.getBoundingClientRect(),at=clientX-bounds.left,room=tip.offsetWidth+14
  tip.style.transform='translate('+Math.round(at+14+room>bounds.width?at-room:at+14)+'px,26px)'
 }
 function drawSweep(){
  const holder=$('sweep-table')
  if(holder.hidden)return
  const head=el('tr',{},...['Spot','A average','A 90+','A 100','B average','B 90+','B 100'].map(text=>el('th',{scope:'col',text})))
  const body=study[lab.split].map((_,i)=>{
   const a=stat(i,0),b=stat(i,1)
   return el('tr',{class:i===lab.pos?'on':null},el('td',{text:i+'%'}),...[a.mean,a.share90,a.share100,b.mean,b.share90,b.share100].map((v,k)=>el('td',{text:fixed(v,2)+(k%3?'%':'')})))
  })
  holder.replaceChildren(el('table',{},el('thead',{},head),el('tbody',{},...body)))
 }
 function drawObjects(){
  const p=positionOf(lab.pos),rounds=entries[lab.split],seen=new Map()
  for(const entry of rounds)seen.set(entry.item,(seen.get(entry.item)??0)+1)
  const head=el('tr',{},el('th',{scope:'col',text:'Object'}),el('th',{scope:'col',text:'True size'}),el('th',{scope:'col',class:'hide-s',text:'Original ruler'}),el('th',{scope:'col',class:'hide-s',text:'True size sits at'}),
   el('th',{scope:'col'},'Guess',el('span',{class:'hide-s',text:' at '+lab.pos+'%'})),el('th',{scope:'col',text:'Score'}),el('th',{scope:'col',class:'hide-s',text:'Share of rounds'}))
  const body=chain.map((item,i)=>{
   const entry=rounds.find(e=>e.item===item)??entries.train.find(e=>e.item===item)
   const guess=rulerA(item,p),score=entry?GAME.scale.score({round:entry.round,moves:{guess},elapsedMs:STUDY.elapsedMs}):GAME.scaleScore(guess,item.truth)
   return el('tr',{},el('td',{text:item.name}),el('td',{text:size(item.truth,item.unit)}),el('td',{class:'hide-s',text:size(item.lo,'')+'to '+size(item.hi,item.unit)}),el('td',{class:'hide-s',text:fixed(placed[i],1)+'%'}),
    el('td',{text:size(guess,item.unit)}),el('td',{text:String(score)}),el('td',{class:'hide-s',text:fixed(100*(seen.get(item)??0)/rounds.length,1)+'%'}))
  })
  $('objects').replaceChildren(el('thead',{},head),el('tbody',{},...body))
 }
 $('pos').addEventListener('input',event=>setPos(Number(event.target.value)))
 $('pos-less').addEventListener('click',()=>setPos(lab.pos-1))
 $('pos-more').addEventListener('click',()=>setPos(lab.pos+1))
 $('pos-frozen').addEventListener('click',()=>setPos(bestA))
 $('pos-middle').addEventListener('click',()=>setPos(50))
 for(const button of document.querySelectorAll('[data-split]'))button.addEventListener('click',()=>{lab.split=button.dataset.split;drawLab()})
 for(const button of document.querySelectorAll('[data-measure]'))button.addEventListener('click',()=>{lab.measure=button.dataset.measure;drawLab()})
 $('table-toggle').addEventListener('click',event=>{
  const holder=$('sweep-table')
  holder.hidden=!holder.hidden
  event.target.setAttribute('aria-expanded',String(!holder.hidden))
  event.target.textContent=holder.hidden?'Show these numbers as a table':'Hide the table'
  drawSweep()
 })
 {
  const plot=$('plot'),spot=event=>Math.min(100,Math.max(0,$('chart')._scale.x(event.clientX-plot.getBoundingClientRect().left)))
  let dragging=false
  plot.addEventListener('pointermove',event=>{
   if(dragging){setPos(spot(event));return}
   if(event.pointerType==='touch')return
   const next=spot(event)
   if(next!==hover){hover=next;drawChart()}
   showTip(hover,event.clientX)
  })
  plot.addEventListener('pointerdown',event=>{dragging=true;try{plot.setPointerCapture(event.pointerId)}catch{};hover=-1;showTip(-1);setPos(spot(event))})
  const end=()=>{dragging=false}
  plot.addEventListener('pointerup',end)
  plot.addEventListener('pointercancel',end)
  plot.addEventListener('pointerleave',()=>{if(hover>=0){hover=-1;drawChart()}showTip(-1)})
 }
 $('csv-rounds').addEventListener('click',()=>download('witlands-ruler-rounds-p'+String(lab.pos).padStart(2,'0')+'.csv',toCsv(roundRows(GAME,lab.pos))))
 $('csv-sweep').addEventListener('click',()=>download('witlands-ruler-sweep.csv',toCsv(sweepRows(study))))
 if('ResizeObserver' in window){
  let last=0
  new ResizeObserver(()=>{const width=$('chart').clientWidth;if(width&&width!==last){last=width;drawLab()}}).observe($('chart'))
 }else addEventListener('resize',drawLab)

 // Replay every round here with the embedded scoring code and compare the
 // totals with the generator's, a few spots at a time so the page stays live.
 function recheck(){
  const box=$('recheck'),[icon,text]=box.children,wrong=[]
  let i=0
  const step=()=>{
   const until=Math.min(101,i+4)
   for(;i<until;i++)for(const split of ['train','held']){
    const now=tally(GAME,entries[split],positionOf(i))
    if(now.some((n,k)=>n!==study[split][i][k]))wrong.push(i+'% '+split)
   }
   if(i<101){text.textContent='Replaying the rounds in this browser: '+i+' of 101 spots.';setTimeout(step,0);return}
   box.dataset.state=wrong.length?'bad':'ok'
   box.dataset.totals=String(101*2*6)
   icon.textContent=wrong.length?'!':'✓'
   text.textContent=wrong.length?'This browser’s replay differs from the generator’s run at: '+wrong.join(', ')+'. Do not rely on the figures above until that is explained.'
    :'Checked in this browser: the game’s scoring code, embedded in this page, replayed all 20,000 rounds at 101 spots. All '+whole(101*2*6)+' totals equal the generator’s run.'
  }
  setTimeout(step,60)
 }

 // ── 90-day calculator ──────────────────────────────────────────────────────
 const CALC_KEY='witlands.studio.v2.calc',typed=store.get(CALC_KEY)??{},inputs={}
 $('calc-fields').replaceChildren(...CALC_FIELDS.map(field=>{
  const input=inputs[field.key]=el('input',{id:'calc-'+field.key,type:'text',inputmode:'decimal',autocomplete:'off','aria-describedby':'calc-'+field.key+'-help calc-'+field.key+'-error',value:String(typed[field.key]??field.value)})
  input.addEventListener('input',drawCalc)
  const money=field.unit==='€'
  return el('div',{class:'field','data-field':field.key},
   el('label',{for:input.id},field.label,el('span',{class:'help',id:input.id+'-help',text:field.help})),
   el('div',{class:'in'},money&&el('span',{class:'unit',text:'€'}),input,!money&&el('span',{class:'unit',text:field.unit})),
   el('p',{class:'error',id:input.id+'-error',role:'alert'}))
 }))
 $('calc-form').addEventListener('submit',event=>event.preventDefault())
 $('calc-reset').addEventListener('click',()=>{for(const field of CALC_FIELDS)inputs[field.key].value=String(field.value);drawCalc()})
 function drawCalc(){
  const values={},kept={}
  let bad=0
  for(const field of CALC_FIELDS){
   const raw=inputs[field.key].value.trim().replace(/\s/g,'').replace(',','.'),n=raw===''||!/^\d*\.?\d*$/.test(raw)?NaN:Number(raw)
   const problem=!Number.isFinite(n)?'Enter a number, such as '+field.value+'.':field.max!==undefined&&n>field.max?'This cannot be more than '+field.max+'.':''
   const box=inputs[field.key].closest('.field')
   box.toggleAttribute('data-bad',!!problem)
   inputs[field.key].setAttribute('aria-invalid',String(!!problem))
   $('calc-'+field.key+'-error').textContent=problem
   if(problem)bad++
   values[field.key]=n;kept[field.key]=inputs[field.key].value
  }
  store.set(CALC_KEY,kept)
  const out=$('calc-result'),ledger=$('calc-ledger')
  if(bad){
   out.textContent='—';out.removeAttribute('data-sign');$('calc-bar-figure').textContent='—'
   $('calc-verdict').textContent='Fix the '+(bad===1?'figure':bad+' figures')+' marked on the left to see a result.'
   $('calc-ceiling').textContent='—';$('calc-share').textContent='—';ledger.replaceChildren()
   return
  }
  const r=calc(values),v=values,line=(name,sub,amount,total)=>el('tr',{class:total?'total':null},el('td',{},name,sub&&el('span',{class:'sub',text:sub})),el('td',{text:euro(amount)}))
  out.textContent=euro(r.result)
  $('calc-bar-figure').textContent=euro(r.result)
  out.dataset.sign=r.result<0?'minus':'plus'
  $('calc-verdict').textContent=r.result>=0?'Sales after deductions cover every cost, with '+euro(r.result)+' left.':'Costs are '+euro(-r.result)+' more than sales after deductions.'
  $('calc-ceiling').textContent=Number.isFinite(r.ceiling)&&r.ceiling>=0?euro(r.ceiling):'None'
  $('calc-share').textContent=!Number.isFinite(r.breakEvenShare)?'—':r.breakEvenShare>100?'Over 100%':fixed(r.breakEvenShare,2)+'%'
  ledger.replaceChildren(el('tbody',{},
   line('Sales',whole(v.players)+' players × '+v.payShare+'% × '+v.purchases+' purchases × '+euro(v.price),r.gross),
   line('Deductions',v.deductions+'% of sales',-r.deducted),
   line('Variable costs',whole(v.players)+' players × '+euro(v.variable),-r.variable),
   line('Acquisition',whole(v.players)+' players × '+euro(v.blended),-r.acquisition),
   line('Fixed costs','',-r.fixed),
   line('Result','',r.result,true)))
 }

 // ── Review register ────────────────────────────────────────────────────────
 const items=DATA.register.items,base=DATA.base.rev,REVIEWS_KEY='witlands.studio.v2.reviews.'+base
 const TYPES=[['','All'],['Control','Controls'],['Art','Art'],['Sound','Sounds'],['Look','Looks'],['Brief','Briefs']]
 const blank=Object.freeze(blankReview())
 let reviews={},shown=[],chosen='',remembered={},saveTimer=0,storageWorks=true
 const filter={type:'',status:'',text:''}
 const reviewOf=id=>reviews[id]??blank
 const edited=()=>Object.keys(reviews).length
 {
  const saved=store.get(REVIEWS_KEY)
  if(saved&&typeof saved==='object')for(const item of items){
   const was=saved[item.id]
   if(!was||typeof was!=='object')continue
   const review=blankReview()
   if(STATUSES.includes(was.status))review.status=was.status
   for(const field of REVIEW_FIELDS)if(typeof was[field]==='string')review[field]=was[field]
   if(!isBlank(review))reviews[item.id]=review
  }
 }
 function save(){
  clearTimeout(saveTimer)
  saveTimer=setTimeout(()=>{
   if(!store.set(REVIEWS_KEY,reviews)&&storageWorks){
    storageWorks=false
    say('This browser will not keep what you type after the page closes. Export the CSV before you leave.','bad')
   }
  },150)
 }
 function change(id,field,value){
  const review={...reviewOf(id),[field]:value}
  if(isBlank(review))delete reviews[id];else reviews[id]=review
  save()
 }
 function say(message,tone,...actions){
  const banner=$('banner')
  banner.dataset.tone=tone??''
  put(banner,el('p',{text:message}),actions.length?el('div',{class:'row'},...actions):null)
  banner.hidden=false
  ;(actions[0]??banner).focus?.()
 }
 const hush=()=>{$('banner').hidden=true}
 const subline=item=>item.type==='Control'?'Control · '+item.source.slice(4):item.type==='Sound'?'Sound · '+item.detail:item.type==='Art'?'Art · '+item.source:item.type+' · '+(item.type==='Look'?item.group:item.source)
 function statusPicker(item){
  const pick=el('select',{class:'status','aria-label':'Status of '+item.id+', '+item.name,'data-status':reviewOf(item.id).status},
   ...STATUSES.map(name=>el('option',{value:name,text:name})))
  pick.value=reviewOf(item.id).status
  pick.addEventListener('change',()=>{change(item.id,'status',pick.value);pick.dataset.status=pick.value;drawCounts();if(chosen===item.id)drawEditor()})
  return pick
 }
 function drawCounts(){
  const tally={}
  for(const name of STATUSES)tally[name]=0
  for(const item of items)tally[reviewOf(item.id).status]++
  $('counts').replaceChildren(el('span',{},'Showing ',el('b',{text:whole(shown.length)}),' of '+whole(items.length)),...STATUSES.map(name=>el('span',{},name+' ',el('b',{text:whole(tally[name])}))))
 }
 function drawList(){
  shown=items.filter(item=>matchItem(item,reviewOf(item.id),filter))
  press([...$('type-chips').children],chip=>chip.dataset.type===filter.type)
  const list=$('list')
  list.replaceChildren(...shown.map(item=>el('li',{'data-id':item.id,'aria-current':item.id===chosen?'true':null},
   el('button',{type:'button',class:'item',onclick:()=>open(item.id,true)},el('span',{class:'id',text:item.id}),el('span',{class:'name',text:item.name}),el('span',{class:'sub',text:subline(item)})),
   statusPicker(item))))
  if(!shown.length)list.append(el('li',{},el('p',{class:'empty',text:'Nothing matches. Clear the filter to see all '+items.length+' entries.'})))
  drawCounts()
 }
 const rowOf=id=>$('list').querySelector('li[data-id="'+id+'"]')
 function open(id,byHand){
  rowOf(chosen)?.removeAttribute('aria-current')
  chosen=id
  rowOf(id)?.setAttribute('aria-current','true')
  drawEditor()
  if(byHand){
   $('split').classList.add('open')
   if(getComputedStyle($('back')).display!=='none'){$('editor').scrollIntoView({block:'start'});$('editor-title').focus()}
  }
 }
 function closeEditor(){
  $('split').classList.remove('open')
  const row=rowOf(chosen)
  row?.scrollIntoView({block:'center'})
  row?.querySelector('button')?.focus()
 }
 function drawEditor(){
  const editor=$('editor'),item=items.find(entry=>entry.id===chosen)
  if(!item){editor.replaceChildren(el('button',{type:'button',class:'btn back',id:'back',onclick:closeEditor,text:'← Back to the list'}),el('p',{class:'empty',text:'Choose an entry to review it.'}));return}
  const review=reviewOf(item.id),index=shown.indexOf(item),step=by=>()=>{const next=shown[index+by];if(next){open(next.id,true);rowOf(next.id)?.scrollIntoView({block:'nearest'})}}
  const field=(name,label,long,wide)=>{
   const control=el(long?'textarea':'input',{id:'f-'+name,value:review[name],rows:long?3:null,type:long?null:'text',autocomplete:'off'})
   control.addEventListener('input',()=>{change(item.id,name,control.value);if(['reviewer','build','device'].includes(name))remembered[name]=control.value})
   return el('div',{class:wide||long?'wide':null},el('label',{for:control.id,text:label}),control)
  }
  const states=el('fieldset',{class:'states wide'},el('legend',{text:'Status'}),...STATUSES.map(name=>{
   const radio=el('input',{type:'radio',name:'status',value:name,checked:review.status===name})
   radio.addEventListener('change',()=>{change(item.id,'status',name);const pick=rowOf(item.id)?.querySelector('select');if(pick){pick.value=name;pick.dataset.status=name}drawCounts()})
   return el('label',{'data-status':name},radio,el('span',{text:name}))
  }))
  const canFill=['reviewer','build','device'].some(name=>remembered[name]&&!review[name])
  const where=location.protocol==='file:'?DATA.assets:''
  const preview=item.file?el('div',{class:'preview'},item.media==='audio'
   ?el('audio',{controls:true,preload:'none',src:where+item.file,'aria-label':'Play '+item.name})
   :el('img',{src:where+item.file,alt:'Preview of '+item.name,onerror:
event=>event.target.replaceWith(el('p',{class:'small',text:'No preview here. It needs the project’s assets folder beside this page.'}))})):null
  put(editor,
   el('button',{type:'button',class:'btn back',id:'back',onclick:closeEditor,text:'← Back to the list'}),
   el('div',{},el('p',{class:'row'},el('span',{class:'tag',text:item.type}),el('span',{class:'mono small',text:item.id})),el('h2',{id:'editor-title',tabindex:'-1',text:item.name})),
   el('div',{class:'meta'},item.group&&el('p',{text:item.type==='Control'?'File: '+item.group:item.type==='Look'?'Set: '+item.group:item.type==='Brief'?'Island: '+item.group:item.type==='Sound'?'Sound: '+item.group:'Folder: '+item.group}),
    el('p',{text:(item.type==='Control'||item.type==='Art'||item.type==='Sound'?'At '+base+': ':'From: ')+item.source}),item.detail&&el('p',{text:item.detail})),
   item.code&&el('pre',{class:'code',text:item.code}),
   preview,
   el('div',{class:'machine'},el('h3',{text:'Machine check, not a review'}),el('ul',{},...item.diag.lines.map(text=>el('li',{text})))),
   el('div',{class:'form'},states,field('owner','Owner'),field('reviewer','Reviewer'),field('build','Build'),field('device','Device'),
    canFill&&el('div',{class:'wide'},el('button',{type:'button',class:'btn',id:'fill-last',text:'Use my last reviewer, build and device',onclick:()=>{for(const name of ['reviewer','build','device'])if(remembered[name]&&!reviewOf(item.id)[name])change(item.id,name,remembered[name]);drawEditor()}})),
    field('steps','Steps',true),field('before','Before',true),field('after','After',true),field('notes','Notes',true),field('decision','Decision',true)),
   el('div',{class:'row spread'},el('button',{type:'button',class:'btn',disabled:index<=0,onclick:step(-1),text:'← Previous'}),el('span',{class:'small',text:index<0?'Hidden by the filter':whole(index+1)+' of '+whole(shown.length)}),el('button',{type:'button',class:'btn',disabled:index<0||index>=shown.length-1,onclick:step(1),text:'Next →'})))
 }
 function replaceReviews(next){
  reviews={}
  for(const [id,review] of Object.entries(next))if(!isBlank(review))reviews[id]=review
  save();drawList();drawEditor()
 }
 function reopen(name,text){
  const {error,report,reviews:next}=readRegister(text,items)
  if(error){say(name+' was not opened. '+error,'bad');return}
  const apply=()=>{
   replaceReviews(next)
   const notes=[
    report.missing&&(report.missing===1?'1 entry is not in the file and stays Unreviewed.':whole(report.missing)+' entries are not in the file and stay Unreviewed.'),
    report.unknown.length&&(report.unknown.length===1?'1 row has an ID this register does not have and was skipped.':whole(report.unknown.length)+' rows have IDs this register does not have and were skipped.'),
    report.repeated.length&&'IDs listed twice (first row kept): '+report.repeated.join(', ')+'.',
    report.badStatus.length&&'Unknown status, kept as Unreviewed: '+report.badStatus.join(', ')+'.',
    report.renamed.length&&(report.renamed.length===1?'1 row carries a different name for its ID. It was matched by ID.':whole(report.renamed.length)+' rows carry a different name for their ID. They were matched by ID.'),
    report.absentColumns.length&&'Columns missing from the file: '+report.absentColumns.join(', ')+'.',
   ].filter(Boolean)
   say('Reopened '+name+': '+count(report.applied,'entry','entries')+' read, '+whole(report.edited)+' with a review. '+notes.join(' '),notes.length?'':'ok')
  }
  if(!edited()){apply();return}
  say(name+' has '+count(report.applied,'entry','entries')+', '+whole(report.edited)+' with a review. Opening it replaces the '+count(edited(),'review','reviews')+' now in this browser.','',
   el('button',{type:'button',class:'btn primary',id:'confirm',text:'Replace them',onclick:apply}),el('button',{type:'button',class:'btn',text:'Keep what is here',onclick:hush}))
 }
 $('register-lead').textContent='Entries 001–742 cover '+DATA.register.counts.Control+' controls found by a line scan of commit '+base+', its '+DATA.register.counts.Art+' art keys and '+DATA.register.counts.Sound+' sound takes, then '+DATA.register.counts.Look+' new looks and '+DATA.register.counts.Brief+' phase and music briefs. Entries start Unreviewed. Record the method, build and evidence when changing a status.'
 $('diag-note').textContent='A scan of the working tree at commit '+DATA.tree.head+(DATA.tree.dirty?' with '+whole(DATA.tree.dirty)+' uncommitted files':'')+', taken '+DATA.built.replace('T',' ').slice(0,16)+' UTC and compared with '+base+'. It says whether the code and files behind each entry are still there. It never sets a status.'
 {
  const WORDS={Control:{same:'unchanged',moved:'same code on another line',changed:'edited or removed',missing:'file gone'},Art:{same:'unchanged',changed:'file changed',missing:'missing'},Sound:{same:'unchanged',changed:'file changed',missing:'missing'},Look:{present:'in the game with art',none:'not in the game yet',missing:'art missing'},Brief:{present:'music file present',none:'nothing to check yet'}}
  $('diag-sum').replaceChildren(...TYPES.slice(1).map(([type,label])=>{
   const seen={}
   for(const item of items)if(item.type===type)seen[item.diag.state]=(seen[item.diag.state]??0)+1
   return el('div',{},el('b',{text:DATA.register.counts[type]+' '+label.toLowerCase()}),Object.keys(WORDS[type]).filter(state=>seen[state]).map(state=>seen[state]+' '+WORDS[type][state]).join(', '))
  }))
 }
 $('type-chips').replaceChildren(...TYPES.map(([type,label])=>el('button',{type:'button',class:'chip','data-type':type,'aria-pressed':'false',onclick:()=>{filter.type=type;drawList()}},
  label+' ',el('span',{class:'n',text:String(type?DATA.register.counts[type]:items.length)}))))
 $('status-filter').replaceChildren(el('option',{value:'',text:'Any status'}),...STATUSES.map(name=>el('option',{value:name,text:name})))
 $('status-filter').addEventListener('change',event=>{filter.status=event.target.value;drawList()})
 {
  let timer=0
  $('search').addEventListener('input',event=>{clearTimeout(timer);timer=setTimeout(()=>{filter.text=event.target.value.trim();drawList()},90)})
 }
 $('export').addEventListener('click',()=>{
  const name='witlands-review-register-'+base+'.csv'
  download(name,toCsv(registerRows(items,reviews,base)))
  say('Exported all '+whole(items.length)+' entries, '+whole(edited())+' with a review, as '+name+'.','ok')
 })
 $('reopen').addEventListener('click',()=>$('file').click())
 $('file').addEventListener('change',async event=>{
  const file=event.target.files[0]
  event.target.value=''
  if(file)reopen(file.name,await file.text())
 })
 $('clear').addEventListener('click',()=>{
  if(!edited()){say('There is nothing to clear. Every entry is Unreviewed.');return}
  say((edited()===1?'Clear the 1 review':'Clear all '+whole(edited())+' reviews')+' in this browser? Export the CSV first if you may want them back.','bad',
   el('button',{type:'button',class:'btn',id:'confirm',text:'Clear them',onclick:()=>{replaceReviews({});say('Every entry is Unreviewed again.','ok')}}),el('button',{type:'button',class:'btn primary',text:'Keep them',onclick:hush}))
 })
 // On a long list the filters scroll far away, so a button brings them back.
 if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{$('to-filters').hidden=entry.isIntersecting||entry.boundingClientRect.bottom>=0}).observe($('tools'))
 $('to-filters').addEventListener('click',()=>{$('search').scrollIntoView({block:'center'});$('search').focus({preventScroll:true})})
 $('built').textContent='Built '+DATA.built.replace('T',' ').slice(0,16)+' UTC from the working tree at commit '+DATA.tree.head+'. Register base: commit '+DATA.base.commit.slice(0,10)+'.'

 // On a phone the machine checks start folded so the list is not pushed far down.
 $('diag').open=!matchMedia('(max-width:560px)').matches
 drawCalc()
 drawList()
 if(!matchMedia('(max-width:920px)').matches&&shown.length)open(shown[0].id)
 else drawEditor()
 show(location.hash.slice(1))
 recheck()
}
