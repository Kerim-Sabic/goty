import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as envelope from '../src/scoreEnvelope.ts'

// Drive both clocks independently through the actual web player adapter.
// A new browser and module scope for each test keep listeners local.
function adapter(rate=48000){
 let wall=0
 const timers=new Map(),players=[],window=new EventTarget()
 const document={hidden:false,baseURI:'http://127.0.0.1/'}
 const ac=Object.assign(new EventTarget(),{
   state:'running',currentTime:0,sampleRate:rate,
   createGain(){
     const commands=[]
     return {context:ac,commands,connect(){},disconnect(){this.disconnected=true},gain:{
       cancelScheduledValues(at){commands.push(['cancel',at])},
       setValueAtTime(v,at){commands.push(['set',v,at])},
       linearRampToValueAtTime(v,at){commands.push(['ramp',v,at])}
     }}
   },
   createMediaElementSource(player){
     return {connect(node){player.node=node;return node},disconnect(){}}
   }
 })
 class Audio{
   constructor(uri){this.src=uri;this.paused=true;this.currentTime=0;this.volume=1;players.push(this)}
   async play(){this.starts=(this.starts??0)+1;this.paused=false;this.onplaying?.()}
   pause(){this.paused=true}
   removeAttribute(k){delete this[k]}
   load(){this.loads=(this.loads??0)+1}
 }
 const deps={'react-native':{Platform:{OS:'web'}},'expo-audio':{},'expo-asset':{Asset:{fromModule:uri=>({uri:new URL(uri,document.baseURI).href})}},'./scoreEnvelope':envelope}
 const fakeRequire=id=>id.endsWith('.mp3')?id:deps[id]
 const args={require:fakeRequire,window,document,navigator:{onLine:true},Audio,performance:{now:()=>wall},
   setTimeout:(cb,delay)=>{timers.set(cb,wall+delay);return cb},clearTimeout:cb=>timers.delete(cb)}
 for(const file of ['openingPlayer','audioRecovery','score']){
   const source=readFileSync(new URL('../src/'+file+'.ts',import.meta.url),'utf8')
   const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
   const api=deps['./'+file]={}
   new Function('exports',...Object.keys(args),js)(api,...Object.values(args))
 }
 const score=deps['./score']
 score.setScoreContext(ac)
 function step(ms,seconds=ms/1000){
   ac.currentTime+=seconds
   wall+=ms
   for(const [fn,when] of [...timers])if(when<=wall&&timers.delete(fn))fn()
 }
 function off(){score.scoreScene(1,false,false,true,true)}
 return {score,opening:deps['./openingPlayer'],ac,players,window,timers,document,step,off}
}

test('the opening reuses the idle player and all playback waits for the actual scene',()=>{
 const {score,opening,players}=adapter()
 const gate='http://127.0.0.1/assets/music/gate.mp3'
 opening.prepareOpening(gate)
 opening.prepareOpening(gate)
 assert.equal(players.length,1)
 assert.equal(players[0].paused,true)
 score.scoreScene(score.OPENING,true)
 assert.equal(players.length,1)
 assert.equal(players[0].starts,1)
 score.scoreScene(undefined,false)
 assert.equal(players[0].paused,true)
})

for(const rate of [44100,48000]){
 test('wall timers cannot interrupt the 3 ms ramp at '+rate+' Hz',()=>{
   const {score,ac,players,step,off,timers}=adapter(rate)
   score.scoreScene(1,true)
   step(900)
   off()
   const [voice]=players,begin=.9+128/rate
   assert.deepEqual(voice.node.commands.slice(-3),[['cancel',begin],['ramp',.39,begin],['ramp',0,begin+.003]])
   step(12,128/rate)
   assert.equal(voice.paused,false)
   assert.equal(voice.node.disconnected,undefined)
   step(4,.0035)
   assert.equal(voice.paused,true)
   assert.equal(voice.node.disconnected,true)
   assert.equal(voice.loads,1)
   assert.equal(timers.size,0)
 })
}

test('an early mute retains the rise until the start of the final slope',()=>{
 const {score,players,step,off}=adapter()
 score.scoreScene(1,true)
 step(310)
 off()
 const voice=players[0],begin=.310+128/48000
 assert.deepEqual(voice.node.commands.slice(-3),[['cancel',begin],['ramp',begin*.5,begin],['ramp',0,begin+.003]])
})

test('a settled gain gets an explicit anchor even on clocks with cancelAndHold',()=>{
 const {score,players,step,off}=adapter()
 score.scoreScene(1,true)
 step(1300)
 const {gain,commands}=players[0].node
 gain.cancelAndHoldAtTime=t=>commands.push(['hold',t])
 off()
 const begin=1.3+128/48000
 assert.deepEqual(commands.slice(-3),[['cancel',begin],['ramp',.39,begin],['ramp',0,begin+.003]])
})

for(const event of ['blur','resume','suspend','exit','stalled']){
 test(event+' retires both outgoing voices once and never revives either one',()=>{
   const {score,ac,players,window,step,off,timers}=adapter()
   score.scoreScene(1,true)
   step(1000)
   score.scoreScene(2,true)
   step(20)
   off()
   const pair=players.slice()
   assert.equal(pair.length,2)
   assert(pair.every(p=>!p.paused))
   if(event==='blur')score.scoreForeground(false)
   if(event==='resume')score.scoreScene(2,true)
   if(event==='exit')score.scoreScene(undefined,false)
   if(event==='stalled')step(100,0)
   if(event==='suspend'){
     ac.state='suspended'
     ac.dispatchEvent(new Event('statechange'))
   }
   assert(pair.every(p=>p.paused&&p.loads===1&&p.node.disconnected))
   window.dispatchEvent(new Event('online'))
   step(1500)
   assert(pair.every(p=>p.paused&&p.loads===1&&p.starts===1))
   assert.equal(players.filter(p=>!p.paused).length,event==='resume'?1:0)
   assert.equal(timers.size,0)
 })
}

test('hidden and direct players always stop synchronously',()=>{
 for(const hidden of [false,true]){
   const {score,players,document,step,timers,off}=adapter()
   if(!hidden)score.setScoreContext(undefined)
   score.scoreScene(1,true)
   step(1000)
   document.hidden=hidden
   off()
   assert.equal(players[0].paused,true)
   assert.equal(timers.size,0)
 }
})
