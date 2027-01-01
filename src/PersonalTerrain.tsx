import React,{useLayoutEffect,useMemo,useRef} from 'react'
import type {Plot} from './Island'
import {previewSheet,type Sheets} from './textureCache'

type Props={
  layers:Plot[],side:number,images:Sheets,source:(p:Plot)=>string,mask:(p:Plot)=>string,
  matrices:number[][],ready:()=>void,fallback:()=>void
}
type Stamp={key:string,canvas:HTMLCanvasElement}

// Same linear coverage as the Skia ColorMatrix. Reuse a single small overlay per
// owned plot throughout a capture. Never sample a sheet on each animation frame.
function ownership(mask:ImageBitmap,frame:number,matrix:number[]){
 const stamp=document.createElement('canvas')
 const n=mask.width/4
 stamp.width=stamp.height=n
 const pen=stamp.getContext('2d',{willReadFrequently:true})
 if(!pen)throw Error('Missing coverage canvas')
 pen.drawImage(mask,frame%4*n,Math.floor(frame/4)*n,n,n,0,0,n,n)
 const pixels=pen.getImageData(0,0,n,n)
 const data=pixels.data
 const r=matrix[4]*255,g=matrix[9]*255,b=matrix[14]*255
 for(let i=0;i<data.length;i+=4){
   data[i+3]=matrix[15]*data[i]+matrix[16]*data[i+1]
   data[i]=r
   data[i+1]=g
   data[i+2]=b
 }
 pen.putImageData(pixels,0,0)
 return stamp
}

// The small, flat personal island is already in painter order. Drawing its
// atlas cells avoids allocating a WebGL context on every visit to the Map.
// Native, fog, shared realms and unsupported browsers keep the Skia renderer.
export function PersonalTerrain({layers,side,images,source,mask,matrices,ready,fallback}:Props){
 const ref=useRef<HTMLCanvasElement>(null)
 const stamps=useMemo(()=>new Map<number,Stamp>(),[images])
 const previous=useRef('')
 const redraw=useRef<()=>void>(()=>{})
 const painted=useRef<Sheets|undefined>(undefined)
 useLayoutEffect(()=>{
   const canvas=ref.current
   if(!canvas)return
   const draw=()=>{
     try{
       const w=canvas.clientWidth,h=canvas.clientHeight
       if(!w||!h)return
       const ratio=window.devicePixelRatio||1
       const width=Math.round(w*ratio),height=Math.round(h*ratio)
       if(width*height>4096*2160||width>4096||height>4096){fallback();return}
       if(canvas.width!==width)canvas.width=width
       if(canvas.height!==height)canvas.height=height
       const key=[width,height,side,...layers.map(p=>
         [p.id,p.x,p.y,p.flip,p.lift,p.owner,p.plain,p.land,p.variant].join(':'))].join('/')
       if(painted.current===images&&previous.current===key)return
       const pen=canvas.getContext('2d')
       if(!pen){fallback();return}
       pen.setTransform(width/w,0,0,height/h,0,0)
       pen.clearRect(0,0,w,h)
       for(const p of layers){
         const bitmap=previewSheet(source(p))
         if(!bitmap){fallback();return}
         const frame=(p.plain??p.land)%8,cell=bitmap.width/4
         const span=side*(p.flip??1)
         if(span<=0)continue
         const x=p.x-span*.5,y=p.y-side*.6-(p.lift??0)
         pen.drawImage(bitmap,frame%4*cell,Math.floor(frame/4)*cell,cell,cell,x,y,span,side)
         const sheet=mask(p)
         if(!sheet||p.owner==null)continue
         const key=sheet+'/'+frame+'/'+p.owner
         let stamp=stamps.get(p.id)
         if(!stamp||stamp.key!==key){
           const coverage=previewSheet(sheet)
           if(!coverage){fallback();return}
           stamp={key,canvas:ownership(coverage,frame,matrices[p.owner])}
           stamps.set(p.id,stamp)
         }
         pen.drawImage(stamp.canvas,x,y,span,side)
       }
       previous.current=key
       painted.current=images
     }catch{fallback()}
   }
   redraw.current=draw
   draw()
 })
 useLayoutEffect(()=>{
   const canvas=ref.current
   if(!canvas)return
   let reported=false
   const report=()=>{
     if(!reported&&painted.current===images){reported=true;ready()}
   }
   const frame=requestAnimationFrame(report)
   const resize=new ResizeObserver(()=>{redraw.current();report()})
   resize.observe(canvas)
   canvas.addEventListener('contextlost',fallback)
   return ()=>{
     cancelAnimationFrame(frame)
     resize.disconnect()
     canvas.removeEventListener('contextlost',fallback)
   }
 },[images,ready,fallback])
 return <canvas ref={ref} aria-hidden data-testid="personal-terrain"
   style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}/>
}
