// Single-machine multiplayer playtest. Each browser profile gets a different seat.
// Usage: node tools/host.mjs dist 8150
import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {stat,readFile,realpath} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {coding,encoded,staticPolicy,fileTag,notModified} from './webTransfer.mjs'
import {resolve,sep,extname} from 'node:path'
import {readScaleSchedule} from '../packages/game-core/scaleRevision.ts'
import {createRooms} from '../server/rooms.ts'
import {createCrossings} from '../server/crossing.ts'
import {createGifts} from '../server/gifts.ts'
import {createLocal} from '../server/local.ts'

const root=await realpath(resolve(process.argv[2]||'dist'))
const auto=process.argv[3]==='auto'
let port=auto?8150:Number(process.argv[3]||8150)
if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('Invalid port')
const scaleSchedule=readScaleSchedule(process.env)
const local=createLocal({scaleSchedule}),rooms=createRooms({looks:local.looks,scaleSchedule}),gifts=createGifts({local}),crossings=createCrossings({local})
let origin='http://127.0.0.1:'+port
const types={'.webp':'image/webp','.ico':'image/x-icon','.html':'text/html;charset=UTF-8','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.mp3':'audio/mpeg','.wav':'audio/wav','.wasm':'application/wasm','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2'}
let cookie='witlands_play_'+port
const people=new Set()
const template=(await readFile(resolve(root,'index.html'),'utf8')).replace('<head>','<head><meta name="witlands-local" content="in-memory">')
// Reuse the renderer across visits while its bytes match this export.
// Keep serving the plain URL to older HTML and custom test entries.
const renderer='/canvaskit.wasm'
async function rendererVersion(){
  if(!template.includes("fetch('/canvaskit.wasm')"))return
  const file=await realpath(resolve(root,'.'+renderer))
  if(!file.startsWith(root+sep))throw Error('Renderer outside export')
  return (await fileTag(file,await stat(file),'identity')).slice(1,-1)
}
const version=await rendererVersion().catch(()=>undefined)
const index=version?template.replace('<head>','<head><meta name="witlands-renderer" content="'+version+'">'):template
const server=createServer(async(req,res)=>{
 const send=(n,s='')=>{res.writeHead(n);res.end(s)}
 try{
   if(req.headers.host!=='127.0.0.1:'+port)return send(403)
   const url=new URL(req.url,origin)
   if(url.origin!==origin)return send(403)
   const path=decodeURIComponent(url.pathname)
   res.setHeader('Cache-Control','no-store')
   if(path==='/_play'||path==='/_rooms'||path==='/_gifts'||path==='/_crossings'){
     if(req.method!=='POST'||req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))return send(403)
     const uid=req.headers.cookie?.split(/; */).find(x=>x.startsWith(cookie+'='))?.split('=')[1]
     if(!people.has(uid))return send(401)
     let message='',length=0
     req.setEncoding('utf8')
     for await(const chunk of req){
       length+=Buffer.byteLength(chunk)
       if(length>262144)return send(413)
       message+=chunk
     }
     res.setHeader('Content-Type','application/json')
     if(path==='/_crossings')return send(200,JSON.stringify(await crossings.call(uid,JSON.parse(message))))
     if(path==='/_gifts')return send(200,JSON.stringify(await gifts.call(uid,JSON.parse(message))))
     if(path==='/_rooms')return send(200,JSON.stringify(await rooms.call(uid,JSON.parse(message))))
     const r=await local.call(uid,JSON.parse(message))
     return send(r.status,JSON.stringify(r.body))
   }
   if(req.method!=='GET'&&req.method!=='HEAD')return send(405)
   if(path==='/'||path==='/index.html'){
     const existing=req.headers.cookie?.split(/; */).find(x=>x.startsWith(cookie+'='))?.split('=')[1]
     if(!people.has(existing)){
       const id=randomUUID()
       people.add(id)
       res.setHeader('Set-Cookie',cookie+'='+id+'; Path=/; HttpOnly; SameSite=Strict')
     }
     res.setHeader('Content-Type',types['.html'])
     return send(200,index)
   }
   const file=await realpath(resolve(root,'.'+path))
   const mime=types[extname(file)]
   if(!file.startsWith(root+sep)||!mime)return send(404)
   const info=await stat(file)
   if(!info.isFile())return send(404)
   res.setHeader('Content-Type',mime)
   const compressible=['.js','.wasm','.ttf'].includes(extname(file))
   if(compressible)res.setHeader('Vary','Accept-Encoding')
   const accepted=compressible?coding(req.headers['accept-encoding']):'identity'
   if(accepted==='none')return send(406)
   let range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
   if(range&&req.headers['if-range']&&req.headers['if-range']!==await fileTag(file,info,'identity'))range=null
   const method=range?'identity':accepted
   const tag=await fileTag(file,info,method)
   res.setHeader('ETag',tag)
   res.setHeader('Cache-Control',staticPolicy(path))
   if(notModified(req.headers['if-none-match'],tag))return send(304)
   if(method!=='identity'){
     const compressed=await encoded(file,info,method)
     res.setHeader('Content-Encoding',method)
     res.setHeader('Content-Length',compressed.length)
     return send(200,req.method==='HEAD'?'':compressed)
   }
   res.setHeader('Accept-Ranges','bytes')
   const start=range?Number(range[1]):0,end=range?.[2]?Math.min(info.size-1,Number(range[2])):info.size-1
   if(range&&start>end){
     res.setHeader('Content-Range','bytes */'+info.size)
     res.setHeader('Cache-Control','no-store')
     return send(416)
   }
   res.setHeader('Content-Length',end+1-start)
   if(range)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+info.size)
   res.writeHead(range?206:200)
   if(req.method==='HEAD'||!info.size)return res.end()
   createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res)
 }catch(e){if(!res.headersSent)send(e?.code==='ENOENT'?404:400);else res.destroy()}
})
// The portable launcher can coexist with another build. Explicit ports used
// by test automation still fail on a collision instead of testing a stale app.
server.once('listening',()=>console.log('Local multiplayer · in memory\nOpen '+origin+'/ in a browser on this computer.'))
server.on('error',error=>{
 if(!auto||error.code!=='EADDRINUSE'||port>=8169)throw error
 port++
 origin='http://127.0.0.1:'+port
 cookie='witlands_play_'+port
 server.listen(port,'127.0.0.1')
})
server.listen(port,'127.0.0.1')
