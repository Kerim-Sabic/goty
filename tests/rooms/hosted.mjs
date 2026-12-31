// Usage: node tests/rooms/hosted.mjs http://127.0.0.1:8158/
import {webkit} from 'playwright'
import assert from 'node:assert/strict'
const root=process.argv[2]
assert.match(root,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const browser=await webkit.launch()
const errors=[],scores=[]
const click=(p,id)=>p.getByTestId(id).click()
const enter=async(width,locale,query)=>{
 const page=await browser.newPage({viewport:{width,height:width===320?568:844},locale,reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message.slice(0,160)))
 page.setDefaultTimeout(16000)
 await page.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort())
 page.on('response',async r=>{
  if(r.url()!==root+'_rooms')return
  if(r.request().postDataJSON().op==='finish'){
   const {room}=await r.json()
   if(room)scores.push(room.standings.find(s=>s.seat===room.me))
  }
 })
 await page.goto(root+query)
 return page
}
async function snap(p,name){
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
 await p.screenshot({path:'design-log/rooms/hosted-'+name+'.png'})
}
try{
 const a=await enter(390,'en-US','?large=1')
 await click(a,'drop')
 await a.getByTestId('map').waitFor()
 await a.getByRole('button',{name:'Play',exact:true}).click()
 await click(a,'pick-scale')
 await click(a,'play-room')
 await click(a,'room-create')
 const code=await a.getByTestId('room-code').innerText()
 assert.match(code,/^[A-Z2-9]{8}$/)
 const b=await enter(320,'sr-RS','?room='+code+'&large=1')
 assert.equal(await b.getByTestId('room-code-input').inputValue(),code)
 await click(b,'room-join')
 await b.getByTestId('room-code').waitFor()
 await a.getByText('Mage 2',{exact:true}).waitFor()
 await snap(a,'lobby')
 await click(a,'room-start')
 await Promise.all([a,b].map(async p=>{
  await click(p,'room-play')
  await p.getByTestId('guess').waitFor()
 }))
 assert.equal(await a.getByTestId('guess').innerText(),await b.getByTestId('guess').innerText())
 await click(a,'drop')
 await a.getByTestId('room-score-1').waitFor()
 await click(b,'drop')
 await b.getByTestId('room-score-2').waitFor()
 await a.getByTestId('room-score-2').waitFor()
 await snap(b,'compact')
 await snap(a,'result')
 assert.equal(scores.length,2)
 assert.equal(scores[0].score,scores[1].score)
 assert.notEqual(scores[0].seat,scores[1].seat)
 await b.reload()
 await click(b,'room-join')
 await b.getByTestId('room-score-2').waitFor()
 assert.equal(await b.getByTestId('room-play').count(),0)
 await click(a,'room-back')
 await a.getByTestId('play-room').waitFor()
 assert.deepEqual(errors,[])
 console.log('WebKit: two independent cookies, inbound code, same puzzle, server standings, reconnect, back passed',scores)
}finally{if(errors.length)console.log(errors);await browser.close()}
