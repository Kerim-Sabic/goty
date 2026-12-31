import React,{useEffect,useRef,useState} from 'react'
import {Image,Platform,View} from 'react-native'
import {Asset} from 'expo-asset'
import {art} from './art'
import {SkyWorld} from './Realms'
import {T,CTA,Tap,center,white,fill,useScreen} from './ui'
import {navy} from './Chrome'

// WebKit may evict prefetched images immediately. Keep only the compressed
// Endless set for this page's lifetime. Mounted images keep their own source.
// Navigation away from the document releases its object URLs automatically.
const stored=new Map<string,{url:string,bytes:number}>()
let retained=0
export async function warmSpecimen(name:string){
 if(Platform.OS!=='web'||!name.startsWith('scale/')||!art[name])return false
 if(stored.has(name))return true
 if(stored.size>=24||typeof URL.createObjectURL!=='function')return false
 const control=new AbortController(),timeout=setTimeout(()=>control.abort(),8000)
 try{
   const response=await fetch(Asset.fromModule(art[name]).uri,{signal:control.signal,cache:'force-cache'})
   if(!response.ok)return false
   const data=await response.blob()
   if(stored.has(name))return true
   if(!data.size||retained+data.size>2*1024*1024||stored.size>=24)return false
   stored.set(name,{url:URL.createObjectURL(data),bytes:data.size})
   retained+=data.size
   return true
 }finally{clearTimeout(timeout)}
}

function forget(name:string,url:string){
 const entry=stored.get(name)
 if(!entry||entry.url!==url)return
 stored.delete(name)
 retained-=entry.bytes
 URL.revokeObjectURL(url)
}

export function ScaleImage({name,size,loaded,problem}:{name:string,size:number,loaded?:()=>void,problem?:()=>void}){
 const source=art[name]
 const [url]=useState(()=>Platform.OS==='web'?(stored.get(name)?.url??Asset.fromModule(source).uri):'')
 if(Platform.OS==='web')return <img draggable={false} alt="" src={url}
   onLoad={loaded} onError={()=>{forget(name,url);problem?.()}} style={{display:'block',objectFit:'contain',pointerEvents:'none',width:size,height:size}}/>
 return <Image source={source} accessible={false} resizeMode="contain" fadeDuration={0}
   onLoad={loaded} onError={problem} style={{width:size,height:size}}/>
}

const copy={
 en:['The objects couldn’t load','Try again to see both objects at the same size you left them.','Try again','Go back'],
 hr:['Slike se nisu učitale','Pokušaj ponovno. Veličine oba predmeta ostaju iste.','Pokušaj ponovno','Natrag'],
 bs:['Slike se nisu učitale','Pokušaj ponovo. Veličine oba predmeta ostaju iste.','Pokušaj ponovo','Nazad'],
 sr:['Слике се нису учитале','Покушај поново. Величине оба предмета остају исте.','Покушај поново','Назад']
}

// Only the two visible specimens open the lock. A warm-up request, outline or
// magnified copy must never count, even when it uses the same asset URL.
export function useScaleArt(){
 const [turn,change]=useState(0),[phase,show]=useState<'pending'|'ready'|'failed'>('pending')
 const state=useRef({turn:0,loaded:0,failed:false})
 function problem(){
   const current=state.current
   if(current.turn!==turn||current.loaded===3||current.failed)return
   current.failed=true
   show('failed')
 }
 function retry(){
   if(!state.current.failed||state.current.turn!==turn)return
   state.current={turn:turn+1,loaded:0,failed:false}
   change(turn+1)
   show('pending')
 }
 function subject(side:1|2,name:string,size:number){
   const loaded=()=>{
     const current=state.current
     if(current.turn!==turn||current.failed)return
     current.loaded|=side
     if(current.loaded===3)show('ready')
   }
   return <ScaleImage key={turn+'-'+name} name={'scale/'+name} size={size} loaded={loaded} problem={problem}/>
 }
 useEffect(()=>{
   if(phase==='pending'){
     const wait=setTimeout(problem,8000)
     return ()=>clearTimeout(wait)
   }
   if(phase==='failed'&&Platform.OS==='web'){
     window.addEventListener('online',retry)
     return ()=>window.removeEventListener('online',retry)
   }
 },[turn,phase])
 return {subject,retry,phase,failed:()=>state.current.failed,ready:()=>state.current.loaded===3&&!state.current.failed}
}

export function MissingScaleArt({world,retry,leave}:{world:number,retry:()=>void,leave:()=>void}){
 const {locale}=useScreen()
 const [title,note,again,back]=copy[locale??'en']
 return <View testID="scale-art-problem" style={{...center,flex:1,backgroundColor:navy,padding:18}}>
   <SkyWorld world={world} flight={false}/>
   <View style={{...fill,backgroundColor:'#07193282'}}/>
   <View style={{...center,maxWidth:410,width:'100%',gap:12,padding:18,borderRadius:22,
      backgroundColor:navy,borderColor:'#4A90AC',borderWidth:2}}>
     <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{gap:9}}>
       <T title verbatim color={white} size={24}>{title}</T>
       <T verbatim color="#DAF1FF" size={17}>{note}</T>
     </View>
     <CTA testID="scale-art-retry" label={again} size={19} style={{width:'100%',minHeight:54}} onPress={retry}/>
     <Tap testID="scale-art-leave" verbatim label={back} face="slate" style={{width:'100%',minHeight:48}} onPress={leave}>
       <T verbatim title color={white}>{back}</T>
     </Tap>
   </View>
 </View>
}
