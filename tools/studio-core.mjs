// Studio V2 logic shared by the generator and the offline page.
// The generator inlines this file into the page with its export keywords removed,
// so it stays free of imports and of anything that needs Node or a DOM.

// ── CSV ─────────────────────────────────────────────────────────────────────
// OWASP "CSV Injection" (read 31 December 2026) says no cell may start with
// = + - @, tab, carriage return, line feed or the full-width forms of the first
// four. A text cell whose first character after any leading white space is one
// of those gets one leading apostrophe, as does a cell with a tab or line break
// in that white space. So does a cell that already starts with an apostrophe,
// which lets unguardCell() give every exported value back unchanged.
const FORMULA_START=/^\s*[\t\r\n=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/
export function guardCell(value){
 const text=String(value??'')
 return FORMULA_START.test(text)||text.startsWith("'")?"'"+text:text
}
export function unguardCell(text){return text.startsWith("'")?text.slice(1):text}
// Figures this tool computed itself stay bare so a spreadsheet reads them as
// numbers. Everything else is text: quoted, quotes doubled, guarded.
export function csvCell(value){
 if(typeof value==='number'&&Number.isFinite(value)&&value>=0)return String(value)
 return '"'+guardCell(value).replaceAll('"','""')+'"'
}
// RFC 4180 records with CRLF. The byte order mark makes Excel read UTF-8.
export function toCsv(rows){return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'}
function delimiterOf(text){
 const count={',':0,';':0,'\t':0}
 let quoted=false
 for(const ch of text){
  if(ch==='"')quoted=!quoted
  else if(!quoted&&(ch==='\n'||ch==='\r'))break
  else if(!quoted&&ch in count)count[ch]++
 }
 return count[';']>count[',']&&count[';']>=count['\t']?';':count['\t']>count[',']?'\t':','
}
// Reads comma, semicolon or tab separated text, because a spreadsheet may save
// the file back in the separator of its own region.
export function parseCsv(input){
 let text=String(input??'')
 if(text.charCodeAt(0)===0xFEFF)text=text.slice(1)
 const delimiter=delimiterOf(text),rows=[]
 let row=[],cell='',quoted=false,wasQuoted=false
 const endCell=()=>{row.push(cell);cell='';wasQuoted=false}
 const endRow=()=>{endCell();if(row.length>1||row[0]!=='')rows.push(row);row=[]}
 for(let i=0;i<text.length;i++){
  const ch=text[i]
  if(quoted){
   if(ch!=='"')cell+=ch
   else if(text[i+1]==='"'){cell+='"';i++}
   else quoted=false
  }else if(ch==='"'&&cell===''&&!wasQuoted){quoted=true;wasQuoted=true}
  else if(ch===delimiter)endCell()
  else if(ch==='\n')endRow()
  else if(ch==='\r'){endRow();if(text[i+1]==='\n')i++}
  else cell+=ch
 }
 if(cell!==''||wasQuoted||row.length)endRow()
 return rows
}

// ── Ruler study ─────────────────────────────────────────────────────────────
// `game` is what packages/game-core exports: chain, generate, scale, scaleScore,
// rng and seedFor. Node passes the real modules. The page passes the same source
// with its types removed. Nothing below scores anything on its own.
export const STUDY={difficulty:'hard',elapsedMs:1200,train:[1,10000],held:[10001,20000],steps:100,salt:'scale-v2'}
export const two=x=>Number(x.toFixed(2))
export const positionOf=i=>i/STUDY.steps
// A, the rules in the game today: a fixed share of the way along the ruler the
// player is shown, snapped to the ruler's own step.
export function rulerA(item,p){return two(Math.round((item.lo+p*(item.hi-item.lo))/item.step)*item.step)}
// B, research only: a logarithmic ruler that is `span` octaves long and puts the
// true size at a share q of its length. Both are drawn per round.
export function drawB(game,seed){
 const random=game.rng(game.seedFor(STUDY.salt,seed)),u=random(),v=random()
 return {u,v,q:.2+.60*u,span:1.75+.75*v}
}
export function rulerB(item,draw,p){
 const raw=item.truth*2**(draw.span*(p-draw.q))
 return {raw,guess:two(Math.max(item.step,Math.round(raw/item.step)*item.step))}
}
export function prepare(game,[from,to]){
 const rounds=[]
 for(let seed=from;seed<=to;seed++){
  const round=game.generate(seed,STUDY.difficulty)
  rounds.push({seed,round,item:game.chain[round.piece],draw:drawB(game,seed)})
 }
 return rounds
}
export function play(game,entry,p){
 const input={round:entry.round,moves:{guess:rulerA(entry.item,p)},elapsedMs:STUDY.elapsedMs}
 const b=rulerB(entry.item,entry.draw,p)
 return {aGuess:input.moves.guess,aValid:game.scale.validate(input),aScore:game.scale.score(input),bRaw:b.raw,bGuess:b.guess,bScore:game.scaleScore(b.guess,entry.item.truth)}
}
// Whole-number totals for one position: [A sum, A 90+, A 100, B sum, B 90+, B 100].
export function tally(game,rounds,p){
 const t=[0,0,0,0,0,0]
 for(const entry of rounds){
  const r=play(game,entry,p)
  t[0]+=r.aScore;if(r.aScore>=90)t[1]++;if(r.aScore===100)t[2]++
  t[3]+=r.bScore;if(r.bScore>=90)t[4]++;if(r.bScore===100)t[5]++
 }
 return t
}
export function sweep(game,rounds){
 const totals=[]
 for(let i=0;i<=STUDY.steps;i++)totals.push(tally(game,rounds,positionOf(i)))
 return totals
}
// The first position with the highest total. `ruler` is 0 for A and 1 for B.
export function bestPosition(totals,ruler){
 let best=0
 for(let i=1;i<totals.length;i++)if(totals[i][ruler*3]>totals[best][ruler*3])best=i
 return best
}
export function summary(totals,i,ruler,rounds){
 const [sum,high,exact]=totals[i].slice(ruler*3,ruler*3+3)
 return {sum,high,exact,mean:sum/rounds,share90:100*high/rounds,share100:100*exact/rounds}
}
export const ROUND_COLUMNS=['seed','split','difficulty','object','name','unit','truth','lo','hi','step','start','reference','position','a_guess','a_valid','a_score','b_u','b_v','b_q','b_span','b_raw','b_guess','b_score']
// b_raw is the guess before it snaps to the step, to nine significant digits:
// enough to check by hand, and the same in every JavaScript engine.
export function roundRows(game,i){
 const rows=[ROUND_COLUMNS],p=positionOf(i)
 for(const [split,range] of [['train',STUDY.train],['held-out',STUDY.held]])for(const entry of prepare(game,range)){
  const r=play(game,entry,p),item=entry.item,d=entry.draw
  rows.push([entry.seed,split,STUDY.difficulty,item.id,item.name,item.unit,item.truth,item.lo,item.hi,item.step,entry.round.start,game.chain[entry.round.reference].id,p,r.aGuess,r.aValid?1:0,r.aScore,d.u,d.v,d.q,d.span,Number(r.bRaw.toPrecision(9)),r.bGuess,r.bScore])
 }
 return rows
}
export const SWEEP_COLUMNS=['position','split','ruler','rounds','score_sum','mean_score','rounds_90_plus','share_90_plus','rounds_100','share_100']
export function sweepRows(study){
 const rows=[SWEEP_COLUMNS]
 for(let i=0;i<=STUDY.steps;i++)for(const split of ['train','held'])for(const ruler of [0,1]){
  const s=summary(study[split],i,ruler,study.rounds)
  rows.push([positionOf(i),split==='held'?'held-out':'train',ruler?'B':'A',study.rounds,s.sum,Number(s.mean.toFixed(4)),s.high,Number(s.share90.toFixed(2)),s.exact,Number(s.share100.toFixed(2))])
 }
 return rows
}

// ── 90-day calculator ───────────────────────────────────────────────────────
export const CALC_FIELDS=[
 {key:'players',label:'Players in the 90 days',value:10000,step:100,unit:'players',help:'Everyone who starts playing in the period.'},
 {key:'payShare',label:'Players who pay',value:3,step:.1,unit:'%',max:100,help:'Share of those players who buy at least once.'},
 {key:'purchases',label:'Purchases per paying player',value:2,step:.1,unit:'purchases',help:'Average number of purchases by each paying player in the period.'},
 {key:'price',label:'Price per purchase',value:6,step:.01,unit:'€',help:'What the player pays, before anything is taken off.'},
 {key:'deductions',label:'Deductions',value:25,step:1,unit:'%',max:100,help:'Share of sales that never arrives, such as store fees and sales tax.'},
 {key:'variable',label:'Variable cost per player',value:.05,step:.01,unit:'€',help:'Running cost that grows with every player.'},
 {key:'blended',label:'Blended acquisition cost per player',value:.12,step:.01,unit:'€',help:'Marketing spend divided by all players, paid and unpaid together.'},
 {key:'fixed',label:'Fixed costs for the 90 days',value:500,step:10,unit:'€',help:'Costs that stay the same however many people play.'},
]
export function calc(v){
 const payers=v.players*v.payShare/100,sales=payers*v.purchases,gross=sales*v.price
 const deducted=gross*v.deductions/100,net=gross-deducted
 const variable=v.players*v.variable,acquisition=v.players*v.blended
 const costs=variable+acquisition+v.fixed
 // What one percentage point of paying players brings in after deductions.
 const netPerPoint=v.players*v.purchases*v.price*(1-v.deductions/100)/100
 return {payers,sales,gross,deducted,net,variable,acquisition,fixed:v.fixed,costs,result:net-costs,
  // The most each player may cost to bring in before the result turns negative.
  ceiling:v.players>0?(net-variable-v.fixed)/v.players:NaN,
  // The paying share at which the result is exactly zero with these costs.
  breakEvenShare:netPerPoint>0?costs/netPerPoint:NaN}
}

// ── Review register ─────────────────────────────────────────────────────────
export const STATUSES=['Unreviewed','Needs work','Approved','Retired']
export const REVIEW_FIELDS=['owner','reviewer','build','device','steps','before','after','notes','decision']
export const REGISTER_COLUMNS=['id','type','name','group','source','detail','revision','status',...REVIEW_FIELDS]
export const formatId=n=>String(n).padStart(3,'0')
export function blankReview(){
 const review={status:STATUSES[0]}
 for(const field of REVIEW_FIELDS)review[field]=''
 return review
}
export const isBlank=review=>review.status===STATUSES[0]&&REVIEW_FIELDS.every(field=>!review[field])
export function registerRows(items,reviews,revision){
 return [REGISTER_COLUMNS,...items.map(item=>{
  const review=reviews[item.id]??blankReview()
  return [item.id,item.type,item.name,item.group,item.source,item.detail,revision,review.status,...REVIEW_FIELDS.map(field=>review[field])]
 })]
}
// Reads a file written by registerRows(), also after a spreadsheet has saved it
// again. Rows are matched by ID alone, because IDs 001 to 742 never change.
export function readRegister(text,items){
 const rows=parseCsv(text),report={rows:Math.max(0,rows.length-1),applied:0,edited:0,missing:0,unknown:[],repeated:[],badStatus:[],renamed:[],absentColumns:[]}
 const reviews={},byId=new Map(items.map(item=>[item.id,item]))
 if(!rows.length)return {error:'The file is empty.',report,reviews}
 const header=rows[0].map(name=>unguardCell(name).trim().toLowerCase()),at=name=>header.indexOf(name)
 if(at('id')<0||at('status')<0)return {error:'This is not a review register: the file has no "id" and "status" columns.',report,reviews}
 report.absentColumns=REVIEW_FIELDS.filter(field=>at(field)<0)
 const cell=(row,name)=>at(name)<0?'':unguardCell(row[at(name)]??'').replace(/\r\n?/g,'\n')
 for(const row of rows.slice(1)){
  const raw=cell(row,'id').trim(),id=/^\d{1,3}$/.test(raw)?formatId(Number(raw)):raw,item=byId.get(id)
  if(!item){report.unknown.push(raw);continue}
  if(reviews[id]){report.repeated.push(id);continue}
  const review=blankReview(),said=cell(row,'status').trim()
  const status=STATUSES.find(name=>name.toLowerCase()===said.toLowerCase())
  if(status)review.status=status
  else if(said)report.badStatus.push(id)
  for(const field of REVIEW_FIELDS)review[field]=cell(row,field)
  if(at('name')>=0&&cell(row,'name')!==item.name)report.renamed.push(id)
  reviews[id]=review
  report.applied++
  if(!isBlank(review))report.edited++
 }
 report.missing=items.length-report.applied
 return {reviews,report}
}
export function matchItem(item,review,filter){
 if(filter.type&&item.type!==filter.type)return false
 if(filter.status&&review.status!==filter.status)return false
 if(!filter.text)return true
 const hay=[item.id,item.type,item.name,item.group,item.source,item.detail,review.owner,review.reviewer].join(' ').toLowerCase()
 return filter.text.toLowerCase().split(/\s+/).every(word=>hay.includes(word))
}
