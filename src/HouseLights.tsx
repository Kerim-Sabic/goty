import React,{memo} from 'react'
import {View} from 'react-native'
import {fill} from './ui'

// A web opening state drawn in the same coordinates as the arena, so the
// question and seated audience keep their places through a cold transfer.
// No letters or estimates in this layer. They stay interactive above it.
let theatre:string|undefined
function house(){
 if(theatre)return theatre
 const seats:number[][]=require('../assets/grandstand/seats.json')
 const palette=['#1c6084','#126e80','#ad4940','#92354e','#665997','#996533']
 const rows=seats.slice().sort((a,b)=>a[1]-b[1]).map(([x,y,u],i)=>{
   const at=Math.round(1000*x-390*u),top=Math.round(1500*y-215*u)
   const size=(u*11.7).toFixed(3)
   return '<use href="#seat" xlink:href="#seat" fill="'+palette[(i*13+Math.floor(x*43))%palette.length]+'" transform="translate('+at+' '+top+') scale('+size+')"/>'
 }).join('')
 const rails=Array.from({length:8},(_,i)=>{
   const y=Math.round(462+64*i+6.2*i*i)
   return '<path d="M-80 '+(y+84)+'Q500 '+(y-80)+' 1080 '+(y+84)+'" fill="none" stroke="#081734" stroke-width="'+(36+4*i)+'"/><path d="M-80 '+(y+71)+'Q500 '+(y-93)+' 1080 '+(y+71)+'" fill="none" stroke="#ec9452" stroke-width="4"/>'
 }).join('')
 const lamps=Array.from({length:20},(_,i)=>'<circle r="5.5" cx="'+(186+i*33)+'" cy="127"/>').join('')
 const side='<path fill="#102946" d="M0 174h140v270H0z"/><path d="M73 219L520 1010H328L-49 258Z" fill="#c3f5ff" opacity=".08"/>'+
   Array.from({length:12},(_,i)=>'<circle fill="#ffefbd" cx="'+(11+i%3*45)+'" cy="'+(211+Math.floor(i/3)*47)+'" r="17"/>').join('')+
   '<path d="M80 463V389" stroke="#f0bb6e" stroke-width="6"/><path d="M80 389l-68 22 68 22" fill="#fa6750"/>'
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1000 1500">
 <defs>
  <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#091a34"/><stop offset=".24" stop-color="#99604b"/><stop offset=".34" stop-color="#5b213b"/><stop offset=".9" stop-color="#071830"/></linearGradient>
  <linearGradient id="sign" x2=".2" y2="1"><stop stop-color="#265884"/><stop offset="1" stop-color="#081a35"/></linearGradient>
  <radialGradient id="felt"><stop stop-color="#139387"/><stop offset="1" stop-color="#08364c"/></radialGradient>
  <g id="seat" stroke="#091b35" stroke-width="6">
    <rect x="-43" y="35" width="86" height="49" rx="21"/>
    <path d="M-42 41Q-48 3 -29 1L-25 -12 -10 -3Q0 -6 10 -3L26 -12 30 1Q47 7 41 42Q34 64 0 64T-42 41Z"/>
    <path d="M-33 15Q-25 3 20 6" stroke="#ffffff" fill="none" opacity=".22"/>
    <ellipse cy="34" rx="32" ry="21" fill="#f5b978" stroke-width="2"/>
    <path d="M-13 28v7M13 28v7" stroke-linecap="round"/>
    <path d="M-7 40Q0 47 7 40" stroke-width="3" fill="none"/>
  </g>
 </defs>
 <rect width="1000" height="1500" fill="url(#sky)"/>
 <g>${side}</g><g transform="translate(1000) scale(-1 1)">${side}</g>
 <rect x="135" y="94" width="730" height="281" rx="23" fill="#802d22" stroke="#081527" stroke-width="16"/>
 <rect x="145" y="103" width="710" height="260" rx="17" fill="none" stroke="#ffc66b" stroke-width="6"/>
 <rect x="165" y="143" width="670" height="201" rx="12" fill="url(#sign)" stroke="#f8af59" stroke-width="5"/>
 <g fill="#fff4ce">${lamps}</g>
 ${rails}${rows}
 <path d="M-100 1460Q500 1150 1100 1460" fill="url(#felt)" stroke="#ed8465" stroke-width="14"/>
 </svg>`
 theatre='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
 return theatre
}

export const HouseLights=memo(function HouseLights(){
 return <View pointerEvents="none" testID="arena-house" style={fill}>
  <img alt="" draggable={false} src={house()} style={{width:'100%',height:'100%',display:'block'}}/>
 </View>
})
