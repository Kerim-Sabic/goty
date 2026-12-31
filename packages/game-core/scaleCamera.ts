// Calibrated silhouettes in metres. Both subjects use the same scale.
export type Specimen={width:number,height:number,size:number}
export function scaleStage(w:number,available:number,compact:boolean){
 const size=Math.max(145,Math.min(w-12,available*1.07))
 const margin=Math.max(0,available-size*.9)*.28+(compact?8:0)
 const floor=size*.224,stageW=size*1.108,stageH=stageW*1300/1200
 // Leave room for the entrance lens and for the lock animation to lift.
 const room=Math.max(64,available-margin-floor-22)
 const pad=Math.max(8,(w-size)/2-65)
 return {w,size,margin,floor,stageW,stageH,room,pad,gap:size*.054}
}

// An inset is a second view of the current projection. Only the projected
// WebP sizes choose its side and zoom, never error or answer proximity.
export type Projection={ref:number,obj:number}
export function magnify(f:Projection){
 'worklet'
 const edge=Math.min(f.ref,f.obj)
 if(edge>34)return 0
 const power=2**Math.floor(Math.log2(68/edge))
 return (f.ref<f.obj?-1:1)*(edge*power*1.5<=68?power*1.5:power)
}

// Common camera follows both silhouettes continuously. Their contact
// points stay on the same floor, even at the ends of a wide unit band.
export function projectPair(stage:ReturnType<typeof scaleStage>,a:Specimen,b:Specimen,ratio:number){
 'worklet'
 const {size,w,room,pad,gap}=stage
 const width=a.width+b.width*ratio
 const height=Math.max(a.height,b.height*ratio)
 const fit=Math.min(size*.84/width,size*.58/height,room/(height*1.04))
 // Ease in the extra side clearance before the inset appears. A single
 // translation and one common px scale keep both subjects on the dais.
 // Include the inset's own effect on fit when deciding its clearance.
 const edge=(w-size*.894)/2
 const tight=Math.min(fit,(w-pad-86-gap-edge)/width)
 const small=Math.min(a.size,b.size*ratio)*tight
 const headroom=room+22-fit*height
 const nearTop=Math.min(1,Math.max(0,(152-headroom)/30))
 const reserve=nearTop*Math.min(1,Math.max(0,(56-small)/22))*(pad+86)
 const px=Math.min(fit,(w-reserve-gap-edge)/width)
 const shift=Math.max(0,reserve+(width*px+gap-w)/2)*(a.size<b.size*ratio?1:-1)
 return {refX:shift-(gap+b.width*ratio*px)/2,objX:shift+(gap+a.width*px)/2,
  ref:a.size*px,obj:b.size*ratio*px,lift:Math.max(0,room-b.height*ratio*px)}
}
