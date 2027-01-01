import type {Locale} from './common.ts'
import type {TopKind,TopTurn} from './top.ts'

// Inputs are the two published values on a *revealed* turn. In particular
// a rounded mass stays rounded. Never infer an age from a birth year.
const phrases={
 en:{area:['larger','as large'],mass:['heavier','as heavy'],views:['more views','the views']},
 bs:{area:['veća','veća'],mass:['teži','teži'],views:['više pregleda','više pregleda']},
 hr:{area:['veća','veća'],mass:['teži','teži'],views:['više pregleda','više pregleda']},
 sr:{area:['већа','већа'],mass:['тежи','тежи'],views:['више прегледа','више прегледа']},
} as const

export function topInsight(kind:TopKind,{pair}:TopTurn,locale:Locale){
 const low=Math.min(pair[0].value,pair[1].value)
 const high=Math.max(pair[0].value,pair[1].value)
 const gap=high-low
 // A perceptual cue, not a measuring instrument. Preserve a legible
 // direction even for one unit, and the old maximum travel of 11 degrees.
 const tilt=4+7*Math.sqrt(Math.min(1,kind==='birth'?gap/80:gap/low))
 if(kind==='birth')return {tilt,text:low+' → '+high}
 const multiple=high>=2*low
 const [percent,times]=phrases[locale][kind]
 if(!multiple&&100*gap<low)return {tilt,text:'<1% '+percent}
 const n=multiple?high:gap*100
 const places=multiple?100:10
 const scaled=Math.round(n*places/low)
 const approx=kind==='mass'||scaled*low!==n*places
 const digits=String(scaled/places).replace('.',locale==='en'?'.':',')
 return {tilt,text:(approx?'≈':'')+digits+(multiple?'× '+times:'% '+percent)}
}
