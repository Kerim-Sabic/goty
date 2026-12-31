// Cache references only. A source owns its buffer for the lifetime of playback.
type PCM=Pick<AudioBuffer,'length'|'numberOfChannels'|'duration'>
type Group='pinned'|'short'|'cheers'|'long'
type Entry<T>={promise:Promise<T>,used:number,bytes:number,group?:Group,instant?:T}
const MiB=1024*1024
// At 48 kHz this fits the warm set, one complete family and two 30 s beds
// plus a field. Browsing costumes cannot evict the opening controls.
const limits={short:4*MiB,cheers:3*MiB,long:12*MiB}

export function createEffectCache<T extends PCM>(
  decode:(id:number)=>Promise<T>,contacts:ReadonlySet<number>,cheers:ReadonlySet<number>
){
  const entries=new Map<number,Entry<T>>()
  const bytes={pinned:0,short:0,cheers:0,long:0}
  let clock=0,longCount=0

  function retain(id:number,entry:Entry<T>,clip:T,field:boolean){
    const group=contacts.has(id)?'pinned':field||clip.duration>5?'long':cheers.has(id)?'cheers':'short'
    const size=clip.length*clip.numberOfChannels*Float32Array.BYTES_PER_ELEMENT
    // Return an unusually large take to this caller without flushing the pool.
    if(group!=='pinned'&&size>limits[group]){
      entries.delete(id)
      return
    }
    entry.group=group
    entry.bytes=size
    bytes[group]+=size
    if(group==='pinned'){
      entry.instant=clip
      return
    }
    if(group==='long')longCount++
    // Age follows requests, not completion order. A slow old preload can
    // evict itself. Pending requests have no group and stay coalesced.
    while(bytes[group]>limits[group]||(group==='long'&&longCount>3)){
      let key=id,oldest=entry
      for(const [candidate,item] of entries){
        if(item.group===group&&item.used<oldest.used){
          key=candidate
          oldest=item
        }
      }
      entries.delete(key)
      bytes[group]-=oldest.bytes
      if(group==='long')longCount--
      if(oldest===entry)break
    }
  }

  function buffer(id:number,field=false){
    const hit=entries.get(id)
    if(hit){
      hit.used=++clock
      return hit.promise
    }
    const promise=decode(id).then(clip=>{
      retain(id,entry,clip,field)
      return clip
    },error=>{
      entries.delete(id)
      throw error
    })
    const entry:Entry<T>={promise,used:++clock,bytes:0}
    entries.set(id,entry)
    return promise
  }

  return {buffer,instant:(id:number)=>entries.get(id)?.instant,usage:()=>({...bytes})}
}
