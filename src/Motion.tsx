import React,{useEffect,useState} from 'react'
import {View,type ViewStyle} from 'react-native'
import {Pic,T,useScreen,white,gold} from './ui'
import {fx} from './sound'
export function Frame({name,size,index,columns=4,rows=3,ratio=1,style,onLoad}:{onLoad?:()=>void,name:string,size:number,index:number,columns?:number,rows?:number,ratio?:number,style?:ViewStyle}){
 const x=index%columns,y=Math.floor(index/columns)
 return <View pointerEvents="none" style={{width:size,height:size*ratio,overflow:'hidden',...style}}>
  <Pic name={name} onLoad={onLoad} size={columns*size} style={{height:rows*size*ratio,position:'absolute',top:-y*ratio*size,left:-x*size}} fit="stretch"/>
 </View>
}
export function useTimeline(length:number,active=true,loop=false,fps=60){
 const {reduced}=useScreen(),[value,set]=useState(0)
 useEffect(()=>{
    if(!active||reduced)return
    let id=0,last=-1,base=performance.now()
    function frame(t:number){
       const elapsed=Math.max(0,t-base)
       if(!loop&&elapsed>=length){set(1);return}
       const slot=Math.floor(elapsed*fps/1000)
       if(fps>=60||slot!==last){set(elapsed%length/length);last=slot}
       id=requestAnimationFrame(frame)
    }
    id=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(id)
 },[active,length,loop,reduced,fps])
 return !active?0:reduced?1:value
}
export function Tally({end,size=37,quiet=false}:{end:number,size?:number,quiet?:boolean}){
 const t=useTimeline(600,end>0&&!quiet,false,30),step=quiet?end:Math.round((1-(1-t)**3)*end)
 useEffect(()=>{
  if(quiet||end===0)return
  if(t>=1)fx('score-lands')
  else if(t>0)fx('score-tick',.8+t*.67)
 },[Math.floor(t*7)])
 return <T title size={size} color={gold} testID="result-score">{step}</T>
}
