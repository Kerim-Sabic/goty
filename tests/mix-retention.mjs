// Local Chromium export. Keep only weak handles to actual decodeAudioData results.
import {chromium} from 'playwright'
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const [port='8440',mode='verify']=process.argv.slice(2)
assert.ok(/^[1-9]\d{0,4}$/.test(port)&&Number(port)<=65535)
assert.ok(['baseline','verify'].includes(mode))
const site='http://127.0.0.1:'+port+'/'
const banks=new Map([['ridge','petal-cloud'],['keeper','petal-canal'],['station','family-meridian'],
  ['kiln','family-emberfall'],['winter','family-frostveil'],['harbor','family-sunken']])
const root='.cache/quality/amrudin/retention'
const openingContacts=['key-soft','key-primary','key-info','key-plot','key-toggle','nav-map','nav-play','nav-crew','nav-hero']
  .flatMap(k=>[0,1,2].map(take=>k+'-'+take))
const out=root+'/'+port+'-'+Date.now()+'.json'
const totals=items=>items.reduce((sum,{group,bytes})=>{
  sum[group]=(sum[group]??0)+bytes
  sum.total+=bytes
  return sum
},{total:0})

// Decode the checked-out MP3s independently, without the game's cache or a speaker.
async function inventory(browser){
  const p=await browser.newPage({offline:true})
  const rows=[]
  try{
    await p.evaluate(()=>{window.audio=new OfflineAudioContext(1,1,48000)})
    // Field takes live in two folders: /fields/<realm>-0..2 and /places/<realm>-3..4.
    for(const folder of ['contact','audio','fields','places',...banks.keys()]){
      const dir=new URL('../assets/'+folder+'/',import.meta.url)
      const names=(await readdir(dir).catch(e=>{if(folder==='places'&&mode==='baseline')return [];throw e}))
        .filter(n=>n.endsWith('.mp3'))
      for(let i=0;i<names.length;i+=5){
        const batch=await Promise.all(names.slice(i,i+5).map(async name=>
          [name,(await readFile(new URL(name,dir))).toString('base64')]))
        rows.push(...await p.evaluate(({batch,folder})=>Promise.all(batch.map(async([name,data])=>{
          const clip=await audio.decodeAudioData(Uint8Array.from(atob(data),s=>s.charCodeAt(0)).buffer)
          const group=folder==='contact'?'pinned':folder==='fields'||folder==='places'?'fields':
            clip.duration>5?'long':folder==='audio'?'short':'cheers'
          return {folder,name,group,bytes:clip.length*clip.numberOfChannels*4}
        })),{batch,folder}))
      }
    }
    console.log('48 kHz inventory',totals(rows))
    return rows
  }finally{await p.close()}
}

function watch(banks){
  const urls=new WeakMap(),ids=new WeakMap(),refs=[]
  const log=window.retention={starts:[],decodes:[],failures:[]}
  const original=Response.prototype.arrayBuffer
  Response.prototype.arrayBuffer=async function(...args){
    const data=await original.apply(this,args)
    urls.set(data,this.url)
    return data
  }
  const decode=AudioContext.prototype.decodeAudioData
  AudioContext.prototype.decodeAudioData=async function(data,...args){
    const url=urls.get(data)
    const name=url?.split('/').pop().split('.')[0]
    try{
      const clip=await decode.call(this,data,...args)
      const group=url.includes('/contact/')?'pinned':/\/(fields|places)\//.test(url)?'fields':
        clip.duration>5?'long':banks.some(b=>name.startsWith(b+'-'))?'cheers':'short'
      ids.set(clip,refs.length)
      refs.push(new WeakRef(clip))
      log.decodes.push({name,group,folder:new URL(url).pathname.split('/').at(-2),bytes:clip.length*clip.numberOfChannels*4,rate:clip.sampleRate})
      return clip
    }catch(e){
      log.failures.push(name)
      throw e
    }
  }
  // A prepared contact starts on the same stack as createBufferSource.
  // Even a .then on an already resolved promise would miss this mark.
  const fresh=new WeakSet(),create=AudioContext.prototype.createBufferSource
  AudioContext.prototype.createBufferSource=function(...args){
    const node=create.apply(this,args)
    fresh.add(node)
    queueMicrotask(()=>fresh.delete(node))
    return node
  }
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
    const result=start.apply(this,args)
    const id=ids.get(this.buffer)
    const entry={id,...log.decodes[id],at:performance.now(),loop:this.loop,synchronous:fresh.has(this)}
    log.starts.push(entry)
    this.addEventListener('ended',()=>{entry.end=performance.now()},{once:true})
    return result
  }
  window.retained=()=>log.decodes.filter((_,i)=>refs[i].deref()!==undefined)
}

async function tour(browser,report){
  const p=await browser.newPage({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'})
  p.setDefaultTimeout(13000)
  const session=await p.context().newCDPSession(p)
  const errors=report.errors=[],requests=report.requests=[]
  const faults=new Set(['keeper-2-0','keeper-2-1'])
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>{
    const url=r.request().url()
    if(url.startsWith('blob:'+site))return r.continue()
    if(!url.startsWith(site))return r.abort()
    if(url.includes('.mp3')){
      const key=url.split('/').pop().split('.')[0]
      requests.push(key)
      if(faults.delete(key))return key.endsWith('0')?r.fulfill({status:503,body:''}):
        r.fulfill({status:200,contentType:'audio/mpeg',body:'invalid'})
    }
    return r.continue()
  })
  await p.addInitScript(watch,[...banks.keys()])
  const tap=id=>p.getByTestId(id).tap()
  const until=(predicate,arg)=>p.waitForFunction(predicate,arg)
  const snapshots=report.snapshots=[]
  const snapshot=async label=>{
    // Ended sources and completed promise callbacks may survive one GC turn.
    for(let i=0;i<2;i++)await session.send('HeapProfiler.collectGarbage')
    const items=await p.evaluate(()=>retained())
    const bytes=totals(items)
    snapshots.push({label,bytes,items})
    console.log(label,bytes)
    return bytes
  }
  const ready=(bank,i)=>until(prefix=>[0,1].every(j=>retained().some(x=>x.name===prefix+j)),bank+'-'+i+'-')
  const fire=async(bank,i)=>{
    const n=await p.evaluate(()=>retention.starts.length)
    await tap('petal-cheer')
    await until(([n,prefix])=>retention.starts.slice(n).some(s=>s.name.startsWith(prefix)),[n,bank+'-'+i+'-'])
  }
  const nav=async name=>{
    const n=await p.evaluate(()=>retention.starts.length)
    await tap('tab-'+name)
    await until(([n,k])=>retention.starts.slice(n).some(s=>s.name===k+'0'||s.name===k+'1'||s.name===k+'2'),[n,'nav-'+name.toLowerCase()+'-'])
  }
  try{
    await p.goto(site)
    await tap('drop')
    // Two opening actions, four map families (one shared), four destinations.
    await until(n=>retention.decodes.filter(s=>s.group==='pinned').length===n,openingContacts.length)
    const pinnedAt=await p.evaluate(()=>performance.now())
    const pinned=new Set(await p.evaluate(()=>retention.decodes.filter(s=>s.group==='pinned').map(s=>s.name)))
    assert.deepEqual(pinned,new Set(openingContacts))
    await until(()=>retention.starts.some(s=>s.group==='fields'))
    await nav('Hero')
    await tap('hero-keepers')
    await ready('ridge',0)
    const warm=await snapshot('first look')
    for(const [bank,tab] of banks){
      await tap(tab)
      for(let i=0;i<4;i++){
        await tap('petal-'+i)
        if(bank==='keeper'&&i===2){
          await until(()=>retention.failures.includes('keeper-2-1'))
          await tap('petal-1')
          await tap('petal-2')
        }
        await ready(bank,i)
        if(i===2)await fire(bank,i)
      }
    }
    assert.equal(faults.size,0)
    for(const k of ['keeper-2-0','keeper-2-1'])assert.equal(requests.filter(x=>x===k).length,2)
    const end=await snapshot('six families')
    const distinct=await p.evaluate(()=>new Set(retention.decodes.filter(x=>x.group==='cheers').map(x=>x.name)).size)
    assert.equal(distinct,48)
    assert.equal(warm.pinned,end.pinned)
    assert.equal(warm.short,end.short)
    assert.ok(end.fields>0&&end.long>0)
    // Adjacent, repeatedly selected pairs should remain hot.
    const calls=()=>requests.filter(x=>x.startsWith('harbor-')).length
    const recent=calls()
    for(const n of [2,3,2,3]){
      await tap('petal-'+n)
      await ready('harbor',n)
      await fire('harbor',n)
    }
    assert.equal(calls(),recent)
    // An older pair should load once more on a bounded build.
    await tap('petal-cloud')
    await tap('petal-0')
    await ready('ridge',0)
    await fire('ridge',0)
    await until(()=>retention.starts.some(s=>s.name.startsWith('ridge-0-')&&s.end))
    const returned=await snapshot('return')
    await tap('petal-back')
    for(const tab of ['Map','Hero','Map','Hero'])await nav(tab)
    const log=await p.evaluate(()=>retention)
    // Every /contact/ start is recorded; the five navigation taps are the original five.
    // A contact decoded at startup starts on the tap's own stack. Others decode on demand.
    const contacts=log.starts.filter(s=>s.group==='pinned')
    const navs=contacts.filter(s=>/^nav-/.test(s.name))
    assert.equal(navs.length,5)
    assert.ok(navs.every(s=>s.synchronous))
    const warmStarts=contacts.filter(s=>s.at>pinnedAt&&pinned.has(s.name))
    assert.ok(warmStarts.length>=5&&warmStarts.every(s=>s.synchronous),
      'startup contacts start synchronously: '+warmStarts.filter(s=>!s.synchronous).map(s=>s.name).join(','))
    report.contacts={starts:contacts.length,navs:navs.length,warm:warmStarts.length,
      asynchronous:contacts.filter(s=>!s.synchronous).map(s=>s.name)}
    assert.ok(log.starts.some(s=>s.group==='cheers'&&!s.synchronous))
    // No contact is ever decoded twice; the startup set is among them. Other controls'
    // contacts decode once on demand.
    const decoded=log.decodes.filter(s=>s.group==='pinned').map(s=>s.name)
    assert.equal(new Set(decoded).size,decoded.length)
    assert.ok([...pinned].every(n=>decoded.includes(n))&&pinned.size===openingContacts.length)
    assert.equal(log.starts.filter(s=>s.group==='cheers').length,11)
    assert.equal(log.starts.filter(s=>s.loop&&!s.end).length,1)
    assert.deepEqual(log.failures,['keeper-2-1'])
    assert.deepEqual(errors,[])
    const first=requests.filter(x=>x==='ridge-0-0').length
    if(mode==='baseline'){
      assert.equal(first,1)
      assert.equal(end.cheers,totals(log.decodes.filter(x=>x.group==='cheers')).total)
    }else{
      assert.equal(first,2)
      for(const s of [end,returned]){
        assert.ok(s.cheers<=3*1024**2)
        assert.ok(s.short<=4*1024**2)
        assert.ok(s.long+s.fields<=12*1024**2)
      }
    }
    // Three new field takes displace even the active loop from the long
    // cache. It must play until blur, then become collectible.
    await nav('Map')
    const bed=log.starts.find(s=>s.loop&&!s.end)
    const fields=[]
    for(let i=0;i<3;i++){
      const n=await p.evaluate(()=>retention.starts.length)
      await tap('next-realm')
      await until(n=>retention.starts.slice(n).some(s=>s.group==='fields'),n)
      fields.push(await p.evaluate(()=>retention.starts.filter(s=>s.group==='fields').at(-1).name))
    }
    assert.equal(new Set(fields).size,3)
    const live=await snapshot('bed playing after eviction')
    assert.ok(live.long>0)
    const current=await p.evaluate(()=>retention.starts.filter(s=>s.loop&&!s.end))
    assert.deepEqual(current.map(s=>s.id),[bed.id])
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await until(()=>retention.starts.every(s=>s.end))
    const quiet=await snapshot('released on blur')
    assert.equal(quiet.long??0,0)
    assert.equal(snapshots.at(-1).items.filter(x=>x.group==='fields').length,3)
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await until(()=>retention.starts.some(s=>s.loop&&!s.end))
    const final=await p.evaluate(()=>retention.starts.filter(s=>s.loop))
    assert.equal(final.length,log.starts.filter(s=>s.loop).length+1)
    assert.deepEqual(errors,[])
    if(mode==='verify'){
      // Both field folders share the long cache. Hop realms with real playback until a take
      // from each has started; arrivals prefer places, revisits fall back to /fields/.
      const folders=new Set()
      let hops=0
      for(;hops<24&&folders.size<2;hops++){
        const n=await p.evaluate(()=>retention.starts.length)
        await tap('next-realm')
        await until(n=>retention.starts.slice(n).some(s=>s.group==='fields'),n)
        const s=await p.evaluate(n=>retention.starts.slice(n).find(s=>s.group==='fields'),n)
        const take=+s.name.split('-').at(-1)
        assert.equal(s.folder,take<=2?'fields':'places',s.name+' from its own folder')
        folders.add(s.folder)
        const b=await snapshot('field hop '+hops+' '+s.name)
        assert.ok((b.long??0)+(b.fields??0)<=12*1024**2,'long cache budget with '+s.name)
        assert.ok((b.cheers??0)<=3*1024**2&&(b.short??0)<=4*1024**2)
        assert.ok(b.pinned>=end.pinned,'pinned contacts never evicted by field takes')
      }
      assert.deepEqual([...folders].sort(),['fields','places'],'both field folders after '+hops+' hops')
      report.fieldHops={hops,folders:[...folders]}
      assert.deepEqual(errors,[])
    }
    console.log('PASS',mode,distinct,'unique cheers, retry, rapid switching, revisit, pinned navigation and live eviction')
  }finally{
    report.audio=await p.evaluate(()=>window.retention).catch(()=>null)
    await p.close()
  }
}

await mkdir(root,{recursive:true})
const browser=await chromium.launch()
const report={port,mode}
try{
  report.inventory=await inventory(browser)
  await tour(browser,report)
}finally{
  await browser.close()
  await writeFile(out,JSON.stringify(report,null,2))
  console.log(out)
}
