import cookware from '../../content/nobody/discovery/cookware.json' with {type:'json'}
import instruments from '../../content/nobody/discovery/instrumentarium.json' with {type:'json'}
import phrases from '../../content/nobody/discovery/phrases.json' with {type:'json'}
import trades from '../../content/nobody/discovery/trades.json' with {type:'json'}
import basins from '../../content/nobody/discovery/basins.json' with {type:'json'}
import {answerKey,type Category,type Entity} from './answerKnowledge.ts'

import herbarium from '../../content/nobody/discovery/herbarium.json' with {type:'json'}
import gardenTerms from '../../content/nobody/discovery/herbarium-terms.json' with {type:'json'}
import waters from '../../content/nobody/discovery/waters.json' with {type:'json'}
import waterTerms from '../../content/nobody/discovery/waters-terms.json' with {type:'json'}
import streets from '../../content/nobody/discovery/streets.json' with {type:'json'}
import streetTerms from '../../content/nobody/discovery/streets-terms.json' with {type:'json'}
import {FIELD,FIELD_LOCAL,type FieldVariant} from './fieldVariant.ts'
export {FIELD,FIELD_MUSIC,FIELD_LOCAL,isField,type FieldVariant} from './fieldVariant.ts'

// A narrower concept can be scored under a reviewed parent after consent.
// A parent is never inferred from spelling or from another prompt's roster.
type Relation={prompts:string[],parent:string,source:string,terms:string[]}
export const narrower:readonly Relation[]=[
 {prompts:['instruments','strings','balkan_music'],parent:'Q1423158',
  source:'https://www.usbm.hr/index.php/programi/glazbeno-obrazovanje/tambure',
  terms:['bisernica','bisernicu','bisernice','brač','brača','basprim','bugarija','bugariju','berde','tamburaški bas','tamburaško čelo']},
 {prompts:['instruments','strings'],parent:'Q1423158',source:'https://www.enciklopedija.hr/clanak/tambura',
  terms:['dangubica','samica','tambura samica']},
 {prompts:['instruments'],parent:'Q9798',
  source:'https://www.yamaha.com/en/musical_instrument_guide/saxophone/structure/structure002.html',
  terms:['sopranino','soprano','alto','tenor','baritone','bass'].flatMap(m=>[m+' sax',m+' saxophone'])
   .concat(['sopranino','sopran','alt','tenor','bariton','bas'].flatMap(m=>[m+' saksofon']))},
 {prompts:['instruments'],parent:'Q8343',
  source:'https://www.yamaha.com/en/musical_instrument_guide/clarinet/structure/structure002.html',
  terms:['bass clarinet','alto clarinet','bas klarinet','alt klarinet']},
 {prompts:['instruments','strings'],parent:'Q5994',
  source:'https://www.yamaha.com/en/musical_instrument_guide/piano/selection/',
  terms:['upright piano','concert grand piano','koncertni klavir','uspravni klavir']},
 {prompts:['instruments'],parent:'Q11404',
  source:'https://www.yamaha.com/en/musical_instrument_guide/drums/mechanism/',
  terms:['snare drum','bass drum','tom tom drum','mali bubanj','bas bubanj']},
 {prompts:['kitchen'],parent:'Q32489',
  source:'https://www.webstaurantstore.com/guide/538/types-of-knives.html',
  terms:['chefs knife','chef knife','paring knife','meat cleaver','cleaver','butcher knife','butchers knife',
   'utility knife','kuharski nož','kuvarski nož','mesarski nož','sjekira za meso','sjekirica za meso','satara']},
 {prompts:['kitchen'],parent:'Q2366864',
  source:'https://learn.surlatable.com/chefs-oven-vs-dutch-oven-whats-the-difference/',
  terms:['Dutch oven','cast iron pot','gusani lonac','lonac od lijevanog željeza','lonac od livenog gvožđa']},
 {prompts:['kitchen'],parent:'Q263057',
  source:'https://catalog.webstaurantstore.com/blog/2498/types-of-whisks.html',
  terms:['balloon whisk','French whisk','flat whisk','piano whisk','balon žica za mućenje']}
]
const term=(v:string)=>answerKey(v).replace(/^(?:the|an?) /,'').replace(/[ '\-]/g,'')
const parents=new Map<string,string>()
for(const {prompts,parent,terms} of narrower)for(const id of prompts)for(const t of terms){
 const k=id+'/'+term(t)
 if(parents.has(k)&&parents.get(k)!==parent)throw Error('Ambiguous parent '+k)
 parents.set(k,parent)
}
export function parentOf(id:string,text:string){
 if(typeof text!=='string'||text.length>64||!/^([\p{L}\p{M}\p{Zs}'’\-])+$/u.test(text))return
 return parents.get(id+'/'+term(text))
}

// Common words that used to elicit a misleading nudge. Verified entries take
// precedence. The exclusion affects only proposals, never a prior verdict.
const noHint=new Set(['dalje','nešto','sreća','jučer','juče','muško','banker'].map(term))
export const avoidOffer=(word:string)=>noHint.has(term(word))

const regional:{id:string,qid:string,aliases:string[],forms?:string[]}[]=[
 {id:'freshwater_fish',qid:'wl:zander',aliases:['smud','smuda','smudu','smudom']},
 {id:'flowers',qid:'wl:lily_of_the_valley',aliases:['durdevak','durdica','djurdica','djurdjevak','djurdevak']},
 {id:'traffic_signs',qid:'wl:stop',aliases:['stop znak']},
 {id:'traffic_signs',qid:'wl:pedestrian_crossing',aliases:['crosswalk']},
 {id:'traffic_signs',qid:'wl:children',aliases:['škola','school crossing sign','znak škole']},
 {id:'stadium',qid:'wl:bench',aliases:['dugout','team dugout','klupa za rezervne igrače']},
 {id:'european_trees',qid:'wl:sycamore_maple',aliases:['sycamore']},
 {id:'european_trees',qid:'wl:linden',aliases:['lime']},
 {id:'european_trees',qid:'wl:hazel',aliases:['lješnjak','lešnik']}
]

// Alias and inflection supplements are prompt-scoped. New memberships
// cannot mutate the old edition, the Daily calendar or any other theme.
export function fieldCatalog(base:ReadonlyMap<string,Category>,version:FieldVariant=FIELD){
 const next=new Map(base)
 const additions=version===FIELD_LOCAL?[...streets,...waters,...herbarium,{id:'kitchen',answers:cookware}]:[]
 for(const {id,answers} of [...basins,...trades,...(version!==FIELD?instruments:[]),...additions]){
   const c=next.get(id)!
   // A non-avian dinosaur once laid eggs. The live question asks what can do so now.
   const added=(answers as Entity[]).filter(a=>id!=='egg_layers'||a.qid!=='wl:dinosaur')
   next.set(id,{...c,answers:[...c.answers,...added],source:[...new Set([...c.source,...added.flatMap(a=>a.source??[])])]})
 }
 for(const row of [...phrases,...regional,...(version===FIELD_LOCAL?[...streetTerms,...waterTerms,...gardenTerms]:[])]){
   const c=next.get(row.id)!
   const found=c.answers.find(a=>a.qid===row.qid)
   if(!found)throw new RangeError('Missing term '+row.qid)
   const forms=row.forms??[]
   const changed={...found,aliases:[...new Set([...found.aliases??[],...row.aliases])],
    forms:[...new Set([...found.forms??[],...forms])]}
   next.set(c.id,{...c,answers:c.answers.map(a=>a===found?changed:a)})
 }
 // The kit is an ensemble. Its generic alias is too broad for the folk
 // category. Keep the instrument and the legitimate plural of drum.
 const folk=next.get('balkan_music')!
 next.set(folk.id,{...folk,exclude:[...folk.exclude??[],'drum kit','drum set'],
   answers:folk.answers.map(a=>a.qid==='Q11404'?{...a,aliases:a.aliases?.filter(v=>!/^drum (kit|set)$/i.test(v))}:a)})
 return next
}
