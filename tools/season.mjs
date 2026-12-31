// Run with Node 24: node tools/season.mjs [firstSeed=0] [numberOfSeeds=8] [generalist|specialist].
// For the wider check use seeds 0..63. Keep every majority visible, even
// when another crew ends the run before the next midnight count.
// This is a reproducible model of player activity, not observed analytics.
// All action schedules and scores are generated before any turns are taken.
// There is no check of standings in any player policy or game rule.
import {ids,rng,seedFor,shuffle} from '../packages/game-core/common.ts'
import {
 DAY,SEASON,BANNERS,createWorld,joinCrew,finishRound,advance,scout,raid,targets,canContinueAttack,inspectHex,
 attackTicket,settleAttack,build,buildings,costs,siegePairs,recordSiege,
} from '../packages/game-core/world.ts'

const firstMonday=Date.UTC(2026,0,5)
const pick=(a,r)=>a[Math.floor(r()*a.length)]
const roster=w=>w.crews.flatMap(c=>c.members)

function schedule(w,model){
 const sessions=[]
 for(const p of roster(w)){
   const r=rng(seedFor('profile',w.seed,p))
   const skill=58+16*r()
   // 80% daily participation, 2–5 attempts. Skill persists for the season.
   // Compare shared skill across all games with independent skill per game.
   // Same schedule, base distributions and attempt noise (SD 16 pre-clamp).
   const skills=ids.map(game=>model==='generalist'?skill:58+16*rng(seedFor('profile',w.seed,p,game))())
   function roll(){
     const noise=32*(r()+r()+r()-1.5)
     return skills.map(level=>Math.max(0,Math.min(100,Math.round(level+noise))))
   }
   for(let d=0;d<28;d++){
     if(r()>=.8)continue
     const count=2+Math.floor(r()*(BANNERS-1))
     for(let j=0;j<count;j++){
       // Distinct personal sessions, concurrent across players. Each War
       // takes 45–105s. A solo game before the first session earns a scout.
       const duration=45000+Math.floor(60000*r()),window=DAY/count
       const ms=Math.floor(j*window+r()*(window-duration-1))
       const round={p,first:j===0,score:roll(),boss:roll(),choice:seedFor(w.seed,p,d,j)}
       const at=w.start+d*DAY+ms
       sessions.push({at,round,finish:false},{at:at+duration,round,finish:true})
     }
   }
 }
 return sessions.sort((a,b)=>a.at-b.at)
}

function explore(w,p,boss,random){
 const c=w.crews[w.players[p].crew]
 if(!w.players[p].scouts||c.visible.length===w.tiles.length)return w
 const seen=new Set(c.visible)
 const cloud=w.tiles.filter(t=>!seen.has(t.id))
 const edge=cloud.filter(t=>w.adj[t.id].some(i=>w.tiles[i].owner===c.id))
 const t=pick(edge.length?edge:cloud,random)
 w=scout(w,p,t.id,w.now)
 if(t.feature==='ruins')w=finishRound(raid(w,p,t.id,boss[ids.indexOf(t.game)],w.now),p,w.now)
 return w
}

function choose(w,p,random){
 const available=targets(w,p)
 if(available.length===0)return null
 if(available.includes(w.golden)&&random()<.65)return w.golden
 // Some chase easy scores. Others explore the whole frontier.
 if(random()<.6)return pick(available,random)
 const crew=w.players[p].crew
 const strength=id=>inspectHex(w,crew,id).score??60
 return available.reduce((a,b)=>strength(a)<=strength(b)?a:b)
}

function meet(w,p,plan,random){
 const c=w.crews[w.players[p].crew],choice=plan[c.id][c.buildings.length]
 return choice&&c.gold>=costs[choice]?build(w,c.id,choice,pick(ids,random),w.now):w
}

export function simulate(seed,small,model='generalist'){
 if(!['generalist','specialist'].includes(model))throw Error('Unknown player model')
 // Cover every rule twist while keeping weekdays identical.
 const start=firstMonday+((seed%3+3)%3)*SEASON
 let w=createWorld(seed,small,start)
 for(const c of w.crews)for(let j=0;j<w.limit;j++)w=joinCrew(w,'c'+c.id+'p'+j,c.id,start)
 const sessions=schedule(w,model)
 const plan=w.crews.map(c=>shuffle(buildings,seedFor('building',seed,c.id)).slice(0,3))
 const held=w.crews.map(c=>w.tiles.filter(t=>t.owner===c.id).length)
 const land=w.tiles.filter(t=>!t.water).length
 let cursor=0,peak=Math.max(...held),peakDay=1
 const days=[],majorities=[]
 let majority
 // Capture times are the only moments when the land share changes.
 // Store elapsed milliseconds so a day boundary cannot hide a short lead.
 function noteLead(at,acting){
   if(majority&&held[majority.crew]*2<=land){
     majority.until=at-start
     majority=undefined
   }
   if(held[acting]*2<=land)return
   if(!majority){
     majority={crew:acting,from:at-start,until:SEASON,peak:held[acting]}
     majorities.push(majority)
   }
   if(majority.crew!==acting)throw Error('Overlapping majorities')
   majority.peak=Math.max(majority.peak,held[acting])
 }
 for(let d=1;d<=28;d++){
   const midnight=start+d*DAY
   let attempts=0,expansions=0,flips=0,ordinary=0,stale=0
   const sites=new Set()
   while(cursor<sessions.length&&sessions[cursor].at<midnight){
     const {round,at,finish}=sessions[cursor++]
     const {p,score,boss,choice}=round
     if(!finish){
       const random=rng(choice)
       w=advance(w,at)
       if(round.first)w=finishRound(w,p,at)
       w=meet(w,p,plan,random)
       w=explore(w,p,boss,random)
       const id=choose(w,p,random)
       if(id!==null)round.ticket=attackTicket(w,p,id,at)
       continue
     }
     if(!round.ticket)continue
     const {id}=round.ticket
     // A pre-drawn model score stands in for a verified War result.
     // A rival may have captured the target during play. No lost banner.
     w=finishRound(w,p,at)
     if(!canContinueAttack(w,p,id)){stale++;continue}
     const before=w.tiles[id].owner,acting=w.players[p].crew
     w=settleAttack(w,round.ticket,score[ids.indexOf(round.ticket.game)],at)
     attempts++
     if(before!==w.tiles[id].owner){
       if(before===null)expansions++
       else {
         flips++;held[before]--
         if(w.golden!==id){ordinary++;sites.add(id)}
       }
       held[acting]++
       noteLead(at,acting)
       if(held[acting]>peak){peak=held[acting];peakDay=d}
     }
   }
   w=advance(w,midnight-1)
   for(const [a,b] of siegePairs(w)){
     // Model one Saturday 5v5 outcome. A flag cannot affect map ownership.
     const first=rng(seedFor('siege',seed,d,a,b))()<.5
     w=recordSiege(w,first?a:b,first?b:a,w.now)
   }
   w=advance(w,midnight)
   const observed=w.crews.map(c=>w.tiles.filter(t=>t.owner===c.id).length)
   if(observed.some((v,i)=>v!==held[i]))throw Error('Ownership accounting mismatch')
   days.push({day:d,attempts,expansions,flips,ordinary,sites:sites.size,stale,held:observed})
 }
 const weeks=[0,7,14,21].map(i=>days.slice(i,i+7).reduce((n,d)=>n+d.flips,0))
 const active=days.slice(-7).filter(d=>d.ordinary>0).length
 const regular=days.slice(-7).reduce((n,d)=>n+d.ordinary,0)
 const stale=days.reduce((n,d)=>n+d.stale,0)
 return {seed,model,cells:w.tiles.length,land,players:roster(w).length,scheduled:sessions.length/2,regular,stale,twist:w.twist,
   attempts:days.reduce((n,d)=>n+d.attempts,0),weeks,active,peak,peakDay,majorities,
   flags:w.flags.length,awards:w.awards.length,days}
}

if(import.meta.main){
 const first=Number(process.argv[2]??0),count=Number(process.argv[3]??8),model=process.argv[4]??'generalist'
 if(!Number.isSafeInteger(first)||!Number.isInteger(count)||count<1)throw Error('Expected integer seed and positive count')
 console.log('Modeled 28 UTC days ('+model+'). W1-W4 count rival captures. Peak is checked after each capture.')
 console.log('Regular = W4 rival captures excluding the Golden Hex. Active = days with at least one such capture.')
 console.log(['seed','cells','players','attacks','stale','W1','W2','W3','W4','regular','active','peak','day','flags','awards'].join('\t'))
 let failures=0
 for(const small of [true,false]){
   for(let i=0;i<count;i++){
     const s=simulate(first+i,small,model)
     const success=s.active===7&&s.peak*2<=s.land
     if(!success)failures++
     console.log([s.seed,s.cells,s.players,s.attempts,s.stale,...s.weeks,s.regular,s.active+'/7',s.peak+'/'+s.land,s.peakDay,s.flags,s.awards,success?'PASS':'FAIL'].join('\t'))
     for(const {crew,from,until,peak} of s.majorities){
       console.log('  Crew '+crew+' majority from '+from+' to '+until+' ms, peak '+peak+'/'+s.land+', final '+s.days.at(-1).held[crew]+'/'+s.land)
     }
     if(i===0)console.log('  daily rival captures:',s.days.map(d=>d.flips).join(' '))
   }
 }
 console.log(2*count+' seasons, '+failures+' failed (7 active final days, peak share <= 50% of land).')
 if(failures)process.exitCode=1
}
