// Run in a fresh scratch directory. Never replace a developer's native project.
import {mkdtempSync,mkdirSync,cpSync,readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {verifyNativeLinks} from './native-links.mjs'
import {verifyMobileExports} from './mobile-assets.mjs'

/** The game's languages, from the shared Locale type used by saves and the word tables. */
export function expectedLocales(root){
 const common=readFileSync(join(root,'packages/game-core/common.ts'),'utf8')
 const type=common.match(/export type Locale=((?:'[a-z]+'\|?)+)/)
 assert.ok(type,'Locale type not found in packages/game-core/common.ts')
 const locales=[...type[1].matchAll(/'([a-z]+)'/g)].map(m=>m[1])
 assert.equal(new Set(locales).size,locales.length,'duplicate game locale')
 return locales
}
const sameSet=(found,expected)=>Array.isArray(found)&&found.length===expected.length&&
 new Set(found).size===found.length&&expected.every(x=>found.includes(x))
/** The expo-localization option in app.json lists exactly the game's languages, for both platforms. */
export function configuredLocales(expoConfig,expected){
 const plugins=expoConfig.plugins.filter(p=>(Array.isArray(p)?p[0]:p)==='expo-localization')
 assert.equal(plugins.length,1,'expo-localization plugin must appear once')
 const option=Array.isArray(plugins[0])?plugins[0][1]?.supportedLocales:undefined
 assert.ok(sameSet(option,expected),'app.json supportedLocales '+JSON.stringify(option)+' differ from game locales '+JSON.stringify(expected))
 return option
}
/** Generated Android files: the manifest reference, the locale config and the resource filter. */
export function verifyAndroidLocales(android,expected){
 const main=join(android,'app/src/main')
 const manifest=readFileSync(join(main,'AndroidManifest.xml'),'utf8')
 const application=manifest.match(/<application\b[^>]*>/g)??[]
 assert.equal(application.length,1,'expected one Android application element')
 assert.match(application[0],/\sandroid:localeConfig="@xml\/locales_config"/,'Android application lacks its locale config reference')
 const file=join(main,'res/xml/locales_config.xml')
 assert.ok(existsSync(file),'Android locale config res/xml/locales_config.xml is missing')
 const xml=readFileSync(file,'utf8')
 const shape=xml.match(/^<\?xml version="1\.0" encoding="utf-8"\?>\s*<locale-config xmlns:android="http:\/\/schemas\.android\.com\/apk\/res\/android">([\s\S]*)<\/locale-config>\s*$/)
 assert.ok(shape,'Android locale config root element')
 assert.match(shape[1],/^(\s*<locale android:name="[A-Za-z0-9-]+"\s*\/>)*\s*$/,'Android locale config holds only locale entries')
 const locales=[...shape[1].matchAll(/android:name="([^"]+)"/g)].map(m=>m[1])
 assert.ok(sameSet(locales,expected),'Android locale config '+JSON.stringify(locales)+' differs from '+JSON.stringify(expected))
 const gradle=readFileSync(join(android,'app/build.gradle'),'utf8')
 const lines=[...gradle.matchAll(/^\s*resourceConfigurations \+= \[([^\]]*)\]\s*$/gm)]
 assert.equal(lines.length,1,'Android locale resource filter must appear once in app/build.gradle')
 const qualifiers=[...lines[0][1].matchAll(/"([^"]+)"/g)].map(m=>m[1])
 assert.ok(sameSet(qualifiers,expected.map(l=>'b+'+l.replaceAll('-','+'))),'Android locale resource filter '+JSON.stringify(qualifiers))
 return {localeConfig:locales,resourceConfigurations:qualifiers}
}
/** iOS Info.plist values, from Expo introspection or a generated plist. */
export function verifyIosLocales(plist,expected){
 const found=plist.CFBundleLocalizations
 assert.ok(sameSet(found,expected),'iOS CFBundleLocalizations '+JSON.stringify(found)+' differ from '+JSON.stringify(expected))
 return found
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main()

function main(){
const root=resolve('.'),base=join(root,'.cache','native-review')
mkdirSync(base,{recursive:true})
const directory=mkdtempSync(join(base,'build-'))
for(const file of ['app.json','package.json','package-lock.json','App.tsx','index.ts','assets/identity','modules/witlands-clip','tools/withBillingReturn.js']){
 cpSync(join(root,file),join(directory,file),{recursive:true})
}
const read=name=>readFileSync(join(directory,name),'utf8')
function expo(...args){
 const r=spawnSync(process.execPath,[join(root,'node_modules/expo/bin/cli'),...args],{
  cwd:directory,encoding:'utf8',timeout:120000,maxBuffer:20*1024*1024,
  env:{...process.env,CI:'1',EXPO_NO_TELEMETRY:'1',EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',EXPO_DEBUG:'0'}
 })
 if(r.status!==0)throw r.error??Error(r.stderr.slice(-1300))
 return r.stdout
}
const config=JSON.parse(expo('config','--type','introspect','--json'))
const ios=config.ios,android=config.android,build=JSON.parse(read('app.json')).expo
assert.ok(ios.bundleIdentifier&&android.package&&Number(ios.buildNumber)>0&&android.versionCode>0)
const plist=config._internal.modResults.ios.infoPlist
const entitlements=config._internal.modResults.ios.entitlements
assert.ok(entitlements&&typeof entitlements==='object','iOS entitlement inspection unavailable')
assert.ok(!('aps-environment' in entitlements),'daily reminders must stay local')
assert.ok(!plist.UIBackgroundModes?.includes('remote-notification'),'unexpected remote delivery mode')
assert.equal(plist.NSMicrophoneUsageDescription,undefined)
assert.equal(plist.NSCameraUsageDescription,undefined)
assert.ok(plist.UILaunchStoryboardName,'iOS launch storyboard missing')
const gameLocales=expectedLocales(root)
configuredLocales(build,gameLocales)
const iosLocales=verifyIosLocales(plist,gameLocales)
expo('prebuild','--platform','android','--no-install')
const main='android/app/src/main/',xml=read(main+'AndroidManifest.xml')
const permissions=[...xml.matchAll(/<uses-permission\b[^>]*?\/>/g)].map(m=>m[0])
const unused=['READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','SYSTEM_ALERT_WINDOW','RECORD_AUDIO']
for(const name of unused){
 const found=permissions.filter(tag=>tag.includes('android.permission.'+name+'"'))
 assert.ok(found.length&&found.every(s=>s.includes('tools:node="remove"')),name)
}
assert.match(xml,/android:allowBackup="false"/)
const activities=[...xml.matchAll(/<activity\s+[^>]*android:name="\.MainActivity"[^>]*>[\s\S]*?<\/activity>/g)]
assert.equal(activities.length,1,'expected a single main activity')
const activity=activities[0][0]
const launchMode=activity.match(/android:launchMode="([^"]+)"/)?.[1]
assert.equal(launchMode,'singleTop','purchase return mode')
const filters=activity.match(/<intent-filter\b[^>]*>[\s\S]*?<\/intent-filter>/g)??[]
assert.ok(filters.some(f=>f.includes('android.intent.action.MAIN')&&f.includes('android.intent.category.LAUNCHER')))
assert.ok(filters.some(f=>f.includes('android.intent.action.VIEW')&&f.includes('android.intent.category.BROWSABLE')&&
  f.includes('android.intent.category.DEFAULT')&&f.includes('android:scheme="'+build.scheme+'"')),'invitation filter')
const icons=readdirSync(join(directory,main,'res'),{recursive:true}).filter(f=>f.endsWith('splashscreen_logo.png'))
assert.ok(icons.length>=5)
const resources=readdirSync(join(directory,main,'res'),{recursive:true})
const launcherLayers=['foreground','background','monochrome']
for(const name of ['ic_launcher','ic_launcher_round']){
 const declaration=read(main+'res/mipmap-anydpi-v26/'+name+'.xml')
 for(const layer of launcherLayers){
  const key='ic_launcher_'+layer
  assert.ok(declaration.includes('@mipmap/'+key+'"'),name+' lacks '+layer)
  for(const dpi of ['mdpi','hdpi','xhdpi','xxhdpi','xxxhdpi']){
   assert.ok(resources.includes(join('mipmap-'+dpi,key+'.webp')),key+' missing density '+dpi)
  }
 }
}
assert.ok(read(main+'res/values/colors.xml').includes('name="splashscreen_background">'+build.backgroundColor))
const gradle=read('android/app/build.gradle')
assert.ok(gradle.includes("applicationId '"+android.package+"'"))
assert.ok(gradle.includes('versionCode '+android.versionCode))
const androidLocales=verifyAndroidLocales(join(directory,'android'),gameLocales)
const versions=readFileSync('node_modules/react-native/gradle/libs.versions.toml','utf8')
const sdk=Object.fromEntries([...versions.matchAll(/^(compileSdk|minSdk|targetSdk|buildTools) = "([0-9.]+)"/gm)].map(m=>[m[1],m[2]]))
const links=verifyNativeLinks(root)
const bundles=process.argv[2]?verifyMobileExports(root,process.argv[2]):undefined
const report={
 check:'Expo config introspection, template, native module discovery and Android prebuild',
 links,bundles,
 app:build.name,version:build.version,
 ios:{id:ios.bundleIdentifier,build:ios.buildNumber,storyboard:plist.UILaunchStoryboardName,
   entitlements:Object.keys(entitlements).sort(),
   permissionPrompts:Object.keys(plist).filter(x=>x.endsWith('UsageDescription')),localizations:iosLocales},
 android:{id:android.package,versionCode:android.versionCode,launchMode,template:sdk,splashDensities:icons.length,launcherLayers,
   removed:unused,requestedAtPrebuild:permissions.filter(tag=>!tag.includes('tools:node="remove"')).map(t=>t.split('"')[1]),
   templateUsesDebugKey:/release\s*\{[^}]*signingConfig signingConfigs\.debug/.test(gradle),locales:androidLocales},
 remaining:['Android merged manifest, native bundle and signing','iOS archive, entitlements and signed SDK privacy report','physical device launch']
}
console.log(JSON.stringify(report,null,2))
writeFileSync(join(directory,'native-review.json'),JSON.stringify(report,null,2)+'\n')
}
