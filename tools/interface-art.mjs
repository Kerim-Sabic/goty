// Rasterise the same original path definitions for iOS and Android.
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {markKeys,markURI,columns} from '../src/marks.ts'

const browser=await chromium.launch()
try{
 const page=await browser.newPage()
 const result=await page.evaluate(async({images,columns})=>{
   const c=document.createElement('canvas'), side=144
   c.width=columns*side
   c.height=Math.ceil(images.length/columns)*side
   const g=c.getContext('2d')
   for(const [i,url] of images.entries()){
     const image=new Image()
     image.src=url
     await image.decode()
     g.drawImage(image,(i%columns)*side,Math.floor(i/columns)*side,side,side)
   }
   return c.toDataURL('image/webp',.98)
 },{images:markKeys.map(markURI),columns})
 if(!result.startsWith('data:image/webp;base64,'))throw Error('WebP rendering unavailable')
 const bytes=Buffer.from(result.split(',')[1],'base64')
 await mkdir('assets/interface',{recursive:true})
 await writeFile('assets/interface/marks.webp',bytes)
 console.log(markKeys.length,'marks',bytes.length,'bytes')
}finally{await browser.close()}
