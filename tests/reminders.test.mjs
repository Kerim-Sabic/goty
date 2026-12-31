// Execute the application adapter with a controlled native module. No real permissions.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import {readSettings} from '../packages/game-core/progress.ts'
import {translate} from '../src/words.ts'

const text=readFileSync(new URL('../src/reminder.ts',import.meta.url),'utf8')
const js=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
function gate(){
 const held=Promise.withResolvers(),permit=Promise.withResolvers()
 return {started:held.promise,release:permit.resolve,hold(){held.resolve();return permit.promise}}
}
function setup(OS='ios',args={}){
 const log=[],armed=new Map(),id='witlands-daily'
 let granted=true
 const N={
   SchedulableTriggerInputTypes:{DAILY:'daily'},
   AndroidImportance:{DEFAULT:'default'},
   async setNotificationChannelAsync(code,hint){
     log.push('channel')
     assert.equal(code,id)
     assert.equal(hint.importance,'default')
     assert.ok(hint.name)
   },
   async cancelScheduledNotificationAsync(code){
     assert.equal(id,code)
     log.push('off')
     await args.cancel?.()
     armed.delete(code)
   },
   async getPermissionsAsync(){log.push('read');return {granted}},
   async requestPermissionsAsync(){log.push('prompt');await args.allow?.();return {granted}},
   async scheduleNotificationAsync(item){
     log.push('write')
     assert.equal(item.identifier,id)
     assert.deepEqual(item.trigger,{hour:17,minute:0,channelId:id,type:'daily'})
     await args.write?.()
     assert.equal(armed.size,0,'replacement must cancel the previous write')
     armed.set(id,item.content.body)
   },
 }
 const modules={'react-native':{Platform:{OS}},'expo-notifications':N,'./words':{translate}}
 const api={}
 new Function('exports','require',js)(api,n=>{assert.ok(modules[n],n);return modules[n]})
 return {...api,log,armed,deny:()=>{granted=false}}
}

for(const platform of ['ios','android']){
 test(platform+' later Calm beats a delayed permission grant',{timeout:3000},async()=>{
   const prompt=gate()
   const d=setup(platform,{allow:prompt.hold})
   const start=d.reminder(true,'bs')
   await prompt.started
   const off=d.reminder(false)
   prompt.release()
   assert.equal(await off,false)
   assert.equal(await start,undefined)
   assert.equal(d.armed.size,0)
   assert.equal(d.log.includes('write'),false)
   assert.equal(d.log.includes('channel'),platform==='android')
 })
 test(platform+' disabling waits for the in-flight schedule before clearing it',{timeout:3000},async()=>{
   const writing=gate()
   const d=setup(platform,{write:writing.hold})
   const first=d.reminder(true,'hr')
   await writing.started
   const second=d.reminder(false)
   writing.release()
   assert.deepEqual(await Promise.all([first,second]),[undefined,false])
   assert.deepEqual(d.log.slice(-2),['write','off'])
   assert.equal(d.armed.size,0)
 })
 test(platform+' language changes during save use one prompt and the last selected wording',{timeout:3000},async()=>{
   const writing=gate(), d=setup(platform,{write:writing.hold})
   const result=d.reminder(true,'en')
   await writing.started
   await d.reminderLanguage(true,'bs')
   await d.reminderLanguage(true,'sr')
   writing.release()
   assert.equal(await result,true)
   assert.deepEqual([...d.armed.values()],[translate('sr','A fresh set of puzzles is ready.')])
   assert.equal(await d.reminderLanguage(true,'hr'),true)
   assert.deepEqual([...d.armed.values()],[translate('hr','A fresh set of puzzles is ready.')])
   assert.equal(d.log.filter(x=>x==='prompt').length,1)
   assert.equal(d.log.filter(x=>x==='read').length,1)
   d.deny()
   assert.equal(await d.reminderLanguage(true,'en'),false)
   assert.equal(d.armed.size,0)
   assert.equal(d.log.filter(x=>x==='prompt').length,1)
 })
}
test('a rejected cancellation does not poison later requests',async()=>{
 let fail=true
 const d=setup('ios',{cancel(){if(fail)throw Error('cancel refused')}})
 await assert.rejects(d.reminder(false),/cancel refused/)
 fail=false
 assert.equal(await d.reminder(true),true)
 assert.equal(d.armed.size,1)
 assert.equal(await d.reminder(false),false)
 assert.equal(d.armed.size,0)
})
test('a sequence of choices in the same turn only activates the last one',async()=>{
 const d=setup()
 const events=await Promise.all([d.reminder(true),d.reminder(false),d.reminder(true,'sr')])
 assert.deepEqual(events,[undefined,undefined,true])
 assert.deepEqual(d.log,['off','prompt','write'])
})
test('permission denial, disabled language refresh and web never schedule',async()=>{
 const d=setup()
 d.deny()
 assert.equal(await d.reminderLanguage(false,'sr'),undefined)
 assert.equal(await d.reminder(true),false)
 assert.deepEqual(d.log,['off','prompt'])
 const web=setup('web')
 assert.equal(await web.reminder(true),false)
 assert.deepEqual(web.log,[])
})
test('a legacy Calm save must always read as muted for notifications',()=>{
 assert.equal(readSettings({calm:true,alerts:true}).alerts,false)
 assert.equal(readSettings({calm:false,alerts:true}).alerts,true)
})
