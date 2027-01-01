import React,{useLayoutEffect,useRef} from 'react'
import type {Plot} from './Island'
import {previewSheet} from './textureCache'

// The browser may need a new WebGL context. Paint the real neutral terrain
// under it during that handoff. Never draw scores, ownership or hit targets.
export function MapLoading({layers,side,source}:{layers:Plot[],side:number,source:(p:Plot)=>string}){
 const ref=useRef<HTMLCanvasElement>(null)
 useLayoutEffect(()=>{
   const canvas=ref.current
   if(!canvas)return
   // A pending world must never show the previous island, even when its
   // optional preview was evicted or the browser refuses a canvas operation.
   delete canvas.dataset.painted
   canvas.width=canvas.clientWidth
   canvas.height=canvas.clientHeight
   try{
     const layersWithArt=layers.map(p=>({p,image:previewSheet(source(p))}))
     if(layersWithArt.some(({image})=>!image))return
     const ctx=canvas.getContext('2d')
     if(!ctx)return
     for(const {p,image} of layersWithArt){
       if(!image)continue
       const frame=(p.plain??p.land)%8
       const cell=image.width/4
       ctx.drawImage(image,frame%4*cell,Math.floor(frame/4)*cell,cell,cell,
         p.x-side*.5,p.y-side*.60-(p.lift??0),side,side)
     }
     canvas.dataset.painted='true'
   }catch{
     // Discard a partially drawn preview. The real surface owns readiness.
     canvas.width=0
   }
 },[layers,side,source])
 return <canvas aria-hidden ref={ref} data-testid="first-terrain" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}/>
}
