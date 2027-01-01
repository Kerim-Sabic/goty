// One command for a private, in-memory preview on macOS, Windows and Linux.
import {mkdirSync,mkdtempSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join,relative,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
export function previewEnvironment(source){
 const env={...source}
 for(const key of Object.keys(env)){
   // A local preview never inherits a hosted public client configuration
   // or an operator's live rollout calendar.
   if(/^(?:EXPO_PUBLIC_|(?:PLAY_EDITION|DAILY_REV|SCALE_REV)_SCHEDULE$)/i.test(key))delete env[key]
 }
 return {...env,EXPO_OFFLINE:'1',EXPO_NO_DOTENV:'1',EXPO_NO_TELEMETRY:'1',CI:'1'}
}

function run(env,args){
 const r=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit',env,windowsHide:true})
 if(r.error)throw r.error
 if(r.status!==0)process.exit(r.status??1)
}

if(import.meta.main){
 const [port='auto',...extra]=process.argv.slice(2)
 if(extra.length||port!=='auto'&&(!/^\d{4,5}$/.test(port)||+port<1024||+port>65535)){
   throw Error('Usage: npm run playtest [-- PORT]')
 }
 const cache=resolve(root,'.cache')
 mkdirSync(cache,{recursive:true})
 const out=relative(root,mkdtempSync(join(cache,'local-game-'))).replaceAll('\\','/')
 const env=previewEnvironment(process.env)
 run(env,['node_modules/expo/bin/cli','export','--platform','web','--max-workers','1','--output-dir',out])
 console.log('\nReplay this build without exporting again\n  node tools/host.mjs '+out+' '+port+'\n')
 run(env,['tools/host.mjs',out,port])
}
