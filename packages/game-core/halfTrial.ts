import {rng,seedFor,type Locale} from './common.ts'

export type PanePoint={x:number,y:number}
export type HalfRound={pane:PanePoint[],slope:number,start:number}
export type HalfMove={value:number}
export function halfTitle(locale:Locale){
  return {en:'Equal areas',bs:'Jednake površine',hr:'Jednake površine',sr:'Једнаке површине'}[locale]
}

// Board 1000 × 560. Value is where the parallel cutter crosses the midline.
// Its slope is horizontal travel per unit of vertical travel.
export function halfRound(seed:number):HalfRound{
  const r=rng(seedFor('glass-pane',seed))
  const pick=(low:number,high:number)=>low+Math.floor(r()*(high-low+1))
  const width=pick(370,620),left=pick(48,952-width),flip=r()<.5
  const mid=pick(237,323)
  const point=(u:number,y:number)=>({x:left+Math.round(width*(flip?1-u:u)),y:mid+y})
  // Two strictly ordered chains on opposite sides of mid. A broad end,
  // notches and a tapered tip make the bounding box a poor measure of mass.
  const shoulder=pick(19,44)/100
  const edge=(sign:number)=>{
    const wide=pick(158,201)
    return [
      point(pick(4,13)/100,sign*pick(104,166)),
      point(shoulder,sign*wide),
      point(shoulder+pick(6,14)/100,sign*pick(32,132)),
      point(pick(68,85)/100,sign*pick(18,74)),
    ]
  }
  const pane=[point(0,0),...edge(-1),point(1,0),...edge(1).reverse()]
  const slope=pick(-9,9)/10
  const start=60+Math.floor(rng(seedFor('glass-grip',seed))()*881)
  return {pane,slope,start}
}

export function cutPosition(slope:number,p:PanePoint){
  return p.x-slope*(p.y-280)
}
export function paneArea(points:readonly PanePoint[]){
  let twice=0
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length]
    twice+=a.x*b.y-a.y*b.x
  }
  return Math.abs(twice)/2
}

// Intersect each crossing edge once. At a concavity opposite runs along
// the cut cancel in the signed sum. Fill these paths without stroking them.
export function halfCut(board:HalfRound,value:number){
  const {pane,slope}=board
  const left:PanePoint[]=[],right:PanePoint[]=[]
  for(let i=0;i<pane.length;i++){
    const a=pane[i],b=pane[(i+1)%pane.length]
    const da=cutPosition(slope,a)-value,db=cutPosition(slope,b)-value
    if(da<=0)left.push(a)
    if(da>=0)right.push(a)
    if(da*db<0){
      const t=da/(da-db)
      const p={x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)}
      left.push(p)
      right.push(p)
    }
  }
  const a=paneArea(left),b=paneArea(right)
  return {left,right,a,b,share:a/(a+b)}
}

// Area is monotone under parallel translation. Compare both neighbouring
// integer positions by area, even if the continuous median is between them.
export function halfAnswer(seed:number):HalfMove{
  const board=halfRound(seed)
  const share=(v:number)=>halfCut(board,v).share
  let lo=0,hi=1000
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(share(mid)<.5)lo=mid
    else hi=mid
  }
  return {value:.5-share(lo)<=share(hi)-.5?lo:hi}
}

export function readHalfMove(move:unknown):HalfMove|null{
  try{
    if(!move||typeof move!=='object'||Array.isArray(move))return null
    const proto=Object.getPrototypeOf(move)
    if(proto!==Object.prototype&&proto!==null||Reflect.ownKeys(move).length!==1)return null
    const d=Object.getOwnPropertyDescriptor(move,'value')
    return !!d?.enumerable&&Number.isInteger(d.value)&&d.value>=0&&d.value<=1000?{value:d.value}:null
  }catch{return null}
}
export function evaluateHalfTrial(seed:number,move:unknown):number|null{
  const answer=readHalfMove(move)
  if(!Number.isSafeInteger(seed)||!answer)return null
  const gap=Math.abs(2*halfCut(halfRound(seed),answer.value).share-1)
  // A half percentage point either side of 50 covers integer positioning.
  return gap<=.01?100:Math.max(0,100-Math.round(gap*125))
}
