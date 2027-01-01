import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as curve from '../src/scoreEnvelope.ts'
import * as recovery from '../src/audioRecovery.ts'

const {scoreEnvelope:plan,gainAt:at,scheduleScore}=curve
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' differs from '+b)

test('opening, normal, soft and retirement preserve the original gain slopes',()=>{
  const entry=plan(10,0,false,false,0,false)
  near(at(entry,10.032),.016)
  near(at(entry,10.78),.39)
  near(at(plan(0,0,true,false,0,false),.032),.095)
  const soft=plan(0,.39,false,true,0,false)
  near(at(soft,.032),.39-.055)
  near(at(soft,.2),.225)
  const tail=plan(1,.39,false,false,.38,true)
  near(at(tail,1.032),.39-.085)
  near(at(tail,1.15),0)
  near(at(tail,3),0)
})

test('one command schedules the complete duck and release, and later accents extend the hold',()=>{
  const first=plan(3,.39,false,false,.38,false)
  const commands=[]
  scheduleScore({
    cancelScheduledValues:t=>commands.push(['clear',t]),
    setValueAtTime:(v,t)=>commands.push(['set',v,t]),
    linearRampToValueAtTime:(v,t)=>commands.push(['line',v,t])
  },first)
  assert.deepEqual(commands.map(c=>c[0]),['clear','set','line','line','line'])
  near(commands.at(-2)[2],3.38)
  near(commands.at(-1)[2],3.6998)
  near(at(first,3.25),.39*.59)
  const second=plan(3.31,at(first,3.31),false,false,.38,false)
  near(at(second,3.69),.39*.59)
  near(at(second,4.01),.39)
  const quiet=plan(3.5,at(second,3.5),false,true,.19,false)
  near(at(quiet,3.69),.225*.59)
  near(at(quiet,4),.225)
})

test('retargeting during an attack is continuous and never overshoots',()=>{
  for(const opening of [false,true])for(const quiet of [false,true]){
    let c=plan(0,0,opening,quiet,0,false)
    for(let i=0;i<110;i++){
      const now=(i+1)*.017,from=at(c,now)
      c=plan(now,from,opening,quiet,i%5?.38:0,i%11===0)
      near(at(c,now),from)
      assert(c.every(({level,at},j)=>level>=0&&level<=(quiet?.225:.39)&&(!j||at>c[j-1].at)))
      assert(c.length<=4)
    }
  }
})

// Drive the real score adapter with a controlled Expo player and late callbacks.
// No device, decoder or wall-clock sleep is required.
const src=readFileSync(new URL('../src/score.ts',import.meta.url),'utf8')
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
function native(){
  let now=0
  const players=[],jobs=new Map()
  function createAudioPlayer(name){
    const p={name,playing:false,removed:false,currentTime:0,
      addListener(_,call){this.notify=call;return {remove:()=>{this.notify=undefined}}},
      play(){this.playing=true},pause(){this.playing=false},
      remove(){assert(!this.removed);this.removed=true},
      async seekTo(t){this.currentTime=t}}
    players.push(p)
    return p
  }
  const modules={'react-native':{Platform:{OS:'ios'}},'expo-audio':{createAudioPlayer},'expo-asset':{},
    './scoreEnvelope':curve,'./audioRecovery':recovery}
  const timer=(f,ms)=>{jobs.set(f,now+ms);return f}
  const elapse=ms=>{
    now+=ms
    for(const [cb,due] of [...jobs])if(due<=now&&jobs.delete(cb))cb()
  }
  const clock={now:()=>now},api={}
  const require=id=>id.endsWith('.mp3')?id:modules[id]
  new Function('require','exports','performance','Date','setTimeout','clearTimeout',js)(require,api,clock,clock,timer,f=>jobs.delete(f))
  return {api,elapse,players,jobs,live:()=>players.filter(p=>p.playing)}
}

test('late native callbacks catch up once, recover a fading stream and cancel on mute',()=>{
  const {api,elapse,players,jobs,live}=native()
  api.scoreScene(1,true)
  elapse(600)
  near(players[0].volume,.3)
  api.scoreScene(2,true)
  elapse(42)
  api.scoreScene(1,true)
  elapse(830)
  assert.equal(players.length,2)
  assert.deepEqual(live(),[players[0]])
  near(players[0].volume,.39)
  api.lowerScore()
  elapse(530)
  near(players[0].volume,.39*.59+.15*.5)
  api.scoreScene(1,false)
  elapse(3000)
  assert.deepEqual(live(),[])
  assert.equal(jobs.size,0)
})

test('foreground resumes position once, while opening and natural rests do not restart early',()=>{
  const {api,elapse,players,jobs,live}=native()
  api.scoreScene(api.OPENING,true)
  elapse(210)
  api.finishOpening()
  elapse(240)
  api.scoreScene(api.OPENING,true)
  assert.deepEqual(live(),[])
  api.scoreScene(0,true)
  const stream=players.at(-1)
  stream.currentTime=4.25
  api.scoreForeground(false)
  api.scoreForeground(false)
  elapse(190)
  api.scoreForeground(true)
  api.scoreForeground(true)
  const current=players.at(-1)
  current.notify({isLoaded:true,duration:27})
  near(current.currentTime,4.25)
  assert.deepEqual(live(),[current])
  current.notify({didJustFinish:true})
  assert.equal(jobs.size,1)
  elapse(47999)
  assert.deepEqual(live(),[])
  elapse(1)
  assert.equal(live().length,1)
  assert.equal(players.length,4)
  api.scoreScene(undefined,false)
  assert.equal(jobs.size,0)
})

test('arrival, existing Petalreach phrase and festival keep independent clocks',()=>{
  const {api,players,live,elapse,jobs}=native()
  const song=()=>live().map(p=>p.name.split('/').at(-1))
  api.scoreScene(1,true)
  elapse(1300)
  const arrival=players[0]
  assert.deepEqual(song(),['highwater.mp3'])
  arrival.currentTime=39.2
  api.scoreScene(api.FESTIVAL,true)
  elapse(900)
  assert.deepEqual(song(),['pocketbell.mp3'])
  players.at(-1).currentTime=10.1
  api.scoreScene(1,true,false,false)
  elapse(900)
  const answer=players.at(-1)
  answer.notify({isLoaded:true,duration:104.14})
  assert.deepEqual(song(),['highwater.mp3'])
  near(answer.currentTime,39.2)
  answer.notify({didJustFinish:true})
  assert.deepEqual(song(),[])
  elapse(29000)
  api.scoreScene(api.FESTIVAL,true)
  const festival=players.at(-1)
  festival.notify({isLoaded:true,duration:83.4})
  near(festival.currentTime,10.1)
  elapse(800)
  api.scoreScene(1,true)
  elapse(18199)
  assert.deepEqual(song(),[])
  elapse(1)
  assert.deepEqual(song(),['petalreach.mp3'])
  const small=players.at(-1)
  small.notify({isLoaded:true,duration:31.6})
  near(small.currentTime,0)
  small.notify({didJustFinish:true})
  api.scoreScene(1,false)
  elapse(48001)
  assert.deepEqual(song(),[])
  assert.equal(jobs.size,0)
  api.scoreScene(1,true)
  assert.deepEqual(song(),['highwater.mp3'])
})

test('a returning player can open with the short theme and finish it during a transition',()=>{
  const {api,elapse,players,live}=native()
  api.scoreScene(1,true,false,false)
  elapse(2000)
  const short=players.at(-1)
  assert.match(short.name,/petalreach\.mp3$/)
  api.scoreScene(api.FESTIVAL,true)
  short.notify({didJustFinish:true})
  elapse(2000)
  assert.equal(live().length,1)
  assert.match(live()[0].name,/pocketbell\.mp3$/)
  api.scoreScene(1,true,false,false)
  elapse(45999)
  assert.deepEqual(live(),[])
  elapse(1)
  assert.match(live()[0].name,/highwater\.mp3$/)
})

test('Cloudbreak and Petalreach remember independent positions and natural rests',()=>{
  const {api,players,live,elapse}=native()
  const current=()=>live().map(p=>p.name.split('/').at(-1))
  api.scoreScene(0,true)
  elapse(900)
  assert.deepEqual(current(),['skypost.mp3'])
  players[0].currentTime=21.1
  api.scoreScene(1,true,false,false)
  elapse(900)
  assert.deepEqual(current(),['petalreach.mp3'])
  players.at(-1).currentTime=9.4
  api.scoreScene(0,true,false,false)
  elapse(900)
  players.at(-1).notify({isLoaded:true,duration:120.56})
  assert.deepEqual(current(),['skypost.mp3'])
  near(players.at(-1).currentTime,21.1)
  players.at(-1).notify({didJustFinish:true})
  api.scoreScene(1,true)
  elapse(10000)
  players.at(-1).notify({isLoaded:true,duration:31.6})
  assert.deepEqual(current(),['petalreach.mp3'])
  near(players.at(-1).currentTime,9.4)
  api.scoreScene(0,true)
  elapse(37999)
  assert.deepEqual(current(),[])
  elapse(1)
  assert.deepEqual(current(),['cloudbreak.mp3'])
})

test('Meridian can start short, rest across a Cloudbreak visit and resume its long arrangement',()=>{
  const {api,players,live,elapse}=native()
  const songs=()=>live().map(p=>p.name.split('/').at(-1))
  api.scoreScene(0,true)
  elapse(900)
  assert.deepEqual(songs(),['skypost.mp3'])
  players.at(-1).currentTime=73.2
  api.scoreScene(2,true,false,false)
  elapse(900)
  assert.deepEqual(songs(),['meridian.mp3'])
  players.at(-1).notify({didJustFinish:true})
  api.scoreScene(0,true,false,false)
  elapse(14000)
  assert.deepEqual(songs(),['skypost.mp3'])
  players.at(-1).notify({isLoaded:true,duration:120.56})
  near(players.at(-1).currentTime,73.2)
  api.scoreScene(2,true,false,false)
  elapse(33999)
  assert.deepEqual(songs(),[])
  elapse(1)
  assert.deepEqual(songs(),['watchmaker.mp3'])
  const watchmaker=players.at(-1)
  watchmaker.notify({isLoaded:true,duration:124.35})
  near(watchmaker.currentTime,0)
  elapse(900)
  watchmaker.currentTime=59.75
  api.scoreScene(undefined,true)
  elapse(1000)
  assert.deepEqual(songs(),[])
  api.scoreScene(2,true,false,false)
  elapse(900)
  assert.deepEqual(songs(),['watchmaker.mp3'])
  players.at(-1).notify({isLoaded:true,duration:124.35})
  near(players.at(-1).currentTime,59.75)
  players.at(-1).notify({didJustFinish:true})
  elapse(48000)
  assert.deepEqual(songs(),['meridian.mp3'])
})
