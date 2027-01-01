import {Image,Platform} from 'react-native'
import {Asset} from 'expo-asset'
import {Skia,type SkImage} from '@shopify/react-native-skia'
import {art} from './art'
import {personalLayout} from './personalLayout'

const web=Platform.OS==='web'
type Preview=boolean|'personal'
type Entry={
  key:string
  pins:number
  bytes:number
  image?:SkImage
  want:Preview
  encoded?:Blob
  preview?:ImageBitmap
  decoding?:Promise<void>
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

// A personal map with one art page can use full browser sheets. Large
// manifests only keep a half-size neutral preview for the WebGL handoff.
// Reuse the response bytes, never fetch twice for the two renderers.
function decodePreview(entry:Entry){
  const {key,want,encoded}=entry
  if(!encoded||!want||(want!=='personal'&&key.startsWith('mask-')))return
  const full=want==='personal'
  const task=Promise.resolve().then(()=>full?createImageBitmap(encoded):
    createImageBitmap(encoded,{resizeWidth:512,resizeHeight:256})).then(bitmap=>{
      // A rotation can request full resolution before the thumbnail arrives.
      if(pool.get(key)!==entry||entry.decoding!==task||bitmap.width>(full?1024:512)){
        bitmap.close()
        return
      }
      if(entry.preview){
        entry.bytes-=entry.preview.width*entry.preview.height*4
        entry.preview.close()
      }
      if(full){
        entry.encoded=undefined
        entry.bytes-=encoded.size
      }
      entry.preview=bitmap
      entry.bytes+=bitmap.width*bitmap.height*4
      trim()
    }).catch(()=>{ /* Skia still owns the original. */ })
  entry.decoding=task
}
async function load(entry:Entry){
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
    if(bytes&&typeof createImageBitmap==='function'&&
      (entry.want||key.startsWith('valley-')||key.startsWith('mask-'))){
      // Keep only the compressed source for a possible compact → portrait
      // promotion. Count it against the same cache budget and drop it at full size.
      try{
        entry.encoded=new Blob([bytes],{type:'image/webp'})
        entry.bytes+=entry.encoded.size
        decodePreview(entry)
      }catch{ /* optional web preview */ }
    }
    return image
  }finally{data.dispose()}
}
function retain(key:string,preview:Preview){
  const existing=pool.get(key)
  if(existing){
    existing.pins++
    pool.delete(key)
    pool.set(key,existing)
    if(preview==='personal'&&existing.want!=='personal'){
      existing.want='personal'
      decodePreview(existing)
    }
    return existing
  }
  const e:Entry={key,pins:1,bytes:0,want:preview}
  pool.set(key,e)
  e.pending=load(e).then(image=>{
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
export function acquireSheets(keys:string[],small:boolean,ready:(images:Sheets)=>void,fail:()=>void,preview:Preview=false){
  budget=(small?8:14)*1024*1024
  const entries=keys.map(k=>retain(k,preview))
  let active=true
  let delay:ReturnType<typeof setTimeout>|undefined
  const deliver=()=>{
    const publish=()=>{if(active)ready(new Map(entries.map(e=>[e.key,e.image!])))}
    if(!active)return
    if(preview!=='personal'||entries.every(e=>!e.decoding||(e.preview&&e.preview.width===e.image?.width())))return publish()
    // A slow optional bitmap decode must not hold an otherwise ready island.
    let sent=false
    const once=()=>{if(!sent){sent=true;clearTimeout(delay);publish()}}
    delay=setTimeout(once,100)
    void Promise.all(entries.map(e=>e.decoding)).then(once)
  }
  if(entries.every(e=>e.image))deliver()
  else void Promise.all(entries.map(e=>e.pending)).then(deliver,()=>{if(active)fail()})
  return ()=>{
    if(!active)return
    active=false
    clearTimeout(delay)
    for(const e of entries)e.pins--
    // Let the committed Skia picture release its own references first.
    queueMicrotask(trim)
  }
}

// Called only while the route is on screen. No preloading other worlds.
// Keep the role/realm catalog out of this module to avoid a UI import cycle.
export function warmIsland(world:number,w:number,h:number,large:boolean,horizon:number){
  if(!web||world<0||world>5)return
  const small=personalLayout(w,h,large).side<72
  const size=small?128:256
  const page=[0,6,7,3,4,5][world]
  const keys=world?[size+'-'+page,'mask-256-'+page]:[size+'-0',size+'-1',size+'-2','mask-256-0','mask-256-1','mask-256-2']
  keys.push('valley-'+Math.floor(world/2))
  void Image.prefetch(Asset.fromModule(horizon).uri).catch(()=>{})
  return acquireSheets(keys,small,()=>{},()=>{},world&&!small?'personal':true)
}

export function fullSheets(images:Sheets){
  for(const [key,image] of images){
    const bitmap=previewSheet(key)
    if(!bitmap||bitmap.width!==image.width()||bitmap.height!==image.height())return false
  }
  return images.size>0
}

export function previewSheet(key:string){
  return pool.get(key)?.preview
}
