// Studio V2: one offline page with the ruler study, the 90-day calculator and
// the review register, plus the CSV files behind them.
//
//   node tools/studio.mjs                  build into .cache/quality/claude/studio-v2
//   node tools/studio.mjs --out <folder>   build into another folder under .cache
//   node tools/studio.mjs --serve [port]   build, then serve it on this computer (default 8334)
//   node tools/studio.mjs --serve [port] --keep   serve the build that is already there
//
// It reads the repository and writes only inside .cache. See docs/studio/README.md.
import {createReadStream,existsSync,readFileSync} from 'node:fs'
import {mkdir,realpath,stat,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname,join,relative,resolve,sep} from 'node:path'
import {BASE,ROOT,buildRegister,bundleGame,liveGame,loadBundle,provenance,runStudy} from './studio-build.mjs'
import {REVIEW_FIELDS,registerRows,roundRows,summary,sweepRows,toCsv} from './studio-core.mjs'
import {buildPage} from './studio-page.mjs'

export const OUT=join(ROOT,'.cache','quality','claude','studio-v2')
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')

// Everything the build produces, in memory: file name to text.
// `study` may be passed in by a caller that has already run it on the real module.
export async function buildStudio({root=ROOT,out=OUT,now=new Date(),study=runStudy(liveGame)}={}){
 const game=bundleGame(root)

 // The page must reach the same totals with the packed module as Node does
 // with the real one. If it cannot, there is nothing honest to publish.
 if(JSON.stringify(runStudy(loadBundle(game)))!==JSON.stringify(study))throw Error('The packed scoring module does not reproduce scale.ts. Nothing was written.')
 const register=await buildRegister({root})
 const built=now.toISOString().slice(0,19)+'Z'
 const data={built,base:register.base,tree:register.tree,study,sources:provenance(root),
  register:{items:register.items,counts:register.counts,scanAgrees:register.scanAgrees},
  assets:relative(out,root).split(sep).join('/')+'/'}
 const html=buildPage({data,game,core:read('./studio-core.mjs'),ui:read('./studio-ui.mjs'),
  fonts:{Bricolage:readFileSync(join(root,'assets/fonts/Bricolage.ttf')),Onest:readFileSync(join(root,'assets/fonts/Onest.ttf'))}})
 const [a,b]=study.frozen,held=(i,ruler)=>summary(study.held,i,ruler,study.rounds)
 const figures=(i,ruler)=>{const s=held(i,ruler);return {spot:i,mean:Number(s.mean.toFixed(4)),share90:Number(s.share90.toFixed(2)),share100:Number(s.share100.toFixed(2))}}
 const digits=n=>String(n).padStart(2,'0')
 return {data,files:{
  'index.html':html,
  ['ruler-rounds-p'+digits(a)+'.csv']:toCsv(roundRows(liveGame,a)),
  'ruler-rounds-p50.csv':toCsv(roundRows(liveGame,50)),
  'ruler-sweep.csv':toCsv(sweepRows(study)),
  'review-register.csv':toCsv(registerRows(register.items,{},BASE)),
  // Machine checks live in their own file so they are never read as reviews.
  'review-diagnostics.csv':toCsv([['id','type','name','source','check','details'],...register.items.map(item=>[item.id,item.type,item.name,item.source,item.diag.state,item.diag.lines.join(' ')])]),
  'build.json':JSON.stringify({built,base:register.base,tree:register.tree,sources:data.sources,counts:register.counts,controlScanAgrees:register.scanAgrees,reviewFields:REVIEW_FIELDS,
   study:{rounds:study.rounds,frozen:{A:a,B:b},heldOut:{A_at_frozen:figures(a,0),B_at_A_frozen:figures(a,1),B_at_own_frozen:figures(b,1),A_at_middle:figures(50,0),B_at_middle:figures(50,1)}}},null,1)+'\n',
 }}
}

// Serves the page to this computer only. Two folders are readable and nothing
// else: the built files, and the game's own art and sound for the previews.
export function serveStudio({out=OUT,root=ROOT,port=8334}={}){
 const pages={'.html':'text/html;charset=UTF-8','.csv':'text/csv;charset=UTF-8','.json':'application/json'}
 const media={'.webp':'image/webp','.png':'image/png','.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4'}
 const mounts=[['/assets/',join(root,'assets'),media],['/',out,pages]]
 const server=createServer(async(request,response)=>{
  const send=code=>{response.writeHead(code,{'Cache-Control':'no-store'});response.end()}
  try{
   const here=server.address().port
   if(request.headers.host!=='127.0.0.1:'+here&&request.headers.host!=='localhost:'+here)return send(403)
   if(request.method!=='GET'&&request.method!=='HEAD')return send(405)
   const path=decodeURIComponent(new URL(request.url,'http://127.0.0.1').pathname)
   const [prefix,folder,types]=mounts.find(([prefix])=>path.startsWith(prefix))
   // The real path, after links and ".." are resolved, has to stay in its folder.
   const file=await realpath(resolve(folder,path.slice(prefix.length)||'index.html')),type=types[extname(file).toLowerCase()]
   if(!file.startsWith(await realpath(folder)+sep)||!type||!(await stat(file)).isFile())return send(404)
   response.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
   if(request.method==='HEAD')return response.end()
   createReadStream(file).on('error',()=>response.destroy()).pipe(response)
  }catch{if(!response.headersSent)send(404);else response.destroy()}
 })
 return new Promise((ready,failed)=>{
  server.once('error',error=>failed(error.code==='EADDRINUSE'?Error('Port '+port+' is already in use. Stop the other server or choose another port.'):error))
  server.listen(port,'127.0.0.1',()=>ready(server))
 })
}

if(import.meta.main){
 const args=process.argv.slice(2),at=name=>args.indexOf(name)
 const out=at('--out')>=0?resolve(args[at('--out')+1]??''):OUT
 const cache=join(ROOT,'.cache')+sep
 if(!out.startsWith(cache)||(out+sep).startsWith(join(cache,'studio')+sep))throw Error('Choose an output folder inside .cache, and not .cache/studio.')
 const port=at('--serve')>=0?Number(args[at('--serve')+1]??8334)||8334:0
 if(port&&(!Number.isSafeInteger(port)||port<1024||port>65535))throw Error('Choose a port between 1024 and 65535.')
 if(at('--keep')>=0){
  if(!port||!existsSync(join(out,'index.html')))throw Error('--keep serves a build that already exists. Use it with --serve, after a build into '+out+'.')
  console.log('Serving the build already in '+out)
 }else{
  const {files,data}=await buildStudio({out})
  await mkdir(out,{recursive:true})
  for(const [name,text] of Object.entries(files))await writeFile(join(out,name),text)
  const {study}=data,[a,b]=study.frozen,line=(i,ruler)=>{const s=summary(study.held,i,ruler,study.rounds);return s.mean.toFixed(4)+' average, '+s.share90.toFixed(2)+'% at 90+, '+s.share100.toFixed(2)+'% at 100'}
  console.log('Studio V2 written to '+out)
  for(const [name,text] of Object.entries(files))console.log('  '+name.padEnd(24)+Buffer.byteLength(text).toLocaleString('en-US').padStart(11)+' bytes')
  console.log('Held-out rounds (seeds 10,001–20,000), spot frozen on seeds 1–10,000:')
  console.log('  A at '+a+'%: '+line(a,0))
  console.log('  B at '+a+'%: '+line(a,1))
  console.log('  B at its own best, '+b+'%: '+line(b,1))
  console.log('  Middle, 50%: A '+line(50,0)+' · B '+line(50,1))
  console.log('Register: '+Object.entries(data.register.counts).map(([type,n])=>n+' '+type.toLowerCase()).join(', ')+' = '+data.register.items.length+' entries, all Unreviewed.')
 }
 if(port){
  const server=await serveStudio({out,port})
  console.log('Open http://127.0.0.1:'+server.address().port+'/ on this computer. Stop with Ctrl+C.')
 }
}
