import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {devices,inspect,local,options,scenes} from '../tools/store-scenes.mjs'

test('Only numeric loopback targets and known profiles can be selected',()=>{
  const {origin}=options()
  assert.equal(origin,'http://127.0.0.1:8400')
  for(const bad of ['','0','08400','-1','65536','8400?x','https://example.com','8400/../']){
    assert.throws(()=>options(bad))
  }
  assert.throws(()=>options('8400','constructor'))
  assert.throws(()=>options('8400','all','../'))
  for(const bad of ['http://127.0.0.1:8401/','https://127.0.0.1:8400/','http://127.0.0.1:8400@example.com/',
    'blob:https://example.com/file','file:///page','javascript:void(0)'])assert.equal(local(bad,origin),false)
  assert(local(origin+'/assets/example.webp',origin))
  assert(local('blob:'+origin+'/id',origin))
})

test('Four languages × four integer-scale portrait profiles × five in-game states',()=>{
  const expected={'iphone-69':[1320,2868],'iphone-medium':[1206,2622],'ipad-13':[2064,2752],android:[1080,1920]}
  const {runs}=options()
  assert.equal(runs.length,16)
  assert.deepEqual(new Set(runs.map(r=>r.lang)),new Set(['en','bs','hr','sr']))
  for(const [name,pixels] of Object.entries(expected)){
    const {width,height,dpr}=devices[name]
    assert(Number.isInteger(dpr))
    assert.deepEqual([width*dpr,height*dpr],pixels)
    assert.equal(options('8400',name).runs.length,4)
  }
  assert.deepEqual(options('8400','android','sr').runs,[{name:'android',lang:'sr'}])
  assert.equal(new Set(scenes).size,5)
})

const run=process.env.STORE_SCENES_RUN
if(run)test('Re-read a complete gallery and check the originals against the manifest',async()=>{
  assert.match(run,/^run-[A-Za-z0-9]+$/)
  const root=new URL('../.cache/quality/amrudin/store-scenes/'+run+'/',import.meta.url)
  const {label,rows}=JSON.parse(await readFile(new URL('manifest.json',root),'utf8'))
  assert.match(label,/Internal web captures/)
  assert.deepEqual(rows.map(({name,lang})=>({name,lang})),options().runs)
  let count=0
  const gallery=await readFile(new URL('index.html',root),'utf8')
  for(const {name,lang,files,profile} of rows){
    // Bosnian and Croatian can share strings. Require distinct states within a journey.
    const hashes=new Set()
    assert.deepEqual(profile,devices[name])
    assert.deepEqual(files.map(f=>f.file),scenes.map(scene=>name+'/'+lang+'/'+scene+'.png'))
    for(const {file,...expected} of files){
      const png=await readFile(new URL(file,root))
      assert(gallery.includes('href="'+file+'"'))
      assert.deepEqual(inspect(png,profile),expected)
      assert(!hashes.has(expected.sha256),'Duplicate frame '+file)
      hashes.add(expected.sha256)
      if(++count===1){
        assert.throws(()=>inspect(png.subarray(0,-12),profile))
        assert.throws(()=>inspect(png,devices.android))
        const rgba=Buffer.from(png)
        rgba[25]=6
        assert.throws(()=>inspect(rgba,profile))
      }
    }
  }
  assert.equal(count,80)
})
