import {clamp,rng,seedFor,shuffle} from './common.ts'
import type {Locale} from './common.ts'

export const spatialKinds=['count','landing','split','center'] as const
export type SpatialKind=typeof spatialKinds[number]
export type SpatialPoint={x:number,y:number}
export type SpatialMove={value:number}|SpatialPoint
type Flight={kind:'landing',start:SpatialPoint,vx:number,vy:number,g:number,time:number,visible:number}
export type SpatialBoard=
  | {kind:'count',stars:SpatialPoint[]}
  | Flight
  | {kind:'split',start:SpatialPoint,end:SpatialPoint,num:number,den:number}
  | {kind:'center',outline:SpatialPoint[],origin:SpatialPoint,radius:number}

const titles:Record<Locale,string[]>={
  en:['Glints','Landing','Divide the line','Find the center'],
  bs:['Iskre','Doskok','Podijeli duž','Nađi centar'],
  hr:['Iskre','Doskok','Podijeli dužinu','Nađi središte'],
  sr:['Искре','Доскок','Подели дуж','Нађи центар'],
}
export function spatialTitle(kind:SpatialKind,locale:Locale):string{
  return titles[locale][spatialKinds.indexOf(kind)]
}

// Split starts and gearing are independent of the fraction and line geometry.
// Counting from either stop must not give a fixed conversion to percent.
export function spatialStart(board:SpatialBoard,seed:number):SpatialMove{
  if(board.kind==='center')return {x:500,y:250}
  if(board.kind==='split')return {value:60+Math.floor(rng(seedFor('split-grip',seed))()*881)}
  return {value:board.kind==='count'?1:500}
}
export function spatialStep(board:SpatialBoard,seed:number){
  if(board.kind==='split')return 3+Math.floor(rng(seedFor('split-step',seed))()*5)
  return board.kind==='count'?1:5
}

// Board units are independent of resolution. The ball's centre stops a radius above the floor.
export const landingY=430
export function flightPoint(b:Flight,t:number):SpatialPoint{
  return {x:b.start.x+b.vx*t,y:b.start.y+b.vy*t+b.g*t*t/2}
}
export function splitPoint(b:Extract<SpatialBoard,{kind:'split'}>,value:number){
  return {x:b.start.x+(b.end.x-b.start.x)*value/1000,y:b.start.y+(b.end.y-b.start.y)*value/1000}
}
export function projectSplit(b:Extract<SpatialBoard,{kind:'split'}>,p:SpatialPoint){
  const dx=b.end.x-b.start.x,dy=b.end.y-b.start.y
  return clamp(Math.round(1000*((p.x-b.start.x)*dx+(p.y-b.start.y)*dy)/(dx*dx+dy*dy)),0,1000)
}

// Uniform solid lamina. The mean of its vertices would bias the answer toward crowded corners.
export function areaCenter(vertices:SpatialPoint[]):SpatialPoint{
  let sum=0,x=0,y=0
  vertices.forEach((a,i)=>{
    const b=vertices[(i+1)%vertices.length]
    const cross=a.x*b.y-b.x*a.y
    sum+=cross
    x+=(a.x+b.x)*cross
    y+=(a.y+b.y)*cross
  })
  return {x:x/(3*sum),y:y/(3*sum)}
}

export function spatialBoard(kind:SpatialKind,seed:number):SpatialBoard{
  const key=seedFor('spatial-v1',kind,seed)
  const r=rng(key)
  const int=(lo:number,hi:number)=>lo+Math.floor(r()*(hi-lo+1))
  const flip=()=>r()<.5
  switch(kind){
    case 'count': {
      const cells=shuffle(Array.from({length:32},(_,i)=>i),key^0x107)
      const stars=cells.slice(0,int(7,24)).map(i=>({
        x:80+120*(i%8)+int(-28,28),y:76+116*Math.floor(i/8)+int(-25,25)
      }))
      return {kind,stars}
    }
    case 'landing': {
      const right=flip(),edge=int(58,125),start={x:right?edge:1000-edge,y:int(280,397)}
      // Keep enough visible arc even on the shortest exposure. Limit acceleration
      // for shallow arcs rather than clipping their airtime after simulation.
      const peak=int(56,187)
      const maxG=2*((Math.sqrt(start.y-peak)+Math.sqrt(landingY-peak))/1.28)**2
      const g=Math.min(int(650,1400),maxG),vy=-Math.sqrt(2*g*(start.y-peak))
      const time=(-vy+Math.sqrt(vy*vy+2*g*(landingY-start.y)))/g
      const draw=int(300,926)
      const reach=draw<496?draw:draw+9 // omit only the perfect midpoint band
      return {kind,start,g,vy,time,vx:(right?1:-1)*(reach-edge)/time,visible:.32+.42*r()}
    }
    case 'split': {
      const [num,den]=[[1,4],[1,3],[2,5],[1,2],[3,5],[2,3],[3,4]][int(0,6)]
      const up=flip(),shift=flip()?1:-1
      const board={kind,num,den,start:{x:int(145,195)+shift*90,y:up?int(300,425):int(69,189)},
        end:{x:int(805,855)+shift*90,y:up?int(69,189):int(300,425)}}
      // Move both ends together when an unconsidered tap at board centre would land on the answer.
      if(Math.abs(projectSplit(board,{x:500,y:250})-1000*num/den)<45){
        board.start.x-=180*shift
        board.end.x-=180*shift
      }
      return board
    }
    case 'center': {
      const radius=int(98,162)
      const mx=Math.ceil(1.15*radius)+25,my=radius+25
      const origin={x:int(mx,1000-mx),y:int(my,500-my)}
      const n=flip()?0:int(5,9),rotation=2*Math.PI*r()
      const outline=Array.from({length:n},(_,i)=>{
        const a=rotation+2*Math.PI*(i+.32*r())/n,rad=radius*(.6+.4*r())
        return {x:Math.round(origin.x+1.15*rad*Math.cos(a)),y:Math.round(origin.y+rad*Math.sin(a))}
      })
      const center=outline.length?areaCenter(outline):origin
      if(Math.hypot(center.x-500,center.y-250)<5){
        const shift=center.x<500?-10:10
        origin.x+=shift
        for(const p of outline)p.x+=shift
      }
      return {kind,origin,radius,outline}
    }
  }
}

export function spatialTarget(b:SpatialBoard):SpatialMove{
  switch(b.kind){
    case 'count':return {value:b.stars.length}
    case 'landing':return {value:Math.round(flightPoint(b,b.time).x)}
    case 'split':return {value:Math.round(1000*b.num/b.den)}
    case 'center':{
      const p=b.outline.length?areaCenter(b.outline):b.origin
      return {x:Math.round(p.x),y:Math.round(p.y)}
    }
  }
}

export function spatialError(a:SpatialMove,b:SpatialMove){
  if('value' in a && 'value' in b)return Math.abs(a.value-b.value)
  if('x' in a && 'x' in b)return Math.hypot(a.x-b.x,a.y-b.y)
  return Infinity
}

// Accept only canonical JSON data properties. Never invoke a submitted getter.
export function evaluateSpatialTrial(kind:SpatialKind,seed:number,move:unknown):number|null{
  try{
    if(!spatialKinds.includes(kind)||!Number.isSafeInteger(seed)||!move||typeof move!=='object'||Array.isArray(move))return null
    const proto=Object.getPrototypeOf(move)
    if(proto!==Object.prototype&&proto!==null)return null
    if(Reflect.ownKeys(move).length!==(kind==='center'?2:1))return null
    const field=(k:string,lo:number,hi:number):number=>{
      const d=Object.getOwnPropertyDescriptor(move,k)
      return d?.enumerable&&Number.isInteger(d.value)&&d.value>=lo&&d.value<=hi?d.value:NaN
    }
    const guess=kind==='center'?{x:field('x',0,1000),y:field('y',0,500)}
      :{value:kind==='count'?field('value',1,30):field('value',0,1000)}
    const error=spatialError(guess,spatialTarget(spatialBoard(kind,seed)))
    if(!Number.isFinite(error))return null
    const range={count:8,landing:330,split:300,center:230}[kind]
    // Within four units every target remains reachable by fine nudges.
    if(kind!=='count'&&error<=4)return 100
    return Math.max(0,100-Math.ceil(error*100/range))
  }catch{return null}
}
