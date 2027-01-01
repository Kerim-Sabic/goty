// Original interface drawings. 48-unit grid, front light from the upper left.
// The three resources keep their own colours. The tabs share one ink.
const sea='#78E9DA',ice='#EDF7FF',sun='#FFE592'
const stroke=(d:string,c=ice,width=3.6)=>'<path fill="none" stroke="'+c+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round" d="'+d+'"/>'
const path=(d:string,c:string)=>'<path fill="'+c+'" fill-rule="evenodd" d="'+d+'"/>'
const circle=(x:number,y:number,r:number,c:string)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const diamond='M24 12Q26 21 35 24Q26 26 24 36Q22 27 13 24Q22 21 24 12Z'
const coins=circle(24,26,20,'#D77622')+circle(24,23,20,'#FFDB62')+
 path('M6 25A18 18 0 0 1 39 13Q19 5 6 25','#FFF6BC')+
 circle(24,23,15,'#E39120')+circle(24,24.5,14,'#FFBD34')+
 path(diamond,'#D97919')+path('M24 11Q26 20 35 22.5Q26 25 24 34Q22 25 13 22.5Q22 20 24 11','#FFF7C9')
const banner=path('M26 10Q34 15 45 10L40 20L45 28Q35 32 26 27Z','#E34950')+
 path('M25 24L33 22L26 28Z','#A5283C')+
 stroke('M8 8V42','#DE932B',5)+stroke('M7 7V41','#FFE68B',2.5)+
 path('M9 8Q19 1 33 6V24Q22 19 9 28Z','#FF6259')+
 path('M9 8Q19 1 33 6V9Q21 5 9 12Z','#FFAB7E')+
 path('M21 7L23 12L28 13L23 16L21 21L19 16L14 15L19 12Z','#FFF4CE')+circle(8,6,3.2,'#FFF1B8')
const scout='<g transform="rotate(-32 24 24)">'+
 path('M5 19L34 11V36L5 29Z','#FBA635')+
 path('M6 20L34 13V22H6Z','#FFE687')+path('M6 26L34 29V36L6 29Z','#C66A25')+
 stroke('M6 19V29','#FFDC79',5)+stroke('M16 17V31','#97532B',4)+stroke('M15 17V29','#FFE38E',3)+
 '<ellipse cx="34" cy="24" rx="10.3" ry="14.2" fill="#FFCE55"/><ellipse cx="35" cy="24" rx="8.2" ry="11.6" fill="#155771"/>'+
 '<ellipse cx="36" cy="24.5" rx="7" ry="10" fill="#41CBCD"/>'+path('M30 24Q32 13 39 17L31 30Z','#B8FFF6')+'</g>'
const gear=path('M20 3H28L29 8L32 9L36.5 6L42 11.5L39 16L40 19L45 20V28L40 29L39 32L42 36.5L36.5 42L32 39L29 40L28 45H20L19 40L16 39L11.5 42L6 36.5L9 32L8 29L3 28V20L8 19L9 16L6 11.5L11.5 6L16 9L19 8ZM24 15A9 9 0 1 0 24 33A9 9 0 1 0 24 15Z',ice)
const nav=(color:string)=>({
 Map:stroke('M5 12L17 7L31 12L43 7V36L31 41L17 36L5 41ZM17 7V36M31 12V41',color,3.5),
 Play:path('M12 9Q12 4 17 7L41 21Q45 24 41 27L17 41Q12 44 12 39ZM16 12V36L36.5 24Z',color),
 Crew:stroke('M24 5Q34 10 41 10V20Q41 34 24 43Q7 34 7 20V10Q14 10 24 5Z',color,3.5)+path('M24 13L27 20L34 21L29 26L30 33L24 29L18 33L19 26L14 21L21 20Z',color),
 Hero:stroke('M8 21C8 0 40 0 40 21V34L30 41V28L40 23H8L18 28V41L8 34ZM24 6V15',color),
})
const normal=nav('#C1D2EA'),hot=nav('#FFD263')
export const marks={
 banner,scout,gold:coins,gear,
 ...normal,
 MapOn:hot.Map+circle(24,22,3,sun),
 PlayOn:path('M12 9Q12 4 17 7L41 21Q45 24 41 27L17 41Q12 44 12 39Z','#FFD263'),
 CrewOn:hot.Crew,HeroOn:hot.Hero,
 share:stroke('M24 29V5M14 15L24 5L34 15M12 21H7V41H41V21H36',ice,4),
 playInk:path('M12 9Q12 4 17 7L41 21Q45 24 41 27L17 41Q12 44 12 39Z','#16213B'),
 war:stroke('M24 5Q34 10 41 10V20Q41 34 24 43Q7 34 7 20V10Q14 10 24 5Z',sea)+path(diamond,ice),
 erase:stroke('M4 24L16 10H43V38H16ZM22 18L34 30M34 18L22 30',ice,3.5),
 close:stroke('M12 12L36 36M36 12L12 36',ice,4)
}
export type MarkName=keyof typeof marks
export const markKeys=Object.keys(marks) as MarkName[]
export const columns=4
export const markURI=(key:MarkName)=>'data:image/svg+xml,'+encodeURIComponent(
 '<svg width="144" height="144" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'+marks[key]+'</svg>')
