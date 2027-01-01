// Compress only public, immutable game files. This module never sees cookies or API replies.
import {readFile} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {brotliCompress,brotliDecompress,constants,gzip} from 'node:zlib'
const br=promisify(brotliCompress),gz=promisify(gzip)
const unpack=promisify(brotliDecompress)
const cache=new Map()
const limit=12*1024*1024
let bytes=0

export function coding(header=''){
  const q=new Map()
  for(const item of header.toLowerCase().split(',')){
    const hit=/^\s*(br|gzip|identity|\*)\s*(?:;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/.exec(item)
    if(hit)q.set(hit[1],Number(hit[2]??1))
  }
  const weight=name=>q.get(name)??q.get('*')??0
  const best=weight('br')>=weight('gzip')?'br':'gzip'
  const identity=q.get('identity')??(q.get('*')===0?0:undefined)
  if(weight(best)>0&&weight(best)>=(identity??0))return best
  return identity===0?'none':'identity'
}

const cacheKey=(file,stat,method)=>[method,stat.size,stat.mtimeMs,stat.ctimeMs,stat.ino,file].join(' ')
const tags=new Map()

// The zip includes names that never change (notably canvaskit.wasm) alongside
// hashed Expo names. Check stable names on every reuse across game updates.
export function staticPolicy(path){
  return /[.-][a-f0-9]{32}\.(?:js|ttf|woff2|webp|mp3|wav|png)$/i.test(path)
    ?'private, max-age=31536000, immutable':'private, no-cache'
}
export function notModified(header,tag){
  return !!header&&(header.trim()==='*'||header.split(',').some(x=>x.trim().replace(/^W\//,'')===tag))
}
export function fileTag(file,stat,method){
  const key=cacheKey(file,stat,method)
  if(tags.has(key))return tags.get(key)
  const task=(async()=>{
    const hash=createHash('sha256')
    if(method==='identity'&&!file.endsWith('.br')){
      for await(const chunk of createReadStream(file))hash.update(chunk)
    }else hash.update(await encoded(file,stat,method))
    return '"'+hash.digest('base64url')+'"'
  })()
  if(tags.size>=1024)tags.delete(tags.keys().next().value)
  tags.set(key,task)
  task.catch(()=>{if(tags.get(key)===task)tags.delete(key)})
  return task
}

export async function encoded(file,stat,method){
  const key=cacheKey(file,stat,method)
  const prior=cache.get(key)
  if(prior)return prior
  const task=readFile(file).then(async data=>{
    // A portable ZIP ships just one representation for each large script
    // and the renderer. Identity, partial and gzip clients see the original.
    if(file.endsWith('.br')){
      if(method==='br')return data
      data=await unpack(data,{maxOutputLength:32*1024*1024})
    }
    if(method==='identity')return data
    return method==='br'?br(data,{params:{[constants.BROTLI_PARAM_QUALITY]:4}}):gz(data,{level:5})
  })
  cache.set(key,task)
  try{
    const data=await task
    cache.delete(key)
    if(data.length<=limit){
      for(const [name,v] of cache){
        if(bytes+data.length<=limit)break
        if(Buffer.isBuffer(v)){cache.delete(name);bytes-=v.length}
      }
      bytes+=data.length
      cache.set(key,data)
    }
    return data
  }catch(e){
    cache.delete(key)
    throw e
  }
}
