// Run each race through the same handlers against both stores. The first commits
// reach the database together, after every caller has already read an empty queue.
import test from 'node:test'
import assert from 'node:assert/strict'
import {onEachStore, u} from '../server/testkit.mjs'
import {createEngine, LOBBY_SEAT_MS, LOBBY_CREW_MS} from '../server/engine.ts'
import {init} from '../packages/game-core/progress.ts'
import {seasonDates, seasonSku} from '../packages/game-core/seasons.ts'
import {challenges, MASTERY_XP} from '../packages/game-core/mastery.ts'
import {sharedBoard, creditSharedHonors} from '../src/sharedHonors.ts'
import {SIEGE_MS} from '../packages/game-core/siege.ts'
import {siegePairs} from '../packages/game-core/world.ts'

const people = Object.values(u)
const saturday = Date.UTC(2027, 0, 2, 15)
const join = opponent => ({op:'siege.join', size:5, crew:true, opponent})

async function neighbors(s, crews=3) {
  let realm
  for (let i=0;i<5*crews;i++){
    const crew=Math.floor(i/5)
    const r=await s.as(people[i])({op:'war.join',crew})
    realm ??= r.realm
    assert.equal(r.realm, realm)
    assert.equal(r.me.crew,crew)
  }
  // Two rival crews have a border with crew 0. All other land stays neutral.
  await s.edit('realm',realm,({world:w})=>{
    const center=w.tiles.find(t=>t.q===0&&t.r===0).id
    const ring=w.adj[center]
    for(const tile of w.tiles)if(!tile.protected)tile.owner=null
    w.tiles[center].owner=0
    w.tiles[ring[0]].owner=1
    if(crews>2)w.tiles[ring.find(i=>i!==ring[0]&&!w.adj[i].includes(ring[0]))].owner=2
    const borders=crews>2?[[0,1],[0,2]]:[[0,1]]
    assert.deepEqual(siegePairs(w),new Date(w.now).getUTCDay()===6?borders:[])
  })
  return realm
}

async function checkSeats(s, ids, requests) {
  s.race(ids.length)
  const replies=await Promise.all(ids.map((id,i)=>s.as(id)(requests[i])))
  assert.deepEqual(replies.filter(r=>!r.ok),[])
  const matches=new Set(replies.map(r=>r.match.id))
  assert.equal(matches.size,1,'simultaneous callers join the same match')
  assert.equal(new Set(replies.map(r=>r.match.seat)).size,ids.length)
  const [match]=matches
  const stored=(await s.store.doc('siege',match)).data
  assert.equal(stored.status,'live')
  assert.deepEqual(new Set(stored.seats),new Set(ids))
  assert.deepEqual(stored.bots,[])
  for(const id of ids)assert.equal((await s.as(id)({op:'hello'})).siege,match)
  return match
}

await onEachStore(test,it=>{
  for(const size of [1,5])it('one public lobby for '+2*size+' simultaneous seats',async s=>{
    const ids=people.slice(0,size*2)
    const ask={op:'siege.join',size}
    const mid=await checkSeats(s,ids,ids.map(()=>ask))
    const next=await s.as(u.uma)(ask)
    assert.equal(next.match.status,'lobby')
    assert.notEqual(next.match.id,mid)
  })

  it('a rival with another eligible opponent can select us and hold the same seats',async s=>{
    const realm=await neighbors(s)
    const left=s.as(people[0]), right=s.as(people[10])
    const b=await right(join(0)), a=await left(join(2))
    assert.deepEqual(b.match.crews,[0,2])
    assert.equal(a.match.id,b.match.id)
    assert.equal(a.match.seat,0)
    assert.equal(b.match.seat,5)
    assert.equal((await left(join(2))).match.id,a.match.id)
    assert.equal((await left({...join(2),bots:true})).match.status,'lobby')
    const go=(await right({...join(0),bots:true})).match
    assert.equal(go.status,'live')
    assert.equal(go.id,a.match.id)
    assert.equal(go.bots.length,8)
    assert.equal(go.flagWinner,undefined)
    const duplicate=await s.as(people[1])(join(2))
    assert.equal(duplicate.ok,false,'no second flag match while playing')
    const other=await s.as(people[2])(join(1))
    assert.deepEqual(other.match.crews,[0,1])
    assert.notEqual(other.match.id,go.id)
    // Keep the unrelated player waiting at their other border. A silent
    // player would correctly lose this seat after thirty seconds.
    while(s.clock.now()<go.startAt+SIEGE_MS) {
      s.clock.set(Math.min(go.startAt+SIEGE_MS,s.clock.now()+15000))
      assert.equal((await s.as(people[2])({op:'siege.state',match:other.match.id})).match.status,'lobby')
    }
    const state={op:'siege.state',match:go.id}
    const [one,two]=await Promise.all([left(state),right(state)])
    assert.equal(one.match.status,'done')
    assert.deepEqual(one.match.state.hp,two.match.state.hp)
    assert.notEqual(one.match.outcome,'draw','fixture must have a winner')
    await right(state)
    const w=(await s.store.doc('realm',realm)).data.world
    assert.equal(w.flags.length,1)
    assert.equal(one.match.flagWinner,w.flags[0].winner)
    assert.equal(two.match.flagWinner,w.flags[0].winner)
    assert.equal((await left(state)).match.flagWinner,w.flags[0].winner)
    assert.deepEqual(siegePairs(w),[[0,1]])
    assert.equal((await s.as(people[3])(join(2))).ok,false)
    assert.equal((await s.as(people[3])(join(1))).match.id,other.match.id)
  },{at:saturday})

  it('a fresh host returns the same flag to playing and absent teammates after settlement',async s=>{
    const realm=await neighbors(s)
    const left=s.as(people[0]), right=s.as(people[10])
    await right(join(0))
    await left(join(2))
    await left({...join(2),bots:true})
    const match=(await right({...join(0),bots:true})).match
    assert.equal(match.status,'live')
    const now=s.clock.set(match.startAt+SIEGE_MS)
    const result=await left({op:'siege.state',match:match.id})
    const winner=result.match.flagWinner
    assert.ok([0,2].includes(winner),'fixture must have one flag')
    const {start}=seasonDates(now), sku=seasonSku(now)
    const flag=challenges(start).find(c=>c.kind==='flags').id
    const fresh=createEngine({store:s.store,now:s.clock.now})
    const before=(await s.store.doc('realm',realm)).v
    for(const [index,user] of people.slice(0,15).entries()){
      const {body:hello}=await fresh.handle(user,{op:'hello'})
      const {body:board}=await fresh.handle(user,{op:'war.state',as:'traveller'})
      const world=sharedBoard(user,hello,board,'traveller')
      assert.equal(world.flags.length,1)
      assert.equal(world.flags[0].winner,winner)
      assert.equal(world.players.traveller.crew,Math.floor(index/5))
      const base={...init(),keepsakes:{xp:MASTERY_XP,start,goldDays:[],earned:[]}}
      const got=creditSharedHonors(base,world,'traveller')
      const count=got.keepsakes.marks?.[sku]?.filter(m=>m===flag).length??0
      assert.equal(count,Number(Math.floor(index/5)===winner))
      assert.equal(creditSharedHonors(got,world,'traveller'),got)
    }
    assert.equal((await s.store.doc('realm',realm)).v,before,'credit did not write the world')
  },{at:saturday})

  it('a stored flag survives one overlapping map reset for Mastery only',async s=>{
    const realm=await neighbors(s)
    const left=s.as(people[0]), right=s.as(people[10])
    const january=s.clock.set(Date.UTC(2027,0,23,10))
    assert.deepEqual(siegePairs((await left({op:'war.state'})).world),[[0,1],[0,2]])
    const {start,end}=seasonDates(january), sku=seasonSku(january)
    const key=challenges(start).find(c=>c.kind==='flags').id
    await left(join(2))
    await right(join(0))
    await right({...join(0),bots:true})
    const match=(await left({...join(2),bots:true})).match
    assert.equal(match.status,'live')
    s.clock.set(match.startAt+SIEGE_MS)
    const verdict=await left({op:'siege.state',match:match.id})
    const winner=verdict.match.flagWinner
    assert.ok(winner===0||winner===2,'one real flag')
    const stored=(await s.store.doc('realm',realm)).data.world
    assert.equal(stored.flags.length,1)
    assert.equal(stored.end,Date.UTC(2027,0,28))
    const member=people[5*winner+4], rival=people[5*(2-winner)+4]
    async function read(user){
      const fresh=createEngine({store:s.store,now:s.clock.now})
      const {body:hello}=await fresh.handle(user,{op:'hello'})
      const {body:r}=await fresh.handle(user,{op:'war.state',as:'traveller'})
      const world=sharedBoard(user,hello,r,'traveller')
      assert.deepEqual(world.flags,[])
      const current=seasonDates(s.clock.now()).start
      const save={...init(),keepsakes:{xp:MASTERY_XP,start:current,goldDays:[],earned:[]}}
      const got=creditSharedHonors(save,world,'traveller')
      return got.keepsakes.marks??{}
    }
    s.clock.set(stored.end)
    assert.deepEqual(await read(member),{[sku]:[key]},'before any new map write')
    assert.deepEqual(await read(rival),{})
    const updated=await left({op:'war.chat',code:'thanks'})
    assert.equal(updated.ok,true)
    const saved=(await s.store.doc('realm',realm)).data.world
    assert.deepEqual(saved.previousFlagWins,[{at:stored.flags[0].at,winner}])
    assert.deepEqual(saved.flags,[])
    s.clock.set(end-1)
    assert.deepEqual(await read(member),{[sku]:[key]},'restarted host one millisecond before the end')
    s.clock.set(end)
    assert.deepEqual(await read(member),{})
    assert.equal((await left({op:'war.chat',code:'thanks'})).ok,true)
    assert.equal((await s.store.doc('realm',realm)).data.world.previousFlagWins,undefined)
  },{at:Date.UTC(2026,11,31)})

  it('ten concurrent crew seats respect each side and start exactly once',async s=>{
    await neighbors(s,2)
    const ids=people.slice(0,10)
    const mid=await checkSeats(s,ids,ids.map((_,i)=>join(i<5?1:0)))
    const battle=(await s.store.doc('siege',mid)).data
    for(const side of [0,1])assert.deepEqual(new Set(battle.seats.slice(5*side,5*side+5)),new Set(ids.slice(5*side,5*side+5)))
    for(const id of ids){
      const items=(await s.as(id)({op:'sync',after:0})).items
      assert.equal(items.filter(m=>m.type==='siege'&&m.data.kind==='start').length,1)
    }
  },{at:saturday})

  it('unsupported rivals never silently start a different battle',async s=>{
    await neighbors(s)
    const send=s.as(u.ann)
    for(const opponent of [null,-1,0,3,6,'1',1.5,{},[]]){
      const r=await send(join(opponent))
      assert.equal(r.ok,false,'rejected '+JSON.stringify(opponent))
      assert.equal((await send({op:'hello'})).siege,null)
    }
    assert.equal((await send({op:'siege.join',size:5,opponent:1})).error,'bad_request')
    const normal=await send(join(undefined))
    assert.deepEqual(normal.match.crews,[0,1],'old clients keep their default')
    assert.equal((await send(join(2))).ok,false,'leave the first lobby before choosing another rival')
    assert.equal((await send({op:'hello'})).siege,normal.match.id)
    assert.equal((await send({op:'siege.leave',match:normal.match.id})).ok,true)
    assert.deepEqual((await send(join(2))).match.crews,[0,2])
  },{at:saturday})

  it('silent lobbies release the queue for fresh arrivals',async s=>{
    for(const size of [1,5]){
      const ask={op:'siege.join',size}
      const first=(await s.as(u.ann)(ask)).match
      s.clock.tick(LOBBY_SEAT_MS+1)
      const second=(await s.as(u.bob)(ask)).match
      assert.notEqual(first.id,second.id)
      assert.equal(second.humans,1)
      assert.equal((await s.as(u.ann)({op:'hello'})).siege,null)
      assert.equal((await s.as(u.cy)(ask)).match.id, second.id)
      s.clock.tick(LOBBY_SEAT_MS+SIEGE_MS+5000)
    }
  })

  it('one-sided Saturday lobby timeout does not block the next legitimate pairing',async s=>{
    await neighbors(s,2)
    const ann=s.as(u.ann)
    const first=(await ann(join(1))).match
    for(let n=0;n<LOBBY_CREW_MS;n+=20000){
      s.clock.tick(20000)
      await ann({op:'siege.state',match:first.id})
    }
    s.clock.tick(1)
    const fresh=(await s.as(u.fay)(join(0))).match
    assert.equal(fresh.humans,1)
    assert.notEqual(first.id,fresh.id)
    assert.equal((await ann(join(1))).match.id,fresh.id)
  },{at:saturday})

  it('an occupied side in a large realm cannot start a shadow contest',async s=>{
    const realm=await neighbors(s,2)
    const extra=s.as(people[11])
    assert.equal((await extra({op:'war.join',crew:0})).realm,realm)
    const match=(await s.as(people[0])(join(1))).match.id
    for(const id of people.slice(1,5))assert.equal((await s.as(id)(join(1))).match.id,match)
    const refused=await extra(join(1))
    assert.equal(refused.error,'busy')
    assert.equal((await extra({op:'hello'})).siege,null)
    assert.equal((await s.as(people[0])({op:'siege.leave',match})).ok,true)
    const replaced=await extra(join(1))
    assert.equal(replaced.match.id,match)
    assert.equal(replaced.match.seat,0)
  },{small:false,at:saturday})

  it('the next arrival settles an unattended contest before allocating another match',async s=>{
    const realm=await neighbors(s,2)
    const ann=s.as(u.ann),fay=s.as(u.fay)
    await ann({...join(1),bots:true})
    const live=(await fay({...join(0),bots:true})).match
    s.clock.set(live.startAt+SIEGE_MS)
    const late=await s.as(u.cy)(join(1))
    const prior=(await ann({op:'siege.state',match:live.id})).match
    assert.equal(prior.status,'done')
    assert.notEqual(prior.outcome,'draw','seed with winning crew')
    assert.equal(late.ok,false,'a decided contest cannot start again')
    assert.equal((await s.as(u.cy)({op:'hello'})).siege,null)
    const w=(await s.store.doc('realm',realm)).data.world
    assert.equal(w.flags.length,1)
    assert.equal(w.flags[0].winner,prior.flagWinner)
  },{at:saturday})

  it('a decided contest first collected on Sunday grants no Saturday flag',async s=>{
    const realm=await neighbors(s,2)
    const ann=s.as(u.ann),fay=s.as(u.fay)
    await ann({...join(1),bots:true})
    const live=(await fay({...join(0),bots:true})).match
    s.clock.set(Date.UTC(2027,0,3,0,0,1))
    const prior=(await ann({op:'siege.state',match:live.id})).match
    assert.equal(prior.status,'done')
    assert.notEqual(prior.outcome,'draw')
    assert.equal('flagWinner' in prior,false)
    assert.equal((await s.store.doc('realm',realm)).data.world.flags.length,0)
  },{at:saturday})

  it('a quiet realm refreshes at Saturday and Sunday UTC without a board write',async s=>{
    await neighbors(s,2)
    const send=s.as(people[0])
    const first=await send({op:'war.state'})
    const v=first.v
    const ask=day=>send({op:'war.state',v,day})
    assert.equal((await ask('2027-01-02')).same,true)
    s.clock.set(Date.UTC(2027,0,3))
    const sunday=await ask('2027-01-02')
    assert.equal(sunday.v,v)
    assert.deepEqual(siegePairs(sunday.world),[])
    assert.equal((await ask('2027-01-03')).same,true)
    s.clock.set(Date.UTC(2027,0,9))
    const saturdayAgain=await ask('2027-01-03')
    assert.equal(saturdayAgain.v,v)
    assert.deepEqual(siegePairs(saturdayAgain.world),[[0,1]])
    assert.equal((await ask('2027-01-09')).same,true)
    assert.equal((await ask(undefined)).same,true,'legacy polls keep their contract')
  },{at:saturday})

  it('midnight closes an unstarted flag lobby, including a stale bot vote',async s=>{
    await neighbors(s,2)
    const ann=s.as(u.ann), fay=s.as(u.fay)
    const first=(await ann(join(1))).match
    await fay({...join(0),bots:true})
    s.clock.set(Date.UTC(2027,0,3,0,0,1))
    const reply=await ann({...join(1),bots:true})
    assert.equal(reply.ok,false)
    assert.equal((await ann({op:'hello'})).siege,null)
    assert.equal((await fay({op:'hello'})).siege,null)
  },{at:Date.UTC(2027,0,2,23,59,55)})
})
