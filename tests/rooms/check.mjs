// node tests/rooms/check.mjs [--webkit] with Metro on localhost:8137.
// Browser-only request routing, no server, auth, purchase or application storage calls.
import {chromium,webkit} from 'playwright'
import {createRooms} from '../../server/rooms.ts'
import assert from 'node:assert/strict'

const safari=process.argv.includes('--webkit')
const browser=await (safari?webkit:chromium).launch()
const api=createRooms(),errors=[]
const link='http://localhost:8137'
async function open(user,w,locale,code=''){
 const page=await browser.newPage({viewport:{width:w,height:w===320?568:844},locale,reducedMotion:'reduce',colorScheme:w===320?'dark':'light'})
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(14000)
 await page.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==link)return r.abort()
  if(url.pathname==='/_rooms')return r.fulfill({json:await api.call(user,r.request().postDataJSON())})
  if(url.pathname==='/room-story'){
   const html=(await(await page.request.get(link)).text()).replace('<head>','<head><meta name="witlands-local" content="fixture">')
   return r.fulfill({contentType:'text/html',body:html.replace('/index.ts.bundle','/tests/rooms/story.tsx.bundle')})
  }
  return r.continue()
 })
 await page.goto(link+'/room-story?large&locale='+locale+'&room='+code)
 await page.getByTestId('room-create').waitFor()
 return page
}
const click=(p,id)=>p.getByTestId('room-'+id).click()
async function capture(p,name){
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(x=>x.decode().catch(()=>{})))})
 const clipped=await p.evaluate(()=>[...document.querySelectorAll('input,div')].filter(x=>!x.children.length&&
  (x.textContent||x.value)&&(x.getBoundingClientRect().left<-.5||x.getBoundingClientRect().right>innerWidth+.5||x.clientWidth+1<x.scrollWidth)).map(x=>x.textContent||x.value))
 if(!safari)await p.screenshot({path:'design-log/rooms/'+name+'.png'})
 assert.deepEqual(clipped,[],name)
}
try{
 const a=await open('host',390,'en')
 await capture(a,'create')
 await click(a,'cap-20');await click(a,'create');await a.getByTestId('room-plus').waitFor()
 await click(a,'cap-5');await click(a,'create')
 const code=await a.getByTestId('room-code').innerText()
 const b=await open('guest',320,'sr',code)
 await capture(b,'join')
 await click(b,'join')
 await b.getByTestId('room-code').waitFor()
 await a.getByText('Mage 2',{exact:true}).waitFor()
 await capture(a,'lobby')
 await click(a,'start')
 await Promise.all([click(a,'play'),click(b,'play')])
 await Promise.all([a.getByTestId('drop').waitFor(),b.getByTestId('drop').waitFor()])
 assert.equal(await a.getByTestId('guess').innerText(),await b.getByTestId('guess').innerText())
 await a.getByTestId('drop').click()
 await a.getByTestId('room-score-1').waitFor()
 await b.getByTestId('drop').click()
 await b.getByTestId('room-score-2').waitFor()
 await a.getByTestId('room-score-2').waitFor()
 await capture(a,'final')
 await capture(b,'compact')
 await click(a,'back')
 assert.equal(await a.getByTestId('exit').innerText(),'Play')
 for(const locale of ['bs','hr']){
  const c=await open('guest',320,locale)
  await click(c,'recent-'+code)
  await c.getByTestId('room-score-2').waitFor()
  assert.equal(await c.getByTestId('room-play').count(),0)
 }
 assert.deepEqual(errors,[])
 console.log('PASS',safari?'WebKit':'Chromium','4 locales, 2 seats, Plus refused, shared puzzle, scores, reconnect and back')
}finally{if(errors.length)console.log(errors);await browser.close()}
