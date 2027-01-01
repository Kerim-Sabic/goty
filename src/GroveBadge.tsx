import React from 'react'
import {Image,Platform,View} from 'react-native'
import {Pic} from './ui'
import {raster} from './ResourceMark'

// One plate per petal count. Keep the small map and the full-size keepsake
// in the same orientation. A gold diamond also changes the silhouette inside
// each earned petal so that colour is not the only signal.
const plates=new Map<number,string|null>()
function blossom(earned:number){
 const petal='M0 -16C-15 -27 -35 -44 -35 -64C-35 -81 -22 -92 -10 -88L0 -77L10 -88C22 -92 35 -81 35 -64C35 -44 15 -27 0 -16Z'
 return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420" viewBox="0 0 220 220">
 <defs>
  <linearGradient id="gold" x1="0" y1="0" x2=".25" y2="1">
   <stop stop-color="#fffee0"/><stop offset=".24" stop-color="#ffea75"/><stop offset=".64" stop-color="#ffb12e"/><stop offset="1" stop-color="#d9530e"/>
  </linearGradient>
  <linearGradient id="rose" x1="0" y1="0" x2=".28" y2="1">
   <stop stop-color="#fff8df"/><stop offset=".29" stop-color="#ffbfd0"/><stop offset=".68" stop-color="#f55a88"/><stop offset="1" stop-color="#9d2258"/>
  </linearGradient>
  <linearGradient id="rim" x1="0" x2=".22" y1="0" y2="1">
   <stop stop-color="#fffbc7"/><stop offset=".34" stop-color="#ffc64c"/><stop offset=".57" stop-color="#f29037"/><stop offset=".8" stop-color="#ffe584"/><stop offset="1" stop-color="#bb5534"/>
  </linearGradient>
  <linearGradient id="jade" x1="0" x2=".32" y1="0" y2="1">
   <stop stop-color="#95fff1"/><stop offset=".25" stop-color="#24e6cf"/><stop offset=".62" stop-color="#009e9b"/><stop offset="1" stop-color="#084b67"/>
  </linearGradient>
 </defs>
 <g transform="translate(110 111)" stroke-linejoin="round">
 ${[0,1,2,3,4].map(i=>`<g transform="rotate(${i*72+36})">
   <path d="M0 -23 Q-38 -58 0 -94 Q38 -58 0 -23Z" fill="url(#jade)" stroke="#0d3a47" stroke-width="6"/>
   <path d="M-1 -88L-5 -49L0 -41L9 -67L2 -60Z" fill="#baffe9" opacity=".8"/>
   <circle cx="0" cy="-71" r="4" fill="#edffcf"/>
 </g>`).join('')}
 ${[0,1,2,3,4].map(i=>`<g transform="rotate(${i*72})">
   <path d="${petal}" fill="#7b2140" stroke="#541f43" stroke-width="12"/>
   <path d="${petal}" fill="url(#${i<earned?'gold':'rose'})" stroke="${i<earned?'#fff5b0':'#ffdbe0'}" stroke-width="3.5"/>
   <path d="M-29 -58Q-32 -81 -13 -82Q-23 -74 -29 -58" fill="#ffffff" opacity=".88"/>
   <path d="M1 -24 Q18 -51 25 -52 Q23 -45 1 -24" opacity=".35" fill="#8b2141"/>
   ${i<earned?`<path d="M0 -70L13 -54L0 -37L-13 -54Z" fill="#9f4820" stroke="#fff6b8" stroke-width="3"/>
     <path d="M0 -65L9 -54L0 -42L-9 -54Z" fill="url(#jade)"/>
     <path d="M-8 -54L0 -64L1 -55Z" fill="#ffffff"/>`:
     `<path d="M-4 -41Q-13 -65 0 -68Q13 -65 4 -41L0 -32Z" fill="#de4678" opacity=".48"/>`}
 </g>`).join('')}
 <circle r="31" fill="#79223b"/><circle cy="-2" r="28" fill="url(#rim)"/>
 <circle cy="-2" r="21" fill="#663342"/><circle cy="-2" r="17" fill="url(#jade)"/>
 <path d="M0 -16L4 -6L14 -2L4 2L0 12L-4 2L-14 -2L-4 -6Z" fill="#fff5b6"/>
 <circle cx="-8" cy="-11" r="3" fill="#f4ffff"/>
 </g></svg>`
}
function plate(n:number){
 if(plates.has(n))return plates.get(n)
 const svg=blossom(n)
 let uri=null
 try{
   if(Platform.OS==='web')uri='data:image/svg+xml,'+encodeURIComponent(svg)
   else{
     const png=raster(svg,420)
     if(png)uri='data:image/png;base64,'+png
   }
 }catch{ /* Keep the local lotus and visible count if SVG is unavailable. */ }
 plates.set(n,uri)
 return uri
}
export function GroveBadge({petals,size}:{petals:number,size:number}){
 const uri=plate(petals)
 return <View pointerEvents="none" aria-hidden style={{width:size,height:size}}>
   {!uri?<Pic name="crossing/market-lotus" size={size}/>:Platform.OS==='web'?
    <img alt="" draggable={false} src={uri} style={{width:'100%',height:'100%'}}/>:
    <Image accessible={false} source={{uri}} fadeDuration={0} style={{width:size,height:size}}/>}
 </View>
}
