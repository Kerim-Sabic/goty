import {clamp,rng,seedFor,type Locale} from './common.ts'

export type CirclePoint={x:number,y:number}
export type CircleMove={path:CirclePoint[]}
export type CircleTip='match'|'round'|'close'|'loop'|'center'|'shrink'|'grow'|'smooth'
export type CircleMetrics={
 tip:CircleTip
 grades:{shape:number,center:number,size:number,loop:number}
 coverage:number,closure:number,roundness:number,centering:number,size:number,accuracy:number
}
const turn=2*Math.PI
const MAX_POINTS=128
const titles={en:'Circle',bs:'Krug',hr:'Krug',sr:'Круг'}
export function circleTitle(locale:Locale){return titles[locale]}

export function circleRound(seed:number){
 const random=rng(seedFor('circle-1',seed))
 const radius=204+Math.floor(random()*166)
 const margin=radius+56
 const origin=()=>margin+Math.floor(random()*(1001-2*margin))
 const center={x:origin(),y:origin()}
 const theta=turn*random()
 const marker={x:center.x+Math.cos(theta)*radius,y:center.y+Math.sin(theta)*radius}
 return {center,radius,marker}
}

const distance=(a:CirclePoint,b:CirclePoint)=>Math.hypot(a.x-b.x,a.y-b.y)
const coord=(x:number)=>Math.round(clamp(x,0,1000))
function cumulative(path:readonly CirclePoint[]){
 const lengths=[0]
 for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+distance(path[i],path[i-1]))
 return lengths
}

// Linear interpolation in distance, not elapsed time. A slow corner, a pause
// and the same gesture sampled at 120 Hz get the same weight along the ink.
function spaced(path:readonly CirclePoint[],lengths:number[],count:number,includeLast:boolean){
 const length=lengths[lengths.length-1]
 const out:CirclePoint[]=[]
 let k=1
 for(let i=0;i<count;i++){
   const position=length*i/(includeLast?count-1:count)
   while(k<path.length-1&&lengths[k]<position)k++
   const t=(position-lengths[k-1])/(lengths[k]-lengths[k-1]||1)
   const a=path[k-1],b=path[k]
   out.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)})
 }
 return out
}

// Canonical ink for both the local reveal and submission. Keep short
// strokes intact, including sharp turns and the actual release position.
export function circleMove(points:readonly CirclePoint[]):CircleMove|undefined{
 if(points.length<3)return
 const raw:CirclePoint[]=[]
 for(const p of points){
   if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return
   const last=raw[raw.length-1]
   if(!last||last.x!==p.x||last.y!==p.y)raw.push(p)
 }
 if(raw.length<3)return
 const trace=raw.length>MAX_POINTS?spaced(raw,cumulative(raw),MAX_POINTS,true):raw
 const path:CirclePoint[]=[]
 const keys=new Set<number>()
 for(const p of trace){
   const x=coord(p.x),y=coord(p.y),prev=path[path.length-1]
   if(prev&&prev.x===x&&prev.y===y)continue
   path.push({x,y})
   keys.add(y*1001+x)
 }
 return keys.size>=3?{path}:undefined
}

function field(o:unknown,k:string){
 if(!o||typeof o!=='object')return
 const d=Object.getOwnPropertyDescriptor(o,k)
 return d?.enumerable?d.value:undefined
}
function readPath(move:unknown){
 const path=field(move,'path')
 if(!Array.isArray(path)||Array.isArray(move)||Reflect.ownKeys(move as object).length!==1||
    path.length<3||path.length>MAX_POINTS||Reflect.ownKeys(path).length!==path.length+1)return
 const points:CirclePoint[]=[]
 const keys=new Set<number>()
 for(let i=0;i<path.length;i++){
   const point=field(path,String(i))
   const x=field(point,'x'),y=field(point,'y')
   if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>1000||y<0||y>1000||
      Array.isArray(point)||Reflect.ownKeys(point).length!==2)return
   keys.add(y*1001+x)
   points.push({x,y})
 }
 if(keys.size>=3)return points
}

// Ignore tiny clusters of near-stationary samples. Measure travel at
// a coarser resolution than the outline, so jitter near a pause cannot
// turn a faster input sensor into a longer path. Preserve both endpoints.
function thin(path:CirclePoint[],step:number){
 const keep=[path[0]]
 for(let i=1;i<path.length-1;i++){
   if(distance(keep[keep.length-1],path[i])>=step)keep.push(path[i])
 }
 keep.push(path[path.length-1])
 return keep.length>=3?keep:path
}

function turns(path:CirclePoint[],center:CirclePoint){
 let total=0
 let first:CirclePoint[]|undefined
 let sense=0
 for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i]
   const ax=a.x-center.x,ay=a.y-center.y,bx=b.x-center.x,by=b.y-center.y
   const delta=Math.atan2(ax*by-ay*bx,ax*bx+ay*by)
   if(!first&&delta!==0&&Math.abs(total+delta)>=turn){
     sense=Math.sign(total+delta)
     const t=clamp((sense*turn-total)/delta,0,1)
     first=path.slice(0,i)
     first.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)})
   }
   total+=delta
 }
 const covered=Math.abs(total)
 // Stop measuring the outline at the first completed revolution. Actual
 // travel still includes a tail, backtracking and any additional laps.
 const outline=first&&sense*total>=turn?first:path
 const overlap=Math.max(0,covered-turn)
 const allowance=Math.min(turn/18,overlap)
 const excessAngle=overlap-allowance
 return {outline,allowance,excessAngle,coverage:(Math.max(0,turn-covered)+excessAngle)/turn}
}

const pct=(error:number)=>Math.round(100*clamp(1-error,0,1))
export function circleMetrics(seed:number,move:unknown):CircleMetrics|undefined{
 const raw=readPath(move)
 if(!raw)return
 const {center,radius}=circleRound(seed)
 const path=thin(raw,radius*.02)
 const {outline,allowance,excessAngle,coverage}=turns(path,center)
 const gap=distance(outline[outline.length-1],outline[0])
 // The closing chord allows unbiased measurement of shape. It cannot
 // increase the player's angular coverage.
 const closed=[...outline,outline[0]]
 const lengths=cumulative(closed)
 const ink=spaced(closed,lengths,256,false)
 const mean=(f:(p:CirclePoint)=>number)=>ink.reduce((s,p)=>s+f(p),0)/ink.length
 const origin={x:mean(p=>p.x),y:mean(p=>p.y)}
 const r=mean(p=>distance(p,origin))
 if(!(r>0))return
 const spread=Math.sqrt(mean(p=>(distance(p,origin)-r)**2))/r
 const offset=distance(center,origin)/radius
 const size=Math.abs(r-radius)/radius
 const closure=Math.max(gap/(2*radius),Math.sin(Math.min(Math.PI,excessAngle)/2))
 // A 6% step keeps small-board tremor from inflating travel. At 6.5%
 // the same 24-wave zigzag starts skipping its peaks.
 const travel=cumulative(thin(path,radius*.06))
 const excess=Math.max(0,(travel[travel.length-1]+gap)/(turn*r)-1.035-allowance/turn)
 // Combine the independent errors. This penalizes scribbling around a
 // circular band even when its average radius and center are correct.
 const errors:[CircleTip,number][]=[
   ['round',2.7*spread],['center',1.65*offset],[r>radius?'shrink':'grow',1.65*size],
   ['close',.85*closure],['loop',1.2*coverage],['smooth',1.35*excess]
 ]
 const accuracy=pct(Math.hypot(...errors.map(([,loss])=>loss)))
 // Show the largest loss. Multiple turns deserve a specific correction even
 // when the same extra length also triggers the rough-stroke penalty.
 const tip=accuracy===100?'match':coverage>.6?'loop':
   errors.reduce((best,pair)=>pair[1]>best[1]?pair:best)[0]
 // Group the actual weighted losses for the reveal. Near misses need a
 // decimal place or all four columns could read 100 beside a score of 99.
 const grade=(...keys:CircleTip[])=>{
   const loss=Math.hypot(...errors.filter(([key])=>keys.includes(key)).map(([,loss])=>loss))
   return accuracy===100?100:Math.round(1000*clamp(1-loss,0,1))/10
 }
 const grades={shape:grade('round','smooth'),center:grade('center'),
   size:grade('grow','shrink'),loop:grade('close','loop')}
 return {grades,coverage:pct(coverage),closure:pct(closure),roundness:pct(spread),
   centering:pct(offset),size:pct(size),accuracy,tip}
}
export function evaluateCircleTrial(seed:number,move:unknown){
 return circleMetrics(seed,move)?.accuracy??null
}
