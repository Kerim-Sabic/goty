import React from 'react'
import {Image,Platform,View} from 'react-native'
import {Skia} from '@shopify/react-native-skia'
import type {Resource} from '../packages/game-core/resourceGuide'
import {Mark} from './Mark'

// The pennant and coin share the same cut diamond. Keep the lens readable at 20px.
const shapes:Record<Resource,string>={
 banner:`<path d="M6 8Q12 3 21 7L32 6L28 14L31 20L20 21Q13 17 6 22Z" fill="#9d3441"/>
  <path d="M6 6Q14 1 21 6L32 5L27 12L30 18L20 19Q13 15 6 20Z" fill="url(#silk)"/>
  <path d="M21 6L32 5L27 12L30 18L20 19Z" fill="#e24841"/>
  <path d="M6 6Q14 1 21 6L21 8Q13 4 6 8Z" fill="#ffcec0"/>
  <path d="M14 7L18 11L14 15L10 11Z" fill="#fff4cd"/>
  <rect x="4" y="4" width="3.5" height="28" rx="1.7" fill="url(#brass)"/>
  <circle cx="5.7" cy="4.5" r="2.7" fill="#ffdc84"/>`,
 scout:`<g transform="rotate(-36 18 18)">
  <path d="M5 14H19V22H5Z" fill="url(#sea)"/>
  <path d="M13 12H30V24H13Z" fill="url(#sea)"/>
  <path d="M13 12V24M5 14V22" stroke="#dffbff" stroke-width="2.6" stroke-linecap="round"/>
  <rect x="23" y="10" width="7" height="16" rx="2" fill="url(#brass)"/>
  <ellipse cx="29" cy="18" rx="3.8" ry="8" fill="#ffe8aa"/>
  <ellipse cx="29" cy="18" rx="2.6" ry="6.7" fill="#104965"/>
  <path d="M28 18Q28 14 29 14" stroke="white" stroke-width="1.7" stroke-linecap="round"/>
  </g>`,
 gold:`<g transform="rotate(16 18 18)">
  <ellipse cx="20" cy="19" rx="13" ry="15" fill="#ac5922"/>
  <ellipse cx="19" cy="18" rx="13" ry="15" fill="url(#brass)"/>
  <ellipse cx="16.5" cy="17" rx="13" ry="15" fill="url(#coin)"/>
  <ellipse cx="16.5" cy="17" rx="10.5" ry="12" fill="#d57c14"/>
  <ellipse cx="16.5" cy="18" rx="10.25" ry="11.15" fill="url(#coin2)"/>
  <path d="M16 8L23 17L16 26L9 17Z" fill="#b96b16"/>
  <path d="M16 8L23 16L16 23L9 16Z" fill="#ffe480"/>
  <path d="M16 8L16 17L9 16Z" fill="#fff7c6"/>
  <path d="M9 16L16 17L16 23Z" fill="#f2ae26"/>
  <path d="M6 12Q9 4 16 4" stroke="#fff7ca" stroke-width="2" fill="none" stroke-linecap="round"/>
  </g>`
}

function ramp(id:string,...colors:string[]){
 return '<linearGradient id="'+id+'" x1="0%" y1="0%" x2="0%" y2="100%">'+
  colors.map((color,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="#'+color+'"/>').join('')+
  '</linearGradient>'
}
const paint=ramp('silk','ffac83','ff6254','d53b4a')+ramp('brass','fff1b1','ffb33b','c8731b')+
 ramp('sea','cbfff4','51dcc6','218894')+ramp('coin','ffefa7','ffd150','f59a17')+ramp('coin2','f69d19','ffd458')

const sources=new Map<Resource,string|null>()
function source(name:Resource){
 if(sources.has(name))return sources.get(name)
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 36 36"><defs>'+
  paint+'</defs>'+shapes[name]+'</svg>'
 if(Platform.OS==='web'){
  const uri='data:image/svg+xml,'+encodeURIComponent(svg)
  sources.set(name,uri)
  return uri
 }
 // Three fixed native images. Release the temporary CPU surfaces after encoding.
 let uri=null
 try{
  const data=raster(svg)
  if(data)uri='data:image/png;base64,'+data
 }catch{
  // Keep the bundled mark if this native build cannot encode an SVG.
 }
 sources.set(name,uri)
 return uri
}

function raster(svg:string){
 const drawing=Skia.SVG.MakeFromString(svg)
 if(!drawing)return
 try{
  const surface=Skia.Surface.Make(180,180)
  if(!surface)return
  try{
   const canvas=surface.getCanvas()
   canvas.clear(Skia.Color('transparent'))
   canvas.drawSvg(drawing,180,180)
   const snapshot=surface.makeImageSnapshot()
   try{return snapshot.encodeToBase64()}
   finally{snapshot.dispose()}
  }finally{surface.dispose()}
 }finally{drawing.dispose()}
}

export function ResourceMark({name,size}:{name:Resource,size:number}){
 const uri=source(name)
 if(!uri)return <Mark name={name} size={size}/>
 return <View pointerEvents="none" style={{width:size,height:size}}>
  {Platform.OS==='web'?<img alt="" draggable={false} src={uri} style={{width:'100%',height:'100%'}}/>:
   <Image accessible={false} source={{uri}} fadeDuration={0} style={{width:size,height:size}}/>}
 </View>
}
