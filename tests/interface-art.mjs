// Compare the packed native resource to the paths shown on web. No host required.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {columns,markKeys,markURI} from '../src/marks.ts'

const sheet=await readFile('assets/interface/marks.webp')
const b=await chromium.launch()
try{
 const p=await b.newPage()
 await p.route('**/*',r=>r.abort())
 const report=await p.evaluate(async({atlas,columns,entries})=>{
   const decode=async uri=>{
     const img=new Image()
     img.src=uri
     await img.decode()
     return img
   }
   const image=await decode(atlas),s=144
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=s
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   function pixels(src,x=0,y=0){
     ctx.clearRect(0,0,s,s)
     ctx.drawImage(src,-x,-y)
     return ctx.getImageData(0,0,s,s).data
   }
   const items=[]
   for(const [i,[name,uri]] of entries.entries()){
     const a=pixels(image,(i%columns)*s,Math.floor(i/columns)*s)
     const e=pixels(await decode(uri))
     let occupied=0,alphaErrors=0,colourError=0,opaque=0,edge=0
     for(let j=0;j<a.length;j+=4){
       const x=(j/4)%s,y=Math.floor(j/4/s)
       if(a[j+3]!==e[j+3])alphaErrors++
       if(a[j+3]>127)occupied++
       if(x===0||x===s-1||y===0||y===s-1)edge+=a[j+3]
       if(a[j+3]===255&&e[j+3]===255){
         opaque++
         for(let k=0;k<3;k++)colourError+=Math.abs(a[j+k]-e[j+k])
       }
     }
     items.push({name,occupied,alphaErrors,edge,mean:colourError/(3*opaque)})
   }
   return {size:[image.width,image.height],items}
 },{atlas:'data:image/webp;base64,'+sheet.toString('base64'),columns,entries:markKeys.map(k=>[k,markURI(k)])})
 assert.deepEqual(report.size,[columns*144,Math.ceil(markKeys.length/columns)*144])
 for(const item of report.items){
   assert(item.occupied>1250&&item.edge===0,JSON.stringify(item))
   assert(item.alphaErrors<150&&item.mean<5,JSON.stringify(item))
 }
 console.log(report.items.length,'symbols',report.size.join('x'),sheet.length,'bytes',
  'max differing alpha samples',Math.max(...report.items.map(x=>x.alphaErrors)),
  'max mean opaque channel delta',Math.max(...report.items.map(x=>x.mean)).toFixed(2))
}finally{await b.close()}
