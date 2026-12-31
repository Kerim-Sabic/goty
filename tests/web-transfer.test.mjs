import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,stat} from 'node:fs/promises'
import {gunzipSync,brotliDecompressSync} from 'node:zlib'
import {coding,encoded,staticPolicy,fileTag,notModified} from '../tools/webTransfer.mjs'

test('prefer the accepted compression with the highest weight and keep byte-only clients working',()=>{
  for(const [header,expected] of [
    [undefined,'identity'],['','identity'],['gzip, deflate, br','br'],['br;q=0, gzip','gzip'],
    ['gzip;q=0.8, br;q=0.4','gzip'],['GZip; q=1, BR;q=1','br'],
    ['gzip;q=0, *;q=0.6','br'],['br;q=0,gzip;q=0','identity'],
    ['br;q=0.2,identity;q=0.8','identity'],['*;q=0','none'],
    ['gzip;q=2','identity'],['identity;q=0,deflate','none']
  ])assert.equal(coding(header),expected,header)
})
test('concurrent static reads reuse compressed bytes and neither encoding changes the original',async()=>{
  const file='public/index.html',source=await readFile(file),info=await stat(file)
  for(const [method,decode] of [['br',brotliDecompressSync],['gzip',gunzipSync]]){
    const [a,b]=await Promise.all([encoded(file,info,method),encoded(file,info,method)])
    assert.equal(a,b)
    assert.deepEqual(decode(a),source)
    assert.ok(a.length<source.length)
    assert.notEqual(a,await encoded(file,{size:info.size,mtimeMs:info.mtimeMs+1},method))
  }
})
test('only fingerprinted Expo assets are immutable',()=>{
  for(const path of ['index.html','/canvaskit.wasm','/pip.png','/app.js','/picture.a25.webp','index.'+'a'.repeat(32)+'.html']){
    assert.equal(staticPolicy(path),'private, no-cache')
  }
  for(const path of ['/_expo/static/js/web/index-'+'1'.repeat(32)+'.js','/assets/256-0.'+'a'.repeat(32)+'.webp']){
    assert.equal(staticPolicy(path),'private, max-age=31536000, immutable')
  }
})
test('static validators describe the actual encoding and accept weak conditional reads',async()=>{
  const file='public/index.html',info=await stat(file)
  const tags=await Promise.all(['br','gzip','identity'].map(method=>fileTag(file,info,method)))
  assert.equal(new Set(tags).size,3)
  const [br,gz]=tags
  assert.equal(br,await fileTag(file,info,'br'))
  assert.equal(notModified('*',br),true)
  assert.equal(notModified(gz+', W/'+br,br),true)
  assert.equal(notModified(gz,br),false)
  assert.equal(notModified(undefined,br),false)
  assert.equal(notModified(br.slice(1,-1),br),false)
})
test('the tiny browser opening uses the selected Pip icon and starts one renderer transfer',async()=>{
  const html=await readFile('public/index.html','utf8')
  assert.ok(html.includes('src="/pip.png"'))
  assert.ok(html.includes('id="root"'))
  assert.equal(html.match(/fetch\('\/canvaskit\.wasm'\)/g)?.length,1)
  assert.deepEqual(await readFile('public/pip.png'),await readFile('assets/identity/pip/favicon.png'))
})
