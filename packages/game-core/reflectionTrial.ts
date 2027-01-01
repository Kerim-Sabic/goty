import {clamp,rng,seedFor,type Locale} from './common.ts'

export type ReflectionPoint={x:number,y:number}
type Point=ReflectionPoint
export type Mirror={origin:Point,normal:Point}
export function reflectionTitle(locale:Locale){
 return {en:'Reflection',bs:'Odraz',hr:'Odraz',sr:'Одраз'}[locale]
}

// The normal need not be a unit vector. Subtract twice the signed projection.
export function reflectPoint(p:Point,{origin:o,normal:n}:Mirror):Point{
 const k=2*((p.x-o.x)*n.x+(p.y-o.y)*n.y)/(n.x*n.x+n.y*n.y)
 return {x:p.x-k*n.x,y:p.y-k*n.y}
}

export function reflectionRound(seed:number){
 const r=rng(seedFor('reflection-v1',seed))
 const point=()=>({x:90+Math.floor(r()*821),y:90+Math.floor(r()*321)})
 // Start with integer anchors, then bisect. This avoids quantizing an
 // oblique reflection and makes the optimal move exactly representable.
 let source={x:160,y:360},target={x:740,y:120}
 for(let i=0;i<48;i++){
  const a=point(),b=point()
  const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y)
  if(dx*dx+dy*dy<220**2||dx>5*dy||dy>5*dx)continue
  source=a
  target=b
  break
 }
 const dx=target.x-source.x,dy=target.y-source.y,len=Math.hypot(dx,dy)
 const mirror={origin:{x:(source.x+target.x)/2,y:(source.y+target.y)/2},normal:{x:dx/len,y:dy/len}}
 // Tangential separation leaves room for individual perpendicular guides.
 const angle=Math.atan2(dx,-dy)+(r()-.5)*.76
 const c=Math.cos(angle),s=Math.sin(angle),hand=r()<.5?-1:1
 const offset=(x:number,y:number)=>({x:source.x+x*c-y*s,y:source.y+x*s+y*c})
 const stars=[source,offset(-58,hand*(13+12*r())),offset(32,-hand*27),offset(63,hand*4)]
 const image=stars.map(p=>reflectPoint(p,mirror))
 const start=Math.hypot(source.x-500,source.y-250)>154?{x:500,y:250}:{x:source.x<500?730:270,y:250}
 return {source,mirror,stars,image,target,start}
}
export function reflectionAnswer(seed:number):Point{
 return reflectionRound(seed).target
}

export function evaluateReflectionTrial(seed:number,move:unknown):number|null{
 try{
  if(!Number.isSafeInteger(seed)||!move||typeof move!=='object'||Array.isArray(move))return null
  const proto=Object.getPrototypeOf(move)
  if((proto!==null&&proto!==Object.prototype)||Reflect.ownKeys(move).length!==2)return null
  function field(key:string,max:number){
   const d=Object.getOwnPropertyDescriptor(move as object,key)
   return d?.enumerable&&Number.isInteger(d.value)&&d.value>=0&&d.value<=max?d.value:NaN
  }
  const x=field('x',1000),y=field('y',500)
  if(!Number.isFinite(x+y))return null
  const a=reflectionAnswer(seed)
  const error=Math.hypot(x-a.x,y-a.y)
  return error<=4?100:Math.max(0,100-Math.ceil((error-4)/2))
 }catch{return null}
}

// Tap to relocate, grab anywhere on the figure to translate. Only a release
// commits. Cancel, lost capture or a second contact restores the prior mark.
export function reflectionPosition(x:number,y:number):Point{
 return {x:clamp(Math.round(x),0,1000),y:clamp(Math.round(y),0,500)}
}
export type ReflectionDrag={id:number,down:Point,offset:Point,preview:Point,moved:boolean}
export function reflectionGesture(active:ReflectionDrag|undefined,mark:Point,id:number,
 phase:'start'|'move'|'end'|'cancel',p:Point):{active?:ReflectionDrag,commit?:Point}{
 if(phase==='cancel'||!Number.isFinite(p.x+p.y))return {}
 if(phase==='start'){
  if(active)return {}
  const grab=Math.hypot(p.x-mark.x,p.y-mark.y)<=80
  const offset=grab?{x:mark.x-p.x,y:mark.y-p.y}:{x:0,y:0}
  return {active:{id,down:p,offset,preview:grab?mark:reflectionPosition(p.x,p.y),moved:false}}
 }
 if(active?.id!==id)return {active}
 const moved=active.moved||Math.hypot(p.x-active.down.x,p.y-active.down.y)>9
 const preview=reflectionPosition(p.x+active.offset.x,p.y+active.offset.y)
 if(phase==='end')return {commit:moved?preview:reflectionPosition(p.x,p.y)}
 return {active:{...active,moved,preview}}
}
