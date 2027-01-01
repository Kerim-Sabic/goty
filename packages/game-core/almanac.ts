import prompts from '../../content/nobody/prompts.json' with {type:'json'}
import {rng,seedFor,utcDate,type Difficulty} from './common.ts'

export type AlmanacCard=Readonly<{
  id:string
  tier:Difficulty
  topic:string
  family:string
  answers:readonly {readonly qid:string}[]
}>

// Explicit allowlist. Appending a prompt to the bank does not activate it.
const roster:readonly [Difficulty,string,string,string][]=[
  ['easy','geography','countries','countries eu africa'],
  ['easy','geography','capitals','capitals'],
  ['easy','geography','subdivisions','states'],
  ['easy','nature','birds','flightless'],
  ['easy','culture','music','instruments'],
  ['easy','culture','zodiac','zodiac_animals'],
  ['easy','everyday','kitchen','kitchen'],
  ['easy','everyday','calendar','months'],
  ['easy','science','elements','elements'],
  ['easy','history','presidents','presidents'],
  ['medium','geography','countries','south_america'],
  ['medium','geography','capitals','eu_capitals state_capitals'],
  ['medium','geography','subdivisions','croatia germany italy spain'],
  ['medium','science','astronomy','constellations'],
  ['medium','awards','oscars','actor actress direction'],
  ['medium','awards','nobels','literature peace'],
  ['hard','geography','subdivisions','switzerland japan brazil netherlands poland turkey'],
  ['hard','awards','oscars','support_actor support_actress'],
  ['hard','awards','nobels','physics chemistry medicine economics']
]

export const almanacCards:readonly AlmanacCard[]=Object.freeze(roster.flatMap(([tier,topic,family,ids])=>
  ids.split(' ').map(id=>{
    const prompt=prompts.find(p=>p.id===id)
    if(!prompt)throw Error('Missing almanac prompt '+id)
    const answers=Object.freeze(prompt.answers.map(({qid})=>Object.freeze({qid})))
    return Object.freeze({id,tier,topic,family,answers})
  })
))

const start=Date.UTC(2027,0,1),end=Date.UTC(2032,0,1),dayMs=86400000
const block=48,guard=3
const tiers=['easy','medium','hard'] as const
// Try different drafting priorities. The display order is shuffled separately.
const orders=[[2,0,1,0,1],[2,1,0,1,0],[0,1,2,1,0],[1,0,2,0,1],[0,0,1,1,2],[1,1,0,0,2]]
const region=new Map([['states','us'],['state_capitals','us'],['eu','eu'],['eu_capitals','eu']])

function dayIndex(day:string){
  if(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day))throw RangeError('Invalid almanac day')
  const ms=Date.parse(day+'T00:00:00Z')
  if(!(ms>=start&&ms<end)||utcDate(ms)!==day)throw RangeError('Invalid almanac day')
  return (ms-start)/dayMs
}

/** Compile one edition. Use a new version for any change in its content or rules. */
export function createAlmanac(input:readonly AlmanacCard[]){
  const cards=input.map(({id,tier,topic,family,answers})=>{
    const qids=new Set(answers.map(a=>a.qid))
    if(!id?.trim()||!tiers.includes(tier)||!topic?.trim()||!family?.trim()||!qids.size||
       qids.size!==answers.length||[...qids].some(q=>!q?.trim()))throw RangeError('Invalid almanac card')
    return {id,tier,topic,family,qids}
  }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  const n=cards.length
  if(new Set(cards.map(c=>c.id)).size!==n)throw RangeError('Duplicate almanac id')
  const pools=tiers.map(t=>cards.flatMap((c,i)=>c.tier===t?[i]:[]))
  if(pools[0].length<4||pools[1].length<4||pools[2].length<2)throw RangeError('Insufficient almanac tiers')
  // No two cards sharing a family, a scoped region or even one answer.
  const related=cards.map((a,i)=>cards.map((b,j)=>{
    if(i===j)return 0
    let shared=0
    for(const q of a.qids)if(b.qids.has(q))shared++
    const sibling=a.family===b.family||region.has(a.id)&&region.get(a.id)===region.get(b.id)
    return shared||sibling?1+Math.round(4*shared/Math.min(a.qids.size,b.qids.size)):0
  }))

  // The two easy, two medium and one hard slots are drafted in six orders.
  // Greedy selection is deliberately bounded. Audit every date before
  // approving any new catalog. Incompatible catalogs fail closed.
  // Each block looks ahead only to the independent first three days of the next.
  // Recreate that prefix locally so a cold lookup never needs earlier blocks.
  function draft(first:number,length:number,future:number[][]=[]){
    const days:number[][]=[]
    const streak=new Map<string,number>()
    const last=cards.map(()=>-1),count=cards.map(()=>0)
    const together=cards.map(()=>cards.map(()=>-100))
    for(let d=0;d<length;d++){
      const random=rng(seedFor('almanac-1',first+d))
      const value=cards.map((card,i)=>{
        const age=last[i]<0?10:d-last[i]
        // A two-day return is a last resort. Prefer a mix of shorter gaps
        // and full weeks over a synchronized eight-day rotation. Reward
        // overdue cards and give every unplayed card increasing priority.
        let v=Math.floor(random()*55)-count[i]*20
        if(age===1)return -Infinity
        if(age===2)v-=5000
        if(age===8)v-=35
        if(age<8)v-=(age-3)*15
        if(age>=8)v+=125+Math.min(age-8,8)*8
        if(last[i]<0)v+=d*12
        else if(age>12)v+=(age-12)*14
        // After three days, discourage a long run of
        // subdivisions, even when every day's individual question is new.
        v-=120*Math.max(0,(streak.get(card.family)??0)-2)
        for(let j=0;j<n;j++){
          if(last[j]>=0&&d-last[j]<=7&&related[i][j]>1)v-=4*(related[i][j]-1)
        }
        return v
      })
      function nearby(row:number[],distance:number){
        for(const j of row)for(let i=0;i<n;i++){
          if(i===j){
            if(distance===1)value[i]=-Infinity
            else value[i]-=distance===2?5000:0
          }else value[i]-=related[i][j]*(4-distance)*12
        }
      }
      for(let k=1;k<=guard;k++){
        if(d>=k)nearby(days[d-k],k)
        if(d+k>=length&&future[d+k-length])nearby(future[d+k-length],k)
      }
      let best:number[]=[],quality=-Infinity
      for(const order of orders){
        const row:number[]=[]
        let score=0
        for(const tier of order){
          let pick=-1,high=-Infinity
          for(const i of pools[tier]){
            let v=value[i],same=0
            for(const j of row){
              if(i===j||related[i][j]){v=-Infinity;break}
              if(cards[i].topic===cards[j].topic)same++
              if(d-together[i][j]<=14)v-=24
            }
            if(same>=2)continue
            v-=same*9
            if(v>high){high=v;pick=i}
          }
          if(pick<0)break
          row.push(pick);score+=high
        }
        if(row.length===5&&score>quality){quality=score;best=row}
      }
      if(!best.length)throw RangeError('No compatible almanac deal')
      for(const i of best){
        last[i]=d;count[i]++
        for(const j of best)together[i][j]=d
      }
      for(let i=4;i>0;i--){
        const j=Math.floor(random()*(i+1))
        ;[best[i],best[j]]=[best[j],best[i]]
      }
      if(cards[best[0]].tier==='hard'){
        const j=1+Math.floor(random()*4)
        ;[best[0],best[j]]=[best[j],best[0]]
      }
      const families=best.map(i=>cards[i].family)
      for(const family of streak.keys())if(!families.includes(family))streak.delete(family)
      for(const family of families)streak.set(family,(streak.get(family)??0)+1)
      days.push(best)
    }
    return days
  }

  let cached=-1,rows:(readonly string[])[]=[]
  return (day:string):readonly string[]=>{
    const index=dayIndex(day),first=index-index%block
    if(first!==cached){
      const days=draft(first,block,draft(first+block,guard))
      rows=days.map(row=>Object.freeze(row.map(i=>cards[i].id)))
      cached=first
    }
    return rows[index-first]
  }
}

export const almanac=createAlmanac(almanacCards)
