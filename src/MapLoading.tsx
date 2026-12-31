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
   const layersWithArt=layers.map(p=>({p,image:previewSheet(source(p))}))
   if(layersWithArt.some(({image})=>!image))return
   canvas.width=canvas.clientWidth
   canvas.height=canvas.clientHeight
   const ctx=canvas.getContext('2d')
   if(!ctx)return
   for(const {p,image} of layersWithArt){
     if(!image)continue
     const frame=(p.plain??p.land)%8
     ctx.drawImage(image,frame%4*128,Math.floor(frame/4)*128,128,128,
       p.x-side*.5,p.y-side*.60-(p.lift??0),side,side)
   }
   canvas.dataset.painted='true'
 },[layers,side,source])
 return <canvas aria-hidden ref={ref} data-testid="first-terrain" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}/>
}
