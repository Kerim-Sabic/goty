// Use the installed Expo CLI and templates. This never runs a pod install or a build.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'

const command=(cwd,exe,args)=>execFileSync(exe,args,{
  cwd,encoding:'utf8',timeout:60000,maxBuffer:10*1024*1024,windowsHide:true,
  env:{...process.env,EXPO_NO_TELEMETRY:'1',EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',NO_COLOR:'1'}
})

export function deploymentTarget(podfile,properties,xcode,requirements){
  const version=properties['ios.deploymentTarget']??podfile.match(/platform\s+:ios,.*\|\|\s*'([\d.]+)'/)?.[1]
  assert.match(version,/^\d+\.\d+(?:\.\d+)?$/)
  const configs=Array.from(xcode.matchAll(/IPHONEOS_DEPLOYMENT_TARGET\s*=\s*([\d.]+);/g),m=>m[1])
  assert.ok(configs.length&&configs.every(v=>v===version),'Podfile and Xcode targets differ')
  const number=v=>v.split('.').reduce((sum,n,i)=>sum+Number(n)*1000**(2-i),0)
  for(const [name,spec] of Object.entries(requirements)){
    const min=spec.match(/:ios\s*=>\s*'([\d.]+)'/)?.[1]
    assert.ok(min&&number(min)<=number(version),name+' requires a compatible deployment target')
  }
  return {version,configurations:configs.length}
}

export function verifyNativeLinks(root){
  const read=name=>readFileSync(join(root,name),'utf8')
  const link=(arg,platform)=>JSON.parse(command(root,process.execPath,[
    join(root,'node_modules/expo-modules-autolinking/bin/expo-modules-autolinking.js'),
    arg,'--platform',platform,'--json'
  ]))
  const template=file=>command(root,'tar',['-xOf','node_modules/expo/template.tgz','package/ios/'+file])
  const ios=deploymentTarget(template('Podfile'),JSON.parse(template('Podfile.properties.json')),
    template('HelloWorld.xcodeproj/project.pbxproj'),{
      Expo:read('node_modules/expo/Expo.podspec'),
      ExpoModulesCore:read('node_modules/expo-modules-core/ExpoModulesCore.podspec'),
      WitlandsClip:read('modules/witlands-clip/ios/WitlandsClip.podspec')
    })
  const dependencies=Object.keys(JSON.parse(read('package.json')).dependencies)
  const platforms={}
  for(const target of ['ios','android']){
    const apple=target==='ios'
    const {modules}=link('resolve',apple?'apple':target)
    const resolved=modules.map(m=>m.packageName)
    for(const name of dependencies.filter(n=>n.startsWith('expo-'))){
      assert.ok(resolved.includes(name),target+' missing Expo module '+name)
    }
    const linked=link('react-native-config',target).dependencies
    for(const name of ['expo','@shopify/react-native-skia','react-native-gesture-handler','react-native-reanimated',
      'react-native-safe-area-context','react-native-worklets','react-native-purchases']){
      assert.ok(linked[name]?.platforms?.[target],target+' missing React Native library '+name)
    }
    const clips=modules.filter(m=>m.packageName==='witlands-clip')
    assert.equal(clips.length,1,target+' clip module count')
    const clip=clips[0],base=join(root,'modules/witlands-clip',target)
    const dir=apple?clip.pods[0].podspecDir:clip.projects[0].sourceDir
    assert.equal(resolve(dir),resolve(base))
    const module=apple?'WitlandsClipModule':'expo.modules.witlandsclip.WitlandsClipModule'
    const classes=apple?clip.modules.map(m=>m.class):clip.projects[0].modules.map(m=>m.classifier)
    assert.ok(classes.includes(module),target+' clip class mismatch')
    const path=apple?'WitlandsClipModule.swift':'src/main/java/'+module.replaceAll('.','/')+'.kt'
    const source=readFileSync(join(base,path),'utf8')
    for(const token of ['Name("WitlandsClip")','Function("cancel")','AsyncFunction("render")','AsyncFunction("share")']){
      assert.ok(source.includes(token),target+' clip bridge missing '+token)
    }
    platforms[target]={expo:resolved,reactNative:Object.keys(linked),module}
  }
  return {iosTemplate:ios,platforms}
}
