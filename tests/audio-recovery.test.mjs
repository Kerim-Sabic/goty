import assert from 'node:assert/strict'
import test from 'node:test'
import {getEventListeners} from 'node:events'
import {sustain,onAudioRetry} from '../src/audioRecovery.ts'

function listen(t){
 const w=new EventTarget()
 for(const [name,value] of Object.entries({window:w,document:{hidden:false},navigator:{onLine:true}})){
   const old=Object.getOwnPropertyDescriptor(globalThis,name)
   Object.defineProperty(globalThis,name,{configurable:true,value})
   t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name])
 }
 const hooks=()=>['online','pointerdown','keydown'].map(k=>getEventListeners(w,k).length)
 const fire=(name,repeat=false)=>w.dispatchEvent(Object.assign(new Event(name),{repeat}))
 return {hooks,fire}
}
const tick=()=>new Promise(done=>setImmediate(done))

test('three recovery edges share one attempt and cancellation detaches all three',t=>{
 const {fire,hooks}=listen(t)
 let tries=0
 const r=onAudioRetry(()=>tries++)
 r.arm();r.arm()
 assert.deepEqual(hooks(),[1,1,1])
 document.hidden=true;fire('online');document.hidden=false
 navigator.onLine=false;fire('pointerdown');navigator.onLine=true
 fire('keydown',true)
 assert.equal(tries,0)
 fire('online');fire('pointerdown');fire('keydown')
 assert.equal(tries,1)
 r.arm();r.cancel();fire('pointerdown')
 assert.equal(tries,1)
 assert.deepEqual(hooks(),[0,0,0])
})

test('reload a failed stream once, preserve buffered media on autoplay denial and ignore a late rejection',async t=>{
 const {fire,hooks}=listen(t)
 let plays=0,loads=0,deny
 const player={
   play(){plays++;return new Promise((_,reject)=>{deny=reject})},
   load(){loads++;this.error=null},pause(){}
 }
 const v=sustain(player,()=>true)
 v.start();v.start();deny();await tick()
 fire('pointerdown')
 assert.deepEqual([plays,loads],[2,0])
 player.error={code:4};player.onerror();deny();await tick()
 fire('online');fire('keydown')
 assert.deepEqual([plays,loads],[3,1])
 v.stop();deny();await tick();fire('keydown')
 assert.deepEqual([plays,loads],[3,1])
 assert.equal(player.onerror,null)
 assert.deepEqual(hooks(),[0,0,0])
})

test('only a verified rewind resumes a paused loop, never an interruption or a stopped scene',async t=>{
 listen(t)
 let starts=0,live=true
 const media={loop:true,duration:30,currentTime:0,paused:true,async play(){starts++},pause(){}}
 const voice=sustain(media,()=>live)
 voice.start();await tick()
 const advance=time=>{media.currentTime=time;media.ontimeupdate()}
 media.onpause();advance(2);media.onpause()
 assert.equal(starts,1)
 for(let i=0;i<3;i++){
   advance(29.2);advance(0);media.onpause();media.onpause();await tick()
 }
 assert.equal(starts,4)
 live=false;advance(29.9);advance(0);media.onpause()
 voice.stop()
 assert.equal(starts,4)
 assert.equal(media.onpause,null)
 assert.equal(media.ontimeupdate,null)
})
