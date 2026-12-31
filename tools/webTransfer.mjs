// Compress only public, immutable game files. This module never sees cookies or API replies.
import {readFile} from 'node:fs/promises'
import {promisify} from 'node:util'
import {brotliCompress,constants,gzip} from 'node:zlib'
const br=promisify(brotliCompress),gz=promisify(gzip)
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

export async function encoded(file,stat,method){
  const key=method+' '+stat.size+' '+stat.mtimeMs+' '+file
  const prior=cache.get(key)
  if(prior)return prior
  const task=readFile(file).then(data=>method==='br'
    ?br(data,{params:{[constants.BROTLI_PARAM_QUALITY]:4}})
    :gz(data,{level:5}))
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
