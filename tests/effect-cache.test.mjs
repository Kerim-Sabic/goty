import test from 'node:test'
import assert from 'node:assert/strict'
import {createEffectCache} from '../src/effectCache.ts'

const MiB=1024**2
const clip=(bytes,channels=1,duration=1)=>({
  length:bytes/(channels*4),numberOfChannels:channels,duration
})
function harness(load,{pinned=[],cheers=[]}={}){
  const calls=new Map()
  const cache=createEffectCache(async id=>{
    calls.set(id,(calls.get(id)??0)+1)
    return load(id)
  },new Set(pinned),new Set(cheers))
  return {...cache,calls}
}

test('charged by actual frames and channels, a hit refreshes recency and a miss can evict multiple clips',async()=>{
  const cache=harness(id=>clip(id===4?3*MiB:MiB,2))
  await cache.buffer(1)
  const hot=await cache.buffer(2)
  await cache.buffer(3)
  assert.equal(await cache.buffer(2),hot)
  await cache.buffer(4)
  assert.equal(cache.usage().short,4*MiB)
  assert.equal(await cache.buffer(2),hot)
  await cache.buffer(1)
  await cache.buffer(3)
  assert.deepEqual([...cache.calls],[[1,2],[2,1],[3,2],[4,1]])
})

test('one pending load per key, no charge on failure and a later attempt succeeds',async()=>{
  const error=new Error('decode failed')
  let failed=true
  const cache=harness(()=>{if(failed)throw error;return clip(200)})
  const first=cache.buffer(1)
  assert.equal(cache.buffer(1),first)
  await assert.rejects(first,error)
  assert.equal(cache.usage().short,0)
  failed=false
  await cache.buffer(1)
  assert.equal(cache.calls.get(1),2)
  assert.equal(cache.usage().short,200)
})

test('a late preload cannot displace more recently requested takes, even before they start',async()=>{
  const late=Promise.withResolvers()
  const cache=harness(id=>id===1?late.promise:clip(2*MiB))
  const pending=cache.buffer(1)
  const hot=await Promise.all([cache.buffer(2),cache.buffer(3)])
  const old=clip(2*MiB)
  late.resolve(old)
  assert.equal(await pending,old)
  assert.equal(cache.usage().short,4*MiB)
  for(const [i,item] of hot.entries())assert.equal(await cache.buffer(i+2),item)
  await cache.buffer(1)
  assert.equal(cache.calls.get(1),2)
})

test('oversized decoded buffers still play once and leave smaller entries alone',async()=>{
  const cache=harness(id=>clip(id===2?4*MiB+4:4*MiB))
  const normal=await cache.buffer(1)
  assert.ok((await cache.buffer(2)).length>normal.length)
  assert.equal(await cache.buffer(1),normal)
  assert.equal(cache.usage().short,4*MiB)
  await cache.buffer(2)
  assert.equal(cache.calls.get(2),2)
})

test('an in-flight hit updates recency without re-fetching or charging twice',async()=>{
  const late=Promise.withResolvers()
  const cache=harness(id=>id===1?late.promise:clip(2*MiB))
  const first=cache.buffer(1)
  await cache.buffer(2)
  const hot=await cache.buffer(3)
  assert.equal(cache.buffer(1),first)
  late.resolve(clip(2*MiB))
  await first
  assert.equal(cache.buffer(1),first)
  assert.equal(await cache.buffer(3),hot)
  assert.equal(cache.usage().short,4*MiB)
  await cache.buffer(2)
  assert.equal(cache.calls.get(2),2)
})

test('failed contact preparation retries and only becomes synchronous after decoding',async()=>{
  let ok=false
  const cache=harness(()=>{if(!ok)throw new Error('offline');return clip(6000)},{pinned:[1]})
  await assert.rejects(cache.buffer(1),/offline/)
  assert.equal(cache.instant(1),undefined)
  assert.equal(cache.usage().pinned,0)
  ok=true
  const retry=cache.buffer(1)
  assert.equal(cache.instant(1),undefined)
  const result=await retry
  assert.equal(cache.instant(1),result)
  assert.equal(cache.usage().pinned,6000)
  assert.equal(cache.usage().short,0)
})

test('long ambience and unrelated field clips retain the three item ceiling as well as a byte limit',async()=>{
  const cache=harness(id=>id<4?clip(6*MiB,2,30):clip(128))
  const bed=await cache.buffer(1)
  await cache.buffer(2)
  assert.equal(cache.usage().long,12*MiB)
  assert.equal(await cache.buffer(1),bed)
  await cache.buffer(4,true)
  assert.equal(cache.usage().long,6*MiB+128)
  await cache.buffer(5,true)
  assert.equal(await cache.buffer(1),bed)
  await cache.buffer(6,true)
  assert.equal(cache.usage().long,6*MiB+256)
  assert.equal(cache.usage().short,0)
  await cache.buffer(4,true)
  assert.equal(cache.calls.get(4),2)
  await cache.buffer(2)
  assert.equal(cache.calls.get(2),2)
})

test('cheer churn preserves warm controls, active PCM and synchronous pinned contacts',async()=>{
  const cheers=Array.from({length:48},(_,i)=>i+100)
  const pinned=Array.from({length:33},(_,i)=>i+1)
  const cache=harness(id=>id===0?clip(4*MiB):id<100?clip(32000):clip(320640),{pinned,cheers})
  const warm=await cache.buffer(0)
  for(const id of pinned){
    assert.equal(cache.instant(id),undefined)
    const hit=await cache.buffer(id)
    assert.equal(cache.instant(id),hit)
  }
  const held=await cache.buffer(100)
  Object.freeze(held)
  for(const id of cheers)await cache.buffer(id)
  assert.deepEqual(cache.usage(),{short:4*MiB,pinned:33*32000,cheers:9*320640,long:0})
  assert.equal(held.length,80160)
  assert.notEqual(await cache.buffer(100),held)
  assert.equal(await cache.buffer(0),warm)
  assert.equal(cache.instant(0),undefined)
  for(const id of pinned){
    assert.equal(cache.instant(id),await cache.buffer(id))
    assert.equal(cache.calls.get(id),1)
  }
})
