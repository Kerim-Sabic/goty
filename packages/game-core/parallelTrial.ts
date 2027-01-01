import {rng,seedFor,type Locale} from './common.ts'

const titles:Record<Locale,string>={
  en:'Parallel lines',bs:'Paralelne linije',hr:'Usporedne crte',sr:'Паралелне линије',
}
export function parallelTitle(locale:Locale){return titles[locale]}

// Screen coordinates. A horizontal line is zero, clockwise is positive.
// Both ends are equivalent, so one trip around this space is half a turn.
export function parallelTurn(degrees:number){
  return ((Math.round(degrees*10)%1800+1800)%1800)/10
}
export function parallelCorrection(choice:number,target:number){
  const clockwise=parallelTurn(target-choice)
  return clockwise>90?(Math.round(clockwise*10)-1800)/10:clockwise
}
export function isParallelMove(value:unknown):value is number{
  return typeof value==='number'&&value>=0&&value<180&&Math.round(value*10)/10===value
}

export function parallelAnswer(seed:number){
  return Math.floor(rng(seedFor('parallel-v1','slope',seed))()*1800)/10
}

// Draw the mounting positions, lengths and initial tilt independently of
// the white line's slope. Even a near match at the start is a legal deal.
export function parallelRound(seed:number){
  const r=rng(seedFor('parallel-v1','mounts',seed))
  const near=r()<.5,first=r()<.5,long=r()<.5
  const mount=(first:boolean,near:boolean,long:boolean)=>{
    const edge=.04+.30*r()
    return {first,across:near?edge:1-edge,along:.08+.84*r(),length:(long ? .67 : .56)+.06*r()}
  }
  return {
    target:parallelAnswer(seed),
    start:Math.floor(rng(seedFor('parallel-v1','start',seed))()*1800)/10,
    reference:mount(first,near,long),player:mount(!first,!near,!long),
  }
}
export type ParallelRound=ReturnType<typeof parallelRound>
export type ParallelLine={x:number,y:number,radius:number}

// A separate half of the field for each segment. Fit the entire swept
// disc, including grips and the extended answer tips, at every orientation.
// Turning the device swaps the locations' axes, never the lines' angles.
export function parallelLayout(round:ParallelRound,width:number,height:number,side=width>height){
  const span=(side?width:height)/2,cross=side?height:width
  const unit=Math.min(span,cross)
  const place=(m:ParallelRound['player']):ParallelLine=>{
    const radius=m.length*unit/2
    const inset=radius+.13*unit
    const u=inset+(cross-2*inset)*m.across
    const v=(m.first?0:span)+inset+(span-2*inset)*m.along
    return side?{x:v,y:u,radius}:{x:u,y:v,radius}
  }
  return {unit,reference:place(round.reference),player:place(round.player)}
}

// Ignore the unstable bearing under the pivot. Accept a captured drag
// beyond the rectangle so a finger can use a longer lever for fine aiming.
export function parallelAt(line:ParallelLine,x:number,y:number):number|null{
  const dx=x-line.x,dy=y-line.y
  if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.hypot(dx,dy)<Math.max(10,line.radius*.17))return null
  return parallelTurn(Math.atan2(dy,dx)*180/Math.PI)
}

export function evaluateParallelTrial(seed:number,move:unknown):number|null{
  if(!Number.isSafeInteger(seed)||!isParallelMove(move))return null
  const error=Math.abs(Math.round(10*parallelCorrection(move,parallelAnswer(seed))))
  // As in Angle, normalize to the worst possible miss. For an undirected
  // segment that is a right angle. Only an exact tenth merits 100.
  return error===0?100:Math.min(99,Math.round(100*(900-error)**3/900**3))
}
