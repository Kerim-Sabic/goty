// Check the encoded presentation clock with one isolated local player.
// Audio is decoded separately in deliver.py. Keep computer speakers idle.
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {stat,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {resolve,join} from 'node:path'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const [folder,evidence,...files]=process.argv.slice(2)
assert.ok(files.length&&files.every(f=>/^B\d\d-(6|15|30|45|60)-(W|V|S|F)\.mp4$/.test(f)))
await mkdir(evidence,{recursive:true})
const sources=new Map()
for(const f of files){
 const file=resolve(folder,f)
 const hash=createHash('sha256')
 for await(const chunk of createReadStream(file))hash.update(chunk)
 sources.set('/'+f,{file,length:(await stat(file)).size,digest:hash.digest('hex')})
}
const server=createServer((req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);res.end();return}
 const src=sources.get(req.url)
 if(req.url==='/'){
  res.writeHead(200,{'Content-Type':'text/html'})
  res.end('<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:black}video{width:100vw;height:100vh;object-fit:contain}</style><video playsinline muted></video>')
  return
 }
 if(!src){res.writeHead(404);res.end();return}
 const match=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
 const start=match?Number(match[1]):0
 const end=Math.min(src.length-1,match?.[2]?Number(match[2]):src.length-1)
 if(start<0||start>end){res.writeHead(416);res.end();return}
 res.writeHead(match?206:200,{'Accept-Ranges':'bytes','Content-Type':'video/mp4','Content-Length':end-start+1,
     ...(match?{'Content-Range':'bytes '+start+'-'+end+'/'+src.length}:{})})
 const stream=createReadStream(src.file,{start,end})
 res.once('close',()=>stream.destroy())
 stream.pipe(res)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
let browser
try{
 browser=await chromium.launch({args:['--disable-background-networking','--disable-background-timer-throttling']})
 let fails=0
 for(const file of files){
  const [,seconds,gate]=file.replace('.mp4','').split('-')
  for(const rate of [1,.5,.25]){
   const width=rate===1?(gate==='W'?1920:1080):360
   const height=Math.round(width*({W:9/16,V:16/9,F:1.25,S:1})[gate])
   const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'})
   await page.goto('http://127.0.0.1:'+server.address().port+'/')
   const result=await page.evaluate(async({file,rate,seconds})=>{
    const player=document.querySelector('video')
    const frames=[],stalls=[]
    const playing=new Promise((ok,fail)=>{
     const watch=setTimeout(()=>fail(Error('Playback exceeded time allowance')),seconds*1000/rate+20000)
     player.onended=()=>{clearTimeout(watch);ok()}
     player.onerror=()=>fail(Error('Decode '+player.error?.code))
    })
    function seen(now,m){
     frames.push([m.mediaTime,m.presentedFrames,now])
     player.requestVideoFrameCallback(seen)
    }
    player.requestVideoFrameCallback(seen)
    player.src='/'+file
    player.muted=true
    player.playbackRate=rate
    player.onwaiting=()=>stalls.push(player.currentTime)
    await player.play()
    await playing
    const q=player.getVideoPlaybackQuality()
    return {duration:player.duration,total:q.totalVideoFrames,dropped:q.droppedVideoFrames,frames,stalls}
   },{file,rate,seconds:Number(seconds)})
   await page.close()
   const timestamps=new Set(result.frames.map(([sec])=>Math.round(sec*24)))
   const ok=result.total===seconds*24&&result.duration===Number(seconds)&&result.dropped===0
   if(!ok)fails++
   await writeFile(join(evidence,file+'-'+rate+'.json'),JSON.stringify({file,sha256:sources.get('/'+file).digest,
    rate,width,height,ok,callbacks:timestamps.size,...result})+'\n',{flag:'wx'})
   console.log(file,rate,'frames',result.total,'dropped',result.dropped,'timestamps',timestamps.size,'waits after start',result.stalls.filter(t=>t>0).length)
  }
 }
 if(fails)process.exitCode=1
}finally{
 if(browser)await browser.close()
 server.close()
}
