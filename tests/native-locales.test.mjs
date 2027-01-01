// The generated phone projects must declare exactly the game's four languages.
// Configuration checks always run. Generated-project checks run on directories named by
// NATIVE_LOCALES_ANDROID / NATIVE_LOCALES_IOS (expected to pass) and
// NATIVE_LOCALES_ANDROID_OLD / NATIVE_LOCALES_IOS_OLD (expected to fail). Mutations use private copies.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,cpSync,mkdtempSync,mkdirSync,rmSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {expectedLocales,configuredLocales,verifyAndroidLocales,verifyIosLocales} from '../tools/native-check.mjs'

const root=resolve(import.meta.dirname,'..')
const game=expectedLocales(root)
const app=JSON.parse(readFileSync(join(root,'app.json'),'utf8')).expo
const env=name=>process.env[name]?resolve(root,process.env[name]):undefined
const scratch=()=>{const base=join(root,'.cache/native-review');mkdirSync(base,{recursive:true});return mkdtempSync(join(base,'locales-'))}

test('game locales come from the shared type and match the startup choice',()=>{
 assert.deepEqual([...game].sort(),['bs','en','hr','sr'])
 const campaign=readFileSync(join(root,'src/campaign.ts'),'utf8')
 const choice=campaign.match(/init\(((?:code==='[a-z]+'\|\|)*code==='[a-z]+')\?code:'([a-z]+)'\)/)
 assert.ok(choice,'startup language choice not found in src/campaign.ts')
 const picked=[...choice[1].matchAll(/'([a-z]+)'/g)].map(m=>m[1])
 assert.deepEqual([...picked,choice[2]].sort(),[...game].sort())
})

test('app.json passes exactly the game locales to expo-localization',()=>{
 assert.deepEqual(configuredLocales(app,game),app.plugins.find(p=>p[0]==='expo-localization')[1].supportedLocales)
 const withOption=option=>({...app,plugins:app.plugins.map(p=>(Array.isArray(p)?p[0]:p)==='expo-localization'?option:p)})
 const bad=[
  withOption('expo-localization'),
  withOption(['expo-localization',{}]),
  withOption(['expo-localization',{supportedLocales:{ios:game,android:game}}]),
  withOption(['expo-localization',{supportedLocales:game.filter(l=>l!=='sr')}]),
  withOption(['expo-localization',{supportedLocales:[...game,'de']}]),
  withOption(['expo-localization',{supportedLocales:[...game.slice(0,3),game[0]]}]),
  {...app,plugins:[...app.plugins,['expo-localization',{supportedLocales:game}]]},
 ]
 for(const config of bad)assert.throws(()=>configuredLocales(config,game),/expo-localization|supportedLocales/)
})

test('iOS plist values: exact set, no duplicates, no extras',()=>{
 assert.deepEqual(verifyIosLocales({CFBundleLocalizations:[...game]},game),game)
 for(const value of [undefined,'en',[],game.slice(1),[...game,'de'],[...game.slice(0,3),game[1]]])
  assert.throws(()=>verifyIosLocales({CFBundleLocalizations:value},game),/CFBundleLocalizations/)
})

const android=env('NATIVE_LOCALES_ANDROID')
test('generated Android project declares the four languages',{skip:!android&&'set NATIVE_LOCALES_ANDROID'},()=>{
 const found=verifyAndroidLocales(android,game)
 assert.deepEqual(found.localeConfig,app.plugins.find(p=>p[0]==='expo-localization')[1].supportedLocales)
 const manifest='app/src/main/AndroidManifest.xml',config='app/src/main/res/xml/locales_config.xml',gradle='app/build.gradle'
 const edit=(file,from,to)=>dir=>{const p=join(dir,file),t=readFileSync(p,'utf8');assert.ok(t.includes(from),file+': '+from);writeFileSync(p,t.replace(from,to))}
 const mutations=[
  ['manifest reference removed',edit(manifest,' android:localeConfig="@xml/locales_config"','')],
  ['manifest points elsewhere',edit(manifest,'@xml/locales_config','@xml/other_locales')],
  ['locale config deleted',dir=>rmSync(join(dir,config))],
  ['locale missing',edit(config,'  <locale android:name="sr"/>\n','')],
  ['extra locale',edit(config,'</locale-config>','  <locale android:name="de"/>\n</locale-config>')],
  ['duplicate locale',edit(config,'<locale android:name="sr"/>','<locale android:name="hr"/>')],
  ['foreign element',edit(config,'</locale-config>','  <item/>\n</locale-config>')],
  ['resource filter removed',edit(gradle,'resourceConfigurations += ["b+en", "b+bs", "b+hr", "b+sr"]','')],
  ['resource filter short',edit(gradle,', "b+sr"]',']')],
  ['resource filter twice',edit(gradle,'resourceConfigurations += ["b+en", "b+bs", "b+hr", "b+sr"]',
   'resourceConfigurations += ["b+en", "b+bs", "b+hr", "b+sr"]\n        resourceConfigurations += ["b+en", "b+bs", "b+hr", "b+sr"]')],
 ]
 const base=scratch()
 mutations.forEach(([name,mutate],i)=>{
  const copy=join(base,String(i))
  for(const file of [manifest,config,gradle])cpSync(join(android,file),join(copy,file),{recursive:true})
  mutate(copy)
  assert.throws(()=>verifyAndroidLocales(copy,game),/Android locale|Android application|ENOENT/,name)
 })
 assert.deepEqual(verifyAndroidLocales(android,game),found)
})

const androidOld=env('NATIVE_LOCALES_ANDROID_OLD')
test('an Android project generated before the option is rejected',{skip:!androidOld&&'set NATIVE_LOCALES_ANDROID_OLD'},()=>{
 assert.throws(()=>verifyAndroidLocales(androidOld,game),/locale config reference/)
})

const python=process.env.PYTHON??(process.platform==='win32'?'python':'python3')
const inspect=dir=>spawnSync(python,['-B',join(root,'tools/ios-project.py'),'--inspect',dir],{cwd:root,encoding:'utf8',timeout:60000})
const ios=env('NATIVE_LOCALES_IOS')
test('generated iOS project declares the four languages',{skip:!ios&&'set NATIVE_LOCALES_IOS'},()=>{
 assert.ok(existsSync(join(ios,'Witlands/Info.plist')))
 const r=inspect(ios)
 assert.equal(r.status,0,r.stderr.slice(-600))
 assert.deepEqual(JSON.parse(r.stdout).localizations,app.plugins.find(p=>p[0]==='expo-localization')[1].supportedLocales)
})
const iosOld=env('NATIVE_LOCALES_IOS_OLD')
test('an iOS project generated before the option is rejected',{skip:!iosOld&&'set NATIVE_LOCALES_IOS_OLD'},()=>{
 const r=inspect(iosOld)
 assert.notEqual(r.status,0)
 assert.match(r.stderr,/CFBundleLocalizations None differ/)
})
