import React from 'react'
import {Image,Platform,View} from 'react-native'
import {Skia} from '@shopify/react-native-skia'
import type {Resource} from '../packages/game-core/resourceGuide'
import {Mark} from './Mark'
import {Pic} from './ui'

// The pennant and coin share the same cut diamond. Keep the lens readable at 20px.
type IslandAction='scores'|'share'|'war'
const shapes:Record<Resource|IslandAction,string>={
 scores:`<path fill="#537998" d="M4 29h28v4H4z"/>
 <rect x="2" y="27" width="32" height="4" rx="2" fill="url(#rim)"/>
 <rect x="5" y="15" width="7" height="10" rx="2" fill="url(#rim)"/>
 <rect x="14.5" y="4" width="7" height="21" rx="2" fill="url(#brass)"/>
 <rect x="24" y="10" width="7" height="15" rx="2" fill="url(#sea)"/>
 <path d="M7 17h3m6.5-11h3M26 12h3" stroke="#fff8d8" stroke-width="1.7" stroke-linecap="round"/>`,
 share:`<path d="M5 18v9q0 4 4 4h18q4 0 4-4v-9" fill="none" stroke="#286590" stroke-width="5" stroke-linecap="round"/>
 <path d="M5 16v9q0 4 4 4h18q4 0 4-4v-9" fill="none" stroke="url(#sea)" stroke-width="5" stroke-linecap="round"/>
 <path fill="#537998" d="M15 23V13H9q-1 0-1-1L17 3q1-1 2 0l9 9q0 1-1 1h-6v10z"/>
 <path fill="url(#rim)" d="M15 22V12H9q-1 0-1-1L17 2q1-1 2 0l9 9q0 1-1 1h-6v10z"/>`,
 war:`<path d="M2 7L18 2L34 7V16Q34 28 18 35Q2 28 2 16Z" fill="url(#brass)"/>
 <path d="M5 10L18 6L31 10V17Q31 26 18 32Q5 26 5 17Z" fill="#62402e"/>
 <path d="M5 9L18 5L31 9V16Q31 25 18 31Q5 25 5 16Z" fill="url(#sea)"/>
 <path d="M18 5L31 9V16Q31 25 18 31Z" fill="#247097"/>
 <path d="M18 10L25 17L18 25L11 17Z" fill="#145070"/>
 <path d="M18 9L24 16L18 23L12 16Z" fill="url(#brass)"/>
 <path d="M18 9V23L12 16Z" fill="#fffad9"/>`,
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
const paint=ramp('rim','ffffff','e0f2ff','84a8ce')+ramp('silk','ffac83','ff6254','d53b4a')+ramp('brass','fff1b1','ffb33b','c8731b')+
 ramp('sea','cbfff4','51dcc6','218894')+ramp('coin','ffefa7','ffd150','f59a17')+ramp('coin2','f69d19','ffd458')

// Five unlettered drums keep the miniature independent of the current puzzle.
const cabinet=`<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 48 48">
<defs>
<linearGradient id="brass" x2=".38" y2="1"><stop stop-color="#fff7b9"/><stop offset=".46" stop-color="#ffc260"/><stop offset="1" stop-color="#ba551d"/></linearGradient>
<linearGradient id="iris" x2=".25" y2="1"><stop stop-color="#cb74ed"/><stop offset=".4" stop-color="#8b34c0"/><stop offset="1" stop-color="#3a115f"/></linearGradient>
</defs>
<rect x="3" y="6" width="42" height="39" rx="7" fill="#6c3217"/>
<rect x="3" y="4" width="42" height="38" rx="6" fill="url(#brass)"/>
<rect x="6" y="7" width="36" height="32" rx="4" fill="url(#iris)"/>
<path d="M8 18L20 7M40 18L28 7M8 11L17 20M40 11L31 20" stroke="#371558" stroke-opacity=".58" stroke-width="2"/>
<circle cx="24" cy="17" r="9" fill="#35164d"/>
<circle cx="24" cy="16" r="8" fill="url(#brass)"/>
<path d="M22 16a3.3 3.3 0 1 1 4 0l1 5h-6Z" fill="#291530"/>
<rect x="1" y="23" width="46" height="14" rx="3" fill="url(#brass)"/>
<rect x="3" y="25" width="42" height="10" rx="2" fill="#462134"/>
${[5,13,21,29,37].map(x=>'<rect x="'+x+'" y="26" width="6" height="8" rx="1" fill="#fff5d8"/><path d="M'+x+' 33h6" stroke="#cf9460" stroke-width="2"/>').join('')}
</svg>`

type Illustration=Resource|IslandAction|'vault'
const sources=new Map<Illustration,string|null>()
function source(name:Illustration){
 if(sources.has(name))return sources.get(name)
 const svg=name==='vault'?cabinet:'<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 36 36"><defs>'+
  paint+'</defs>'+shapes[name]+'</svg>'
 if(Platform.OS==='web'){
  const uri='data:image/svg+xml,'+encodeURIComponent(svg)
  sources.set(name,uri)
  return uri
 }
 // Encode only on first use and release temporary CPU surfaces.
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

export function raster(svg:string,side=180){
 const drawing=Skia.SVG.MakeFromString(svg)
 if(!drawing)return
 try{
  const surface=Skia.Surface.Make(side,side)
  if(!surface)return
  try{
   const canvas=surface.getCanvas()
   canvas.clear(Skia.Color('transparent'))
   canvas.drawSvg(drawing,side,side)
   const snapshot=surface.makeImageSnapshot()
   try{return snapshot.encodeToBase64()}
   finally{snapshot.dispose()}
  }finally{surface.dispose()}
 }finally{drawing.dispose()}
}

export function ResourceMark({name,size}:{name:Resource,size:number}){
 return <IllustrationImage name={name} size={size}/>
}

export function IslandMark({name,size=26}:{name:IslandAction,size?:number}){
 return <IllustrationImage name={name} size={size}/>
}

export function VaultMark({size}:{size:number}){
 return <IllustrationImage name="vault" size={size}/>
}

function IllustrationImage({name,size}:{name:Illustration,size:number}){
 const uri=source(name)
 if(!uri){
  if(name==='share'||name==='war')return <Pic name={name==='war'?'ui/war':'ui/share'} size={size}/>
  return name==='vault'?<Pic name="games/locked" size={size}/>:<Mark name={name} size={size}/>
 }
 return <View pointerEvents="none" style={{width:size,height:size}}>
  {Platform.OS==='web'?<img alt="" draggable={false} src={uri} style={{width:'100%',height:'100%'}}/>:
   <Image accessible={false} source={{uri}} fadeDuration={0} style={{width:size,height:size}}/>}
 </View>
}
