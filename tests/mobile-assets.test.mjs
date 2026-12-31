import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectMobile,declaredMedia} from '../tools/mobile-assets.mjs'
import {deploymentTarget,verifyNativeLinks} from '../tools/native-links.mjs'

function fixture(){
  const source=new Map([['view/map.webp',Buffer.from('map')],['voices/start.mp3',Buffer.from('start')]])
  const hbc='_expo/static/js/ios/a.hbc'
  const data=new Map([[hbc,Buffer.from('c61fbc03c103191f01','hex')],['assets/abc',Buffer.from('map')],['assets/xyz',Buffer.from('start')]])
  const ios={bundle:hbc,assets:[{path:'assets\\abc',ext:'webp'},{path:'assets/xyz',ext:'mp3'}]}
  const check=()=>inspectMobile('ios',{fileMetadata:{ios}},source,k=>data.get(k))
  return {data,ios,check}
}
test('mixed path separators preserve media coverage and fingerprints',()=>{
  const {check}=fixture()
  const report=check()
  assert.deepEqual(report.byType,{webp:1,mp3:1})
  assert.equal(report.mediaBytes,8)
  assert.equal(report.sourceFiles,2)
  assert.equal(report.additionalContent,0)
  assert.match(report.bundleSHA256,/^[a-f0-9]{64}$/)
})
test('missing, stale, mislabeled or duplicate payloads cannot pass with a good count',()=>{
  for(const change of [
    ({ios})=>ios.assets.pop(),
    ({data})=>data.set('assets/abc',Buffer.from('MAP')),
    ({ios})=>ios.assets[0].ext='mp3',
    ({ios})=>ios.assets[1].path='assets/abc',
    ({ios})=>ios.assets[0].path='assets/../secret'
  ]){
    const f=fixture()
    change(f)
    assert.throws(f.check,/missing or changed|duplicate|match/)
  }
})
test('a wrong platform or a JavaScript placeholder in place of bytecode fails',()=>{
  const f=fixture()
  f.data.set(f.ios.bundle,Buffer.from('/* source */'))
  assert.throws(f.check,/Hermes header/)
  f.ios.bundle=f.ios.bundle.replace('/ios/','/android/')
  assert.throws(f.check,/platform bundle/)
})
test('the installed app includes the same six families on both platforms',()=>{
  for(const platform of ['ios','android']){
    const files=declaredMedia(process.cwd(),platform)
    for(const group of ['petalreach','cloudbreak-wear','meridian-wear','emberfall-wear','frostveil-wear','sunken-wear']){
      for(let i=0;i<8;i++){
        const name=group+'/'+i+'.webp'
        assert.ok(files.has(name),name)
      }
    }
    for(const cue of ['keeper','ridge','station','kiln','winter','harbor']){
      for(let i=0;i<4;i++)for(let take=0;take<2;take++){
        const name=cue+'/'+cue+'-'+i+'-'+take+'.mp3'
        assert.ok(files.has(name),name)
      }
    }
  }
})
test('disagreement between native targets and higher pod requirements are detected',()=>{
  const check=(target,min)=>deploymentTarget("platform :ios, props['ios.deploymentTarget'] || '16.4'",{},
    'IPHONEOS_DEPLOYMENT_TARGET = '+target+';',{test:":ios => '"+min+"'"})
  assert.deepEqual(check('16.4','16.3.1'),{version:'16.4',configurations:1})
  assert.throws(()=>check('16.5','16.2'),/targets differ/)
  assert.throws(()=>check('16.4','16.10'),/compatible deployment/)
})
test('both installed autolinkers find our clip classes and the direct native dependencies',()=>{
  const report=verifyNativeLinks(process.cwd())
  assert.ok(report.iosTemplate.configurations>0)
  for(const result of Object.values(report.platforms)){
    assert.ok(result.expo.includes('witlands-clip'))
    assert.ok(result.reactNative.includes('react-native-purchases'))
  }
})
