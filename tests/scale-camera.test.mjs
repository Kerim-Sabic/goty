import test from 'node:test'
import assert from 'node:assert/strict'
import {projectPair,magnify,scaleStage} from '../packages/game-core/scaleCamera.ts'
import {chain,meters,referenceFor} from '../packages/game-core/scale.ts'
import {band} from '../packages/game-core/scalePresentation.ts'
import anchors from '../art/scale/anchors.json' with {type:'json'}
import sizes from '../art/benchmarks/sizes.json' with {type:'json'}
function dim(id){
 const v=anchors[id]??sizes.find(s=>s.id===id)??(id==='fridge'?{width:338,height:687,pxPerMeter:357.358}:undefined)
 if(!v)throw Error(`Uncalibrated specimen ${id}`)
 const px=v.real?.pxPerMeter??v.pxPerMeter
 return {width:(v.width??v.pxWidth)/px,height:(v.height??v.pxHeight)/px,size:768/px}
}

test('the practice lens clears every legal tick, preserving relative scale and headroom',()=>{
 let n=0,worst=Infinity,pairs=0,max=0
 for(const [i,item] of chain.entries())for(const [j,ref] of chain.entries()){
  const rel=meters(item)/meters(ref)
  if(i===j||j!==referenceFor(i)&&(rel<.4||rel>3.35))continue
  pairs++
  const a=dim(ref.id),b=dim(item.id)
  const {lo,hi,step}=band(item.unit)
  for(const [w,h] of [[320,165],[320,193],[320,218],[390,455],[430,536],[650,355]]){
   const camera=scaleStage(w,h,w===320)
   const {room,pad}=camera
   for(let t=0;t<=Math.round((hi-lo)/step);t++){
    const v=+(lo+t*step).toFixed(2)
    const f=projectPair(camera,a,b,v/item.truth),k=magnify(f)
    if(!Number.isFinite(f.ref+f.obj+f.lift+k)||f.ref<=0||f.obj<=0)throw Error('invalid projection')
    if(k&&(k<0?f.ref:f.obj)*Math.abs(k)>68.00001)throw Error('inset out of frame')
    n++
    if(Math.abs(f.obj/b.size/(f.ref/a.size)-v/item.truth)>1e-7)throw Error('ratio')
    for(const [d,x,z] of [[a,f.refX,f.ref],[b,f.objX,f.obj]]){
     const major=z*d.height/d.size,half=z*d.width/d.size*.5,top=room+22-major
     const edge=w/2-Math.abs(x)-half
     worst=Math.min(worst,edge,top)
     if(edge<0||top<20||k&&top<112&&w/2-Math.sign(k)*x-half<pad+76)throw Error(JSON.stringify({i,j,w,h,k,v,edge,top,x,z}))
    }
    max=Math.max(max,Math.abs(k))
   }
  }
 }
 assert.equal(pairs,169)
 assert.equal(n,3402174)
 assert.ok(worst>=0&&max>1)
})
