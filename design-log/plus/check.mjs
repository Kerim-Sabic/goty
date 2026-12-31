// Run from the repo root against local Metro. Only the private entry uses fixture data.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
const safari=process.argv.includes('--webkit')
const browser=await (safari?webkit:chromium).launch({headless:true})
const errors=[]
async function story(locale,width,height,day='2027-02-10'){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 p.setDefaultTimeout(17000)
 p.on('pageerror',e=>{console.log(e.message.slice(0,200));errors.push(e.message)})
 await p.clock.setFixedTime(new Date(day+'T12:00:00Z'))
 await p.route('**/private-plus*',async r=>{
 const html=await (await p.request.get('http://localhost:8137/')).text()
 await r.fulfill({contentType:'text/html',body:html.replace('/index.ts.bundle','/design-log/plus/story.tsx.bundle')})
 })
 await p.goto('http://localhost:8137/private-plus?large&locale='+locale)
 await p.getByTestId('plus').waitFor()
 await p.evaluate(()=>document.fonts.ready)
 return p
}
async function shot(p,name){
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
 if(!safari)await p.screenshot({path:'design-log/plus/'+name+'.png'})
}
const click=(p,key)=>p.getByTestId('plus-'+key).click()
async function guest(width,height){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 p.on('pageerror',e=>{console.log(e.message.slice(0,200));errors.push(e.message)})
 p.setDefaultTimeout(12000)
 await p.goto('http://localhost:8137/?large=1')
 await p.getByTestId('drop').click()
 await p.getByTestId('map').waitFor()
 await p.getByRole('button',{name:'Hero',exact:true}).click()
 await p.getByTestId('plus').click()
 await p.getByTestId('plus-benefits').waitFor()
 assert.equal(await p.getByTestId('plus-tab-0').count(),0)
 return p
}
async function checkGuest(w,h){
 const p=await guest(w,h)
 const box=await p.getByTestId('plus-action').boundingBox()
 assert.ok(box&&box.y+box.height<=h,'shop link visible')
 await shot(p,w===390?'guest':'guest-small')
 await click(p,'action')
 await p.getByText('Shop',{exact:true}).first().waitFor()
 console.log(w,'guest CTA', (await p.locator('body').innerText()).slice(0,100))
 await p.close()
}
async function checkPaid(locale,w,h){
 const p=await story(locale,w,h)
 const bounds=async()=>{
  await p.evaluate(()=>document.fonts.ready)
  const overflow=await p.evaluate(()=>[...document.querySelectorAll('div')].filter(d=>d.childElementCount===0&&d.textContent&&
   (d.scrollWidth>d.clientWidth+1||d.getBoundingClientRect().right>innerWidth+.5||d.getBoundingClientRect().left<-.5)).map(d=>d.textContent))
  assert.deepEqual(overflow,[])
 }
 await bounds()
 const data=async()=>await p.locator('body').innerText()
 assert.match(await data(),/2027/)
 assert.equal(await p.getByTestId('plus-day-2027-02-10').count(),0)
 if(locale==='en')await shot(p,'archive')
 if(locale==='hr')await p.getByRole('button',{name:'Prethodni mjesec'}).click()
 if(locale==='en'){
  await click(p,'games')
  await p.getByText('Top That',{exact:true}).click()
  await click(p,'games')
  await p.getByText('Nobody Said That',{exact:true}).click()
 }
 await click(p,'tab-1')
 await bounds()
 if(locale==='en')await shot(p,'stats')
 assert.match(await data(),/\+50/)
 await click(p,'score-0')
 assert.match(await data(),/0\/100/)
 await click(p,'tab-2')
 await click(p,'mark-2')
 await click(p,'ink-2')
 await bounds()
 if(locale==='sr'||locale==='en')await shot(p,locale==='sr'?'tiny':'emblem')
 assert.equal(await p.getByTestId('plus-mark-4').count(),0)
 assert.equal(await p.getByTestId('plus-ink-4').count(),0)
 await click(p,'action')
 assert.equal(await p.getByTestId('plus-action').getAttribute('aria-disabled'),'true')
 await click(p,'tab-0')
 if(locale==='en'){
  await p.getByRole('button',{name:'Next game'}).click()
  await p.getByText('Lockpick',{exact:true}).waitFor()
  await click(p,'tab-1')
  assert.match(await data(),/Finish a round/)
  await click(p,'tab-0')
  await p.getByRole('button',{name:'Previous month'}).click()
  await p.getByRole('button',{name:'Previous month'}).click()
  await click(p,'day-2026-12-31')
  assert.equal(await p.getByTestId('route').innerText(),'lockpick/2026-12-31')
 }
 console.log(locale,w,'archive stats emblem passed')
 await p.close()
}
try{
 await Promise.all([checkGuest(390,844),checkGuest(320,568)])
 await Promise.all([checkPaid('en',390,844),checkPaid('sr',320,568),checkPaid('bs',390,844),checkPaid('hr',320,568)])
 const launch=await story('en',320,568,'2026-12-31')
 await launch.getByText(/1 January 2027/).waitFor()
 assert.equal(errors.length,0)
 console.log('Launch empty state passed, no uncaught errors')
}finally{await browser.close()}
