// Original interface drawings. 48-unit grid, front light from the upper left.
// The three resources keep their own colours. The tabs share one ink.
const sea='#78E9DA',ice='#EDF7FF',sun='#FFE592'
const stroke=(d:string,c=ice,width=3.6)=>'<path fill="none" stroke="'+c+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round" d="'+d+'"/>'
const path=(d:string,c:string)=>'<path fill="'+c+'" fill-rule="evenodd" d="'+d+'"/>'
const circle=(x:number,y:number,r:number,c:string)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const diamond='M24 12Q26 21 35 24Q26 26 24 36Q22 27 13 24Q22 21 24 12Z'
// Three broad silhouettes at 20px.
const bars=path('M14 21L18 10Q18 8 21 8H28Q30 8 31 10L35 21Z','#FFE1A1')+
 path('M25 21L28 8Q30 8 31 10L35 21Z','#EAAF63')+
 path('M3 39L7 26Q7 24 10 24H17Q19 24 20 26L23 39ZM25 39L28 26Q29 24 31 24H38Q41 24 41 26L45 39Z','#FFCD75')+
 path('M15 39L17 24Q19 24 20 26L23 39ZM37 39L38 24Q41 24 41 26L45 39Z','#DB9353')
const banner=stroke('M8 6V42','#FFE0BA',4.4)+
 path('M10 9Q19 3 28 8T45 7L39 18L44 27Q36 31 27 27T10 28Z','#FF8B80')+
 path('M27 8Q35 13 45 7L39 18L44 27Q36 31 27 27Z','#ED665F')
const scout='<g transform="rotate(-32 24 24)">'+
 stroke('M6 20V28','#9AEADA',5)+path('M10 19L18 17V31L10 29ZM21 16L36 12V36L21 32Z','#82E0D4')+
 path('M10 26L18 27V31L10 29ZM21 27L36 28V36L21 32Z','#44ACAC')+
 stroke('M39 12V36','#C0F7E9',5.4)+'</g>'
const gear=path('M20 3H28L29 8L32 9L36.5 6L42 11.5L39 16L40 19L45 20V28L40 29L39 32L42 36.5L36.5 42L32 39L29 40L28 45H20L19 40L16 39L11.5 42L6 36.5L9 32L8 29L3 28V20L8 19L9 16L6 11.5L11.5 6L16 9L19 8ZM24 15A9 9 0 1 0 24 33A9 9 0 1 0 24 15Z',ice)
const nav=(color:string)=>({
 Map:stroke('M5 12L17 7L31 12L43 7V36L31 41L17 36L5 41ZM17 7V36M31 12V41',color,3.5),
 Play:path('M12 9Q12 4 17 7L41 21Q45 24 41 27L17 41Q12 44 12 39ZM16 12V36L36.5 24Z',color),
 Crew:stroke('M24 5Q34 10 41 10V20Q41 34 24 43Q7 34 7 20V10Q14 10 24 5Z',color,3.5)+path('M24 13L27 20L34 21L29 26L30 33L24 29L18 33L19 26L14 21L21 20Z',color),
 Hero:stroke('M8 21C8 0 40 0 40 21V34L30 41V28L40 23H8L18 28V41L8 34ZM24 6V15',color),
})
const normal=nav('#C1D2EA'),hot=nav('#FFD263')
export const marks={
 banner,scout,gold:bars,gear,
 ...normal,
 MapOn:hot.Map+circle(24,22,3,sun),
 PlayOn:path('M12 9Q12 4 17 7L41 21Q45 24 41 27L17 41Q12 44 12 39Z','#FFD263'),
 CrewOn:hot.Crew,HeroOn:hot.Hero,
 scores:stroke('M6 40H42M10 32V20M24 32V8M38 32V15',ice,4.4),
 vault:stroke('M14 19V15A10 10 0 0 1 34 15V19M11 19H37Q40 19 40 22V38Q40 42 36 42H12Q8 42 8 38V22Q8 19 11 19Z',ice,3.7)+circle(24,28,4,sun)+stroke('M24 28V34',sun,4),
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
