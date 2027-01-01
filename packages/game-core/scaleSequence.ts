import {rng,seedFor,shuffle} from './common.ts'
import {chain,meters} from './scale.ts'

export const scaleModes=['pair','order','gap'] as const
export type ScaleMode=typeof scaleModes[number]
export const sequenceLength=5

// Integer centimetres are exact for these studio models. Never measure the
// rendered image, which includes a camera angle, whitespace and a shadow.
const studio=chain.map((p,index)=>({index,axis:p.axis,cm:Math.round(meters(p)*100)}))
export const specimenCm=(index:number)=>studio[index].cm
type Axis='height'|'length'
type Comparison={mode:'pair'|'order';axis:Axis;pieces:number[]}
type Span={mode:'gap';pieces:[number];span:number;options:number[]}
export type SequenceQuestion=Comparison|Span

function pool(axis:Axis){
  return studio.filter(p=>p.axis===axis && p.cm<=2500).map(p=>p.index)
}
function ratio(a:number,b:number){
  return Math.max(specimenCm(a),specimenCm(b))/Math.min(specimenCm(a),specimenCm(b))
}
const bands=[[2.6,5],[1.8,2.6],[1.4,1.8],[1.16,1.4],[1,1.16]]
function pairs(seed:number):Comparison[]{
  const used=new Set<number>()
  return bands.map(([lo,hi],i)=>{
    const axis=i===1?'length':'height'
    const items=pool(axis)
    const eligible=items.flatMap((a,k)=>items.slice(k+1).filter(b=>
      ratio(a,b)>=lo && ratio(a,b)<hi && specimenCm(a)!==specimenCm(b)).map(b=>[a,b]))
    const draw=shuffle(eligible,seedFor(seed,'pair',i))
    const pair=draw.find(p=>p.every(id=>!used.has(id)))??draw[0]
    pair.forEach(id=>used.add(id))
    return {mode:'pair',axis,pieces:shuffle(pair,seedFor(seed,'sides',i))}
  })
}

function orders(seed:number):Comparison[]{
  const shown=new Map<number,number>()
  const sets=new Set<string>()
  return Array.from({length:sequenceLength},(_,i)=>{
    const axis=i===1?'length':'height'
    const count=i<2?3:4
    const draw=shuffle(pool(axis),seedFor(seed,'order',i))
    // Prefer fresh specimens. Later rounds allow closer distinctions.
    draw.sort((a,b)=>(shown.get(a)??0)-(shown.get(b)??0))
    const chosen:number[]=[]
    function choose(start:number):boolean {
      if(chosen.length===count) {
        if(i>=3 && !chosen.some((id,k)=>chosen.slice(k+1).some(other=>ratio(id,other)<(i===3?1.4:1.12))))return false
        const key=chosen.slice().sort((a,b)=>a-b).join('/')
        if(sets.has(key))return false
        sets.add(key)
        return true
      }
      for(let j=start;j<draw.length;j++){
        if(chosen.some(id=>ratio(id,draw[j])<[1.6,1.5,1.25,1.12,1.03][i]))continue
        chosen.push(draw[j])
        if(choose(j+1))return true
        chosen.pop()
      }
      return false
    }
    if(!choose(0))throw Error('Insufficient distinct scale specimens')
    chosen.forEach(id=>shown.set(id,(shown.get(id)??0)+1))
    return {mode:'order',axis,pieces:shuffle(chosen,seedFor(seed,'positions',i))}
  })
}

function gaps(seed:number):Span[]{
  const refs=studio.filter(p=>(p.axis==='length'||p.axis==='diameter') && p.cm<=350)
  return shuffle(refs,seedFor(seed,'reference')).slice(0,sequenceLength).map(({index,cm},i)=>{
    const random=rng(seedFor(seed,'interval',i))
    const step=Math.max(1,Math.round(cm*[.4,.32,.24,.17,.12][i]))
    const low=Math.round(cm*(.55+random()*.65))
    const options=Array.from({length:4},(_,j)=>low+step*j)
    // Range and label spacing are independent of the correct position.
    return {mode:'gap',pieces:[index],span:options[Math.floor(random()*4)],options}
  })
}

export function scaleSequence(seed:number,mode:ScaleMode,run=0):SequenceQuestion[]{
  const key=seedFor('scale-sequence-1',seed,mode,run)
  return mode==='pair'?pairs(key):mode==='order'?orders(key):gaps(key)
}

// Moves are displayed slot indices. The order answer lists every slot from
// smallest to largest. Pair and gap each take one slot.
export function solveSequence(q:SequenceQuestion):number[]{
  if(q.mode==='gap')return [q.options.indexOf(q.span)]
  const order=q.pieces.map((_,i)=>i).sort((a,b)=>specimenCm(q.pieces[a])-specimenCm(q.pieces[b]))
  return q.mode==='pair'?[order[1]]:order
}

export function sequenceScore(q:SequenceQuestion,move:unknown):number|null {
  const answer=solveSequence(q)
  if(!Array.isArray(move)||move.length!==answer.length)return null
  const count=q.mode==='gap'?q.options.length:q.pieces.length
  const used=new Set<number>()
  for(let i=0;i<answer.length;i++){
    const slot=move[i]
    if(!Number.isInteger(slot)||slot<0||slot>=count||used.has(slot))return null
    used.add(slot)
  }
  if(q.mode!=='order')return move[0]===answer[0]?100:0
  let right=0
  for(let i=0;i<move.length;i++)for(let j=i+1;j<move.length;j++){
    if(answer.indexOf(move[i])<answer.indexOf(move[j]))right++
  }
  return Math.round(200*right/(move.length*(move.length-1)))
}

export type SequenceState={run:number;index:number;move:number[];scores:number[]}
export function freshSequence(run=0):SequenceState {
  return {run,index:0,move:[],scores:[]}
}
export function sequenceAverage(game:SequenceState){
  return game.scores.length?Math.round(game.scores.reduce((a,b)=>a+b,0)/game.scores.length):null
}

// Check and Next are distinct actions. Repeated Check can never skip a reveal.
export function sequenceStep(game:SequenceState,q:SequenceQuestion,action:number|'undo'|'check'|'next'):SequenceState {
  const {move,index,scores}=game
  if(scores.length>index){
    if(action!=='next')return game
    return index===sequenceLength-1?freshSequence(game.run+1):{...game,index:index+1,move:[]}
  }
  if(action==='next')return game
  if(action==='check'){
    const value=sequenceScore(q,move)
    return value===null?game:{...game,scores:[...scores,value]}
  }
  if(action==='undo')return {...game,move:move.slice(0,-1)}
  if(!Number.isInteger(action)||action<0||action>=(q.mode==='gap'?q.options:q.pieces).length)return game
  if(q.mode!=='order')return {...game,move:[action]}
  return {...game,move:move.includes(action)?move.filter(i=>i!==action):[...move,action]}
}
