import {Image,Platform} from 'react-native'
import {Asset} from 'expo-asset'
import {Skia,type SkImage} from '@shopify/react-native-skia'
import {art} from './art'

const web=Platform.OS==='web'
type Entry={
  key:string
  pins:number
  bytes:number
  image?:SkImage
  preview?:ImageBitmap
  pending?:Promise<SkImage>
  release?:boolean
}
const pool=new Map<string,Entry>()
// The budget is for reusable decoded RGBA storage. Live views own their
// sheets until unmount. Never dispose an image still in a drawing.
let budget=8*1024*1024
function trim(){
  let bytes=0
  for(const e of pool.values())bytes+=e.bytes
  for(const e of pool.values()){
    if(e.pins||!e.image||(!e.release&&bytes<=budget))continue
    pool.delete(e.key)
    bytes-=e.bytes
    e.preview?.close()
    e.image.dispose()
  }
}
export function releaseIslandTextures(){
  for(const e of pool.values())e.release=true
  trim()
}

// A stalled atlas can leave every plot disabled. Bound the whole HTTP
// transfer, including a body that stops after a successful response header.
async function fetchSheet(uri:string){
  const controller=new AbortController()
  const alarm=setTimeout(()=>controller.abort(),10000)
  try{
    const response=await fetch(uri,{signal:controller.signal})
    if(!response.ok)throw Error('Island load failed')
    return await response.arrayBuffer()
  }finally{clearTimeout(alarm)}
}

// A half-size first-paint copy is only useful for prewarmed base sheets.
// Reuse the response bytes, never fetch twice for the two renderers.
async function load(entry:Entry,preview:boolean){
  const {key}=entry
  const source=art['realm/atlas/'+key]
  if(!source)throw Error('Missing island sheet')
  const uri=web?Asset.fromModule(source).uri:Image.resolveAssetSource(source)?.uri
  if(!uri)throw Error('Missing island URI')
  const bytes=web?await fetchSheet(uri):undefined
  const data=bytes?Skia.Data.fromBytes(new Uint8Array(bytes)):await Skia.Data.fromURI(uri)
  try{
    const image=Skia.Image.MakeImageFromEncoded(data)
    if(!image)throw Error('Unreadable island sheet')
    if(preview&&bytes&&typeof createImageBitmap==='function'&&!key.startsWith('mask-')){
      void createImageBitmap(new Blob([bytes],{type:'image/webp'}),{resizeWidth:512,resizeHeight:256}).then(bitmap=>{
        if(pool.get(key)!==entry||bitmap.width>512){bitmap.close();return}
        entry.preview=bitmap
        entry.bytes+=bitmap.width*bitmap.height*4
        trim()
      }).catch(()=>{ /* The Skia path works without a preview. */ })
    }
    return image
  }finally{data.dispose()}
}
function retain(key:string,preview:boolean){
  const existing=pool.get(key)
  if(existing){
    existing.pins++
    pool.delete(key)
    pool.set(key,existing)
    return existing
  }
  const e:Entry={key,pins:1,bytes:0}
  pool.set(key,e)
  e.pending=load(e,preview).then(image=>{
    e.image=image
    e.bytes+=image.width()*image.height()*4
    e.pending=undefined
    trim()
    return image
  },error=>{
    pool.delete(key)
    throw error
  })
  return e
}

export type Sheets=ReadonlyMap<string,SkImage>
export function acquireSheets(keys:string[],small:boolean,ready:(images:Sheets)=>void,fail:()=>void,preview=false){
  budget=(small?8:14)*1024*1024
  const entries=keys.map(k=>retain(k,preview))
  let active=true
  const deliver=()=>{
    if(active)ready(new Map(entries.map(e=>[e.key,e.image!])))
  }
  if(entries.every(e=>e.image))deliver()
  else void Promise.all(entries.map(e=>e.pending)).then(deliver,()=>{if(active)fail()})
  return ()=>{
    if(!active)return
    active=false
    for(const e of entries)e.pins--
    // Let the committed Skia picture release its own references first.
    queueMicrotask(trim)
  }
}

// Called only while the route is on screen. No preloading other worlds.
// Keep the role/realm catalog out of this module to avoid a UI import cycle.
export function warmIsland(world:number,w:number,h:number,large:boolean,horizon:number){
  if(!web||world<0||world>5)return
  const small=(w>=550&&h<530?Math.min((w-Math.max(294,Math.round(w*.49)))*.34,(h-22)/3.38)
    :Math.min(w*.343,(h-(h<740?294:349)-(large?22:0))/3.61))<72
  const size=small?128:256
  const page=[0,6,7,3,4,5][world]
  const keys=world?[size+'-'+page,'mask-256-'+page]:[size+'-0',size+'-1',size+'-2','mask-256-0','mask-256-1','mask-256-2']
  keys.push('valley-'+Math.floor(world/2))
  void Image.prefetch(Asset.fromModule(horizon).uri).catch(()=>{})
  return acquireSheets(keys,small,()=>{},()=>{},true)
}

export function previewSheet(key:string){
  return pool.get(key)?.preview
}
