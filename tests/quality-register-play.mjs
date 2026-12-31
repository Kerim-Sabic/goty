import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {ROOT} from '../tools/studio-build.mjs'
import {parseCsv,unguardCell} from '../tools/studio-core.mjs'
import {writeLive} from '../tools/quality-register.mjs'

const {out,rows}=await writeLive()
const home=pathToFileURL(join(out,'live-register.html')).href
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 const folder=join(out,engine.name())
 mkdirSync(folder,{recursive:true})
 try{
  const p=await b.newPage({viewport:{width:1280,height:860}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route(/^https?:/,r=>{errors.push('Unexpected request');return r.abort()})
  p.setDefaultTimeout(5000)
  const get=id=>p.locator('#'+id)
  await p.goto(home)
  await get('list').locator('button').first().waitFor()
  assert.match(await get('checks').innerText(),/Recorded checks/)
  assert.ok(await get('detail').getByText('Physical device').count())
  await p.screenshot({path:join(folder,'checks.png')})
  await get('inventory').click()
  await get('next').click()
  assert.match(await get('count').textContent(),/^29–56/)
  await get('prev').click()
  await get('family').selectOption('sunken-crown')
  await get('kind').selectOption('Look')
  assert.equal(await get('count').innerText(),'1–8 of 8')
  const key=await get('list').locator('button').first().getAttribute('data-key')
  const notes='=1+1, "review"\nМера на екрану · <img src=x>'
  await get('edit-notes').fill(notes)
  await get('edit-a11y').fill('Pending handset check')
  await get('q').fill('nothing matches this phrase')
  assert.match(await get('count').innerText(),/of 0/)
  const received=p.waitForEvent('download')
  await get('dl').click()
  const csv=join(folder,'edited.csv')
  await (await received).saveAs(csv)
  const [headers,...items]=parseCsv(readFileSync(csv,'utf8'))
  assert.equal(items.length,rows)
  const row=items.find(r=>r[0]===key)
  assert.match(row[headers.indexOf('notes')],/^'=/)
  assert.equal(unguardCell(row[headers.indexOf('notes')]),notes)
  assert.ok(items.every(r=>r[0]&&r[2]))
  await p.reload()
  await get('load').setInputFiles(csv)
  await get('message').getByText(/Imported/).waitFor()
  await get('inventory').click()
  await get('q').fill(key)
  assert.equal(await get('edit-notes').inputValue(),notes)
  assert.equal(await get('edit-a11y').inputValue(),'Pending handset check')
  assert.equal(await p.locator('img').count(),0)
  await get('load').setInputFiles({name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from('key,notes\n'+key+',bad')})
  await get('message').getByText(/No edits/).waitFor()
  assert.equal(await get('edit-notes').inputValue(),notes)
  await p.setViewportSize({width:320,height:640})
  await p.screenshot({path:join(folder,'phone.png'),fullPage:true})
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
  console.log(engine.name(),rows,'rows, filter, pagination, edit, guarded export, import, invalid file and 320 px layout')
 }finally{await b.close()}
}
