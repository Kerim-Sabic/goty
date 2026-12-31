import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {init,reward,consumeDaily} from '../packages/game-core/progress.ts'
import {ids} from '../packages/game-core/common.ts'
import {seasonDates,seasonSku} from '../packages/game-core/seasons.ts'
import {
 SEASON_CAP_XP,
 activeEventDistinction,
 canClaimDistinction,
 claimEventDistinction,
 defaultSchedule,
 equipEventDistinction,
 evaluateEventsCalendar,
 mayWearDistinction,
 readEventRecord,
 validateEventSchedule
} from '../packages/game-core/events.ts'
import {auditEventSchedule,readArtKeys,renderEventsAuditHtml} from '../tools/events.mjs'

const execFileAsync=promisify(execFile)
const NOW_DEC31=Date.parse('2026-12-31T12:00:00Z')
const SCRATCH=path.resolve('.cache/gemini-commerce')

test('live schedule passes full validator, disk asset audit, and seasonSku alignment',async()=>{
 const audit=await auditEventSchedule({now:NOW_DEC31,minRunwayDays:14})
 assert.equal(audit.valid,true,audit.errors.join('\n'))
 assert.deepEqual(audit.errors,[])
 assert.deepEqual(audit.warnings,[])
 assert.deepEqual(audit.missingAssets,[])
 assert.equal(audit.summary.seasons,4)
 assert.equal(audit.summary.campaigns,8)
 assert.equal(audit.summary.weeks,17)
 assert.equal(audit.summary.distinctions,12)
 assert.equal(audit.summary.gamesCovered.length,ids.length)
 assert.ok(audit.assetsChecked>=14)
 for(const s of defaultSchedule.seasons){
  const ms=Date.parse(s.startDay+'T00:00:00Z')
  assert.equal(s.sku,seasonSku(ms))
  assert.equal(new Date(seasonDates(ms).end).toISOString().slice(0,10),s.endDay)
 }
})

test('validateEventSchedule catches invalid seasons, gaps, non-Monday weeks, unforgiving pacing, undeliverable spotlights, missing Cyrillic, and bad art keys',async()=>{
 const artKeys=await readArtKeys()
 const clone=()=>structuredClone(defaultSchedule)

 // 1. Bad season SKU
 {
  const s=clone()
  s.seasons[0].sku='season-legacy'
  const r=validateEventSchedule(s,{artKeys,now:NOW_DEC31})
  assert.equal(r.valid,false)
  assert.ok(r.errors.some(e=>e.includes('seasonSku')))
 }
 // 2. Campaign overlap / gap
 {
  const s=clone()
  s.campaigns[1].startDay='2026-12-30'
  const r=validateEventSchedule(s,{artKeys,now:NOW_DEC31})
  assert.equal(r.valid,false)
  assert.ok(r.errors.some(e=>e.includes('campaign length')||e.includes('gap or overlap')))
 }
 // 3. Non-Monday week start
 {
  const s=clone()
  s.weeks[0].startDay='2026-12-15'
  const r=validateEventSchedule(s,{artKeys,now:NOW_DEC31})
  assert.equal(r.valid,false)
  assert.ok(r.errors.some(e=>e.includes('UTC Monday')))
 }
 // 4. Unforgiving active_days goal (>40% of window)
 {
  const s=clone()
  s.weeks[2].objectives[2].target=6
  const r=validateEventSchedule(s,{artKeys,now:NOW_DEC31})
  assert.equal(r.valid,false)
  assert.ok(r.errors.some(e=>e.includes('missed-day-friendly')))
 }
 // 5. Undeliverable spotlight product (monument / deluxe)
 {
  const s=clone()
  s.seasons[0].spotlights[0].productId='monument'
  const r=validateEventSchedule(s,{artKeys,now:NOW_DEC31})
  assert.equal(r.valid,false)
  assert.ok(r.errors.some(e=>e.includes('not a deliverable')))
 }
 // 6. Non-Cyrillic Serbian text
 {
  const s=clone()
  s.weeks[2].title.sr='Novogodisnji trezori'
  const r=validateEventSchedule(s,{artKeys,now:NOW_DEC31})
  assert.equal(r.valid,false)
  assert.ok(r.errors.some(e=>e.includes('Cyrillic')))
 }
 // 7. Missing art key
 {
  const s=clone()
  s.distinctions[0].art='realm/flight/missing-dragon'
  const r=validateEventSchedule(s,{artKeys,now:NOW_DEC31})
  assert.equal(r.valid,false)
  assert.ok(r.errors.some(e=>e.includes('unknown art key')))
 }
 // 8. Short runway warning
 {
  const r=validateEventSchedule(clone(),{artKeys,now:Date.parse('2027-04-01T00:00:00Z'),minRunwayDays:14})
  assert.equal(r.valid,true)
  assert.ok(r.warnings.some(w=>w.includes('runway')))
 }
})

test('earned-history evaluation ignores out-of-window, future, corrupt entries, and paid ownership',()=>{
 const fresh=init('en')
 const snapFresh=evaluateEventsCalendar(fresh,NOW_DEC31)
 assert.equal(snapFresh.activeSeason?.def.sku,'season-2026-12-17')
 assert.equal(snapFresh.activeCampaign?.def.id,'camp-dragonfall-2026-12-31')
 assert.equal(snapFresh.activeWeek?.def.id,'week-2026-12-28')
 assert.equal(snapFresh.activeWeek?.completedObjectives,0)
 assert.equal(snapFresh.activeCampaign?.completedObjectives,0)
 assert.equal(snapFresh.claimableCount,0)

 // Paid entitlements must NEVER grant progress, XP, or distinctions.
 const paidFresh={...fresh,owned:['starter','season-2026-12-17','plus-month','divine-knight','capital-sun']}
 const snapPaid=evaluateEventsCalendar(paidFresh,NOW_DEC31)
 assert.equal(snapPaid.activeSeason?.seasonXp,0)
 assert.equal(snapPaid.activeWeek?.completedObjectives,0)
 assert.equal(snapPaid.activeCampaign?.completedObjectives,0)
 assert.equal(canClaimDistinction(paidFresh,'dist-dragonfall-2026-12-31',NOW_DEC31),false)

 // Out-of-window, future, and corrupt entries are strictly ignored.
 const noisy={
  ...fresh,
  history:[
   {game:'scale',mode:'endless',score:90,day:'2026-12-20',seed:1,ms:2000}, // before active campaign & week
   {game:'scale',mode:'endless',score:95,day:'2027-01-02',seed:2,ms:2000}, // future relative to Dec 31
   {game:'scale',mode:'endless',score:150,day:'2026-12-31',seed:3,ms:2000}, // invalid score
   {game:'unknown',mode:'endless',score:90,day:'2026-12-31',seed:4,ms:2000}, // invalid game
   {game:'scale',mode:'endless',score:80,day:'2026-12-31',seed:5,ms:-10}, // invalid ms
  ]
 }
 const snapNoisy=evaluateEventsCalendar(noisy,NOW_DEC31)
 assert.equal(snapNoisy.activeWeek?.completedObjectives,0)
 assert.equal(snapNoisy.activeCampaign?.completedObjectives,0)

 // Missed-day-friendly weekly completion works on two non-consecutive days (e.g. Mon + Sun).
 let friendly=init('en')
 friendly=reward(friendly,{game:'scale',mode:'endless',score:70,day:'2026-12-28',seed:1,ms:2500})
 friendly=reward(friendly,{game:'scale',mode:'endless',score:65,day:'2026-12-28',seed:2,ms:2500})
 friendly=consumeDaily(friendly,'lockpick','2027-01-03')
 friendly=reward(friendly,{game:'lockpick',mode:'daily',score:55,day:'2027-01-03',seed:3,ms:4000})
 const snapFriendly=evaluateEventsCalendar(friendly,Date.parse('2027-01-03T18:00:00Z'))
 assert.equal(snapFriendly.activeWeek?.stampEarned,true)
 assert.equal(snapFriendly.activeWeek?.allComplete,true)
})

test('campaign claim, equip, permanent rollover retention, and tamper rejection',()=>{
 let s=init('en')
 // Complete Dragonfall campaign (2026-12-31..2027-01-14): 2x scale 60+, 220 pts in lockpick/top, 3 UTC days.
 s=reward(s,{game:'scale',mode:'endless',score:70,day:'2026-12-31',seed:1,ms:2000})
 s=reward(s,{game:'scale',mode:'endless',score:80,day:'2027-01-01',seed:2,ms:2000})
 s=reward(s,{game:'lockpick',mode:'endless',score:100,day:'2027-01-01',seed:3,ms:2500})
 s=reward(s,{game:'top',mode:'endless',score:75,day:'2027-01-02',seed:4,ms:2500})
 s=reward(s,{game:'lockpick',mode:'endless',score:60,day:'2027-01-02',seed:5,ms:2500})

 const evalNow=Date.parse('2027-01-03T10:00:00Z')
 assert.equal(canClaimDistinction(s,'dist-dragonfall-2026-12-31',evalNow),true)
 assert.equal(mayWearDistinction(s,'dist-dragonfall-2026-12-31',evalNow),true)
 assert.equal(claimEventDistinction(s,'dist-frost-2027-01-14',evalNow),null)
 assert.equal(equipEventDistinction(s,'dist-dragonfall-2026-12-31'),null)

 const claimed=claimEventDistinction(s,'dist-dragonfall-2026-12-31',evalNow,{equip:true})
 assert.ok(claimed)
 s={...s,...claimed}
 assert.equal(activeEventDistinction(s)?.id,'dist-dragonfall-2026-12-31')

 // Simulate 512 newer rounds pushing original campaign history completely off save.history.
 for(let i=0;i<512;i++){
  s=reward(s,{game:'line',mode:'endless',score:50,day:'2027-03-20',seed:i,ms:1500})
 }
 assert.equal(activeEventDistinction(s)?.id,'dist-dragonfall-2026-12-31')
 assert.equal(mayWearDistinction(s,'dist-dragonfall-2026-12-31',Date.parse('2027-03-21T00:00:00Z')),true)

 // Remove and re-equip works cleanly; unknown tampered IDs are stripped.
 const removed=equipEventDistinction(s,undefined)
 s={...s,...removed}
 assert.equal(activeEventDistinction(s),null)
 const reequipped=equipEventDistinction(s,'dist-dragonfall-2026-12-31')
 s={...s,...reequipped}
 assert.equal(activeEventDistinction(s)?.id,'dist-dragonfall-2026-12-31')

 const tampered={...s,events:{unlocked:['fake-seal','dist-dragonfall-2026-12-31'],equipped:'fake-seal'}}
 const clean=readEventRecord(tampered)
 assert.deepEqual(clean.unlocked,['dist-dragonfall-2026-12-31'])
 assert.equal(clean.equipped,undefined)
})

test('post-cap mastery awards Season Sovereign Crest beyond 2,400 XP across all 8 games',()=>{
 let s=init('en')
 // 48 rounds * 70 XP (10 + ceil(0.6*100) = 70) = 3,360 XP across all 8 games.
 for(let i=0;i<48;i++){
  const game=ids[i%ids.length]
  const day=i<16?'2026-12-29':i<32?'2026-12-30':'2026-12-31'
  s=reward(s,{game,mode:'endless',score:100,day,seed:i,ms:1800})
 }
 const snap=evaluateEventsCalendar(s,NOW_DEC31)
 assert.ok(snap.activeSeason)
 assert.equal(snap.activeSeason.seasonXp,3360)
 assert.equal(snap.activeSeason.postCapReached,true)
 assert.equal(snap.activeSeason.postCapXp,3360-SEASON_CAP_XP)
 assert.equal(snap.activeSeason.distinctGames,8)
 assert.equal(snap.activeSeason.allPostCapComplete,true)
 assert.equal(snap.activeSeason.distinctionState,'claimable')

 const patch=claimEventDistinction(s,'dist-sovereign-2026-12-17',NOW_DEC31,{equip:true})
 assert.ok(patch)
 const equipped={...s,...patch}
 assert.equal(activeEventDistinction(equipped)?.kind,'season_sovereign')
})

test('UTC boundary rollover and beyond-horizon empty state are honest',()=>{
 const fresh=init('en')
 const justBefore=evaluateEventsCalendar(fresh,Date.parse('2027-01-13T23:59:59Z'))
 const exactRoll=evaluateEventsCalendar(fresh,Date.parse('2027-01-14T00:00:00Z'))
 assert.equal(justBefore.activeSeason?.def.sku,'season-2026-12-17')
 assert.equal(justBefore.activeCampaign?.def.id,'camp-dragonfall-2026-12-31')
 assert.equal(exactRoll.activeSeason?.def.sku,'season-2027-01-14')
 assert.equal(exactRoll.activeCampaign?.def.id,'camp-frost-2027-01-14')

 const beyond=evaluateEventsCalendar(fresh,Date.parse('2027-05-01T00:00:00Z'))
 assert.equal(beyond.beyondSchedule,true)
 assert.equal(beyond.activeSeason,null)
 assert.equal(beyond.activeCampaign,null)
 assert.equal(beyond.activeWeek,null)
 assert.equal(beyond.upcomingSeasons.length,0)
 assert.equal(beyond.upcomingCampaigns.length,0)
 assert.equal(beyond.upcomingWeeks.length,0)
})

test('operator CLI validates schedule, emits strict CSP offline HTML, and rejects invalid fixtures',async()=>{
 await mkdir(SCRATCH,{recursive:true})
 const htmlOut=path.join(SCRATCH,'events-report.html')
 const {stdout}=await execFileAsync(process.execPath,['tools/events.mjs','--now','2026-12-31','--strict','--json','--html',htmlOut])
 const parsed=JSON.parse(stdout)
 assert.equal(parsed.ok,true)
 assert.equal(parsed.valid,true)
 assert.equal(parsed.summary.seasons,4)

 const html=await readFile(htmlOut,'utf8')
 assert.ok(html.includes("default-src 'none'"))
 assert.equal(/https?:\/\//i.test(html),false,'offline report must contain zero external URLs')

 // Confirm module helper matches CLI output.
 const audit=await auditEventSchedule({now:NOW_DEC31})
 assert.ok(renderEventsAuditHtml(audit).includes('Witlands Events Schedule Audit'))

 // Invalid fixture must exit non-zero.
 const badPath=path.join(SCRATCH,'bad-events-schedule.json')
 const bad=structuredClone(defaultSchedule)
 bad.weeks[0].startDay='2026-12-16'
 await writeFile(badPath,JSON.stringify(bad),'utf8')
 let failedCode=0
 try{
  await execFileAsync(process.execPath,['tools/events.mjs','--file',badPath,'--now','2026-12-31'])
 }catch(err){
  failedCode=err.code??1
 }
 assert.equal(failedCode,1)
})
