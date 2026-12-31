// Keep a last good device save. A second tab must not overwrite a newer game.
export const storageKey='witlands.journey.2'
export const safetyKey=storageKey+'.recovery'
type StoragePort=Pick<Storage,'getItem'|'setItem'>
type Legacy={captured?:boolean,best:number,attempts:number}&Partial<Record<'sound'|'haptics'|'reduced'|'calm'|'large',boolean>>
export type SaveNotice='recovered'|'damaged'|'blocked'|'newer'|'changed'

export function openSave<T extends {save:{version:number}}>(
 getStorage:()=>StoragePort,decode:(raw:T)=>T|undefined,fresh:(old?:Legacy)=>T,
){
 let previous:string|null=null
 let value:T|undefined,notice:SaveNotice|undefined
 let preserve=false
 let mirrorCurrent=false
 function parse(raw:string|null){
  if(!raw)return
  try{
   const item=JSON.parse(raw)
   if(item?.save?.version>2){notice='newer';return}
   return decode(item)
  }catch{return}
 }
 try{
  const store=getStorage()
  previous=store.getItem(storageKey)
  if(previous!==null){
   value=parse(previous)
   if(!value&&!notice){
    value=parse(store.getItem(safetyKey))
    if(!notice){
     preserve=true
     notice=value?'recovered':'damaged'
    }
   }
  }else{
   // A deliberately cleared device must not silently resurrect a profile.
   const legacy=store.getItem('witlands.save.1')
   if(legacy)try{value=fresh(JSON.parse(legacy))}catch{}
  }
 }catch{notice='blocked'}
 const journey=value??fresh()
 function write(next:T):SaveNotice|undefined{
  if(notice==='newer'||notice==='blocked')return notice
  try{
   const store=getStorage()
   if(store.getItem(storageKey)!==previous)return 'changed'
   if(preserve&&previous!==null){
     const key=storageKey+'.damaged.'+Date.now()
     if(store.getItem(key)!==null)return 'blocked'
     store.setItem(key,previous)
     preserve=false
   }
   const nextText=JSON.stringify(next)
   const knownCopy=mirrorCurrent
   if(nextText!==previous){
     // The primary write comes first, so a full device can still save.
     store.setItem(storageKey,nextText)
     previous=nextText
     mirrorCurrent=false
   }
   if(mirrorCurrent)return
   // A previous session can stop between these two writes. Repair the mirror
   // on the first layout pass, even when the primary already matches.
   try{
     const copy=knownCopy?null:store.getItem(safetyKey)
     if(copy!==nextText){
       if(copy){
         try{if(JSON.parse(copy)?.save?.version>2)return}catch{/* Replace a damaged mirror. */}
       }
       if(store.getItem(storageKey)!==previous)return 'changed'
       store.setItem(safetyKey,nextText)
     }
     mirrorCurrent=true
   }catch{/* Keep the successful primary and try the mirror on the next write. */}
  }catch{return 'blocked'}
 }
 return {journey,notice,write}
}
