// Keep a last good device save. A second tab must not overwrite a newer game.
export const storageKey='witlands.journey.2'
export const safetyKey=storageKey+'.recovery'
type StoragePort=Pick<Storage,'getItem'|'setItem'>
type Legacy={captured?:boolean,best:number,attempts:number}&Partial<Record<'sound'|'haptics'|'reduced'|'calm'|'large',boolean>>
export type SaveNotice='recovered'|'damaged'|'blocked'|'newer'|'changed'
export type Reviewed={ok:true,raw:string}|{ok:false,issue:SaveNotice}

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
 function commit(next:T,expected:string|null):SaveNotice|undefined{
  if(notice==='newer'||notice==='blocked')return notice
  try{
   const store=getStorage()
   if(store.getItem(storageKey)!==expected)return 'changed'
   if(preserve&&expected===previous&&previous!==null){
     const key=storageKey+'.damaged.'+Date.now()
     if(store.getItem(key)!==null)return 'blocked'
     store.setItem(key,previous)
     preserve=false
   }
   const nextText=JSON.stringify(next)
   const knownCopy=mirrorCurrent&&expected===previous
   if(nextText!==expected){
     // The primary write comes first, so a full device can still save.
     if(store.getItem(storageKey)!==expected)return 'changed'
     store.setItem(storageKey,nextText)
     const stored=store.getItem(storageKey)
     if(stored!==nextText)return stored===expected?'blocked':'changed'
   }
   previous=nextText
   preserve=false
   mirrorCurrent=knownCopy&&nextText===expected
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
 let failed:SaveNotice|undefined
 function write(next:T){return failed=commit(next,previous)}

 // The save a player is looking at in this tab, only while it is also what
 // this tab last read or wrote and what the device still holds. Another
 // tab's newer progress, or a journey that never reached storage, is refused.
 function reviewed(shown:T):Reviewed{
  if(notice==='blocked'||notice==='newer')return {ok:false,issue:notice}
  let raw:string|null
  try{raw=getStorage().getItem(storageKey)}catch{return {ok:false,issue:'blocked'}}
  if(raw!==previous)return {ok:false,issue:'changed'}
  let text:string|undefined
  try{text=JSON.stringify(shown)}catch{/* Not a storable journey. */}
  if(raw===null||preserve||text!==raw)return {ok:false,issue:failed??'changed'}
  return {ok:true,raw}
 }
 // A whole replacement, such as a cloud restore. It is stored first and only
 // a stored value is returned, so the caller never shows unsaved progress.
 function replace(shown:T,build:(current:T)=>T):{ok:true,value:T}|{ok:false,issue:SaveNotice}{
  const now=reviewed(shown)
  if(!now.ok)return now
  let value:T
  try{value=build(shown)}catch{return {ok:false,issue:'changed'}}
  const issue=commit(value,now.raw)
  return issue?{ok:false,issue}:{ok:true,value}
 }

 // Only replay a narrow operation against a fresh, decoded journey. Whole
 // snapshots still use write(), which rejects every stale replacement.
 function edit(current:T,apply:(latest:T)=>T|undefined):
  {ok:true,before:T,value:T}|{ok:false,issue:SaveNotice}{
   if(notice==='blocked'||notice==='newer')return {ok:false,issue:notice}
   let raw:string|null
   try{raw=getStorage().getItem(storageKey)}catch{return {ok:false,issue:'blocked'}}
   const before=raw===previous?current:parse(raw)
   // Never substitute a first-run profile or recovery copy for a removed,
   // damaged or upgraded save in another tab.
   if(!before)return {ok:false,issue:noticeAfterRead()}
   const value=apply(before)
   if(!value)return {ok:false,issue:'changed'}
   const issue=commit(value,raw)
   return issue?{ok:false,issue}:{ok:true,before,value}
 }
 function noticeAfterRead():SaveNotice{return notice==='newer'?'newer':'changed'}
 return {journey,notice,write,edit,reviewed,replace}
}
