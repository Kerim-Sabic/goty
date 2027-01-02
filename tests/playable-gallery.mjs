import {chromium,webkit} from 'playwright'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'

const root=resolve(process.argv[2])
const home=pathToFileURL(join(root,'index.html')).href
const sizes=JSON.parse(await readFile(join(root,'..','sizes.json'),'utf8'))
const titles=sizes.map(item=>item.game).sort()
assert.deepEqual(titles,titles.includes('discovery')?['angle','discovery','landing']:['line','nobody','perfect','scale','top','touchdown'])
const urls=new Set([home])
for(const {game,sha256} of sizes){
 for(const ext of ['html','png'])urls.add(pathToFileURL(join(root,game+'.'+ext)).href)
 assert.equal(createHash('sha256').update(await readFile(join(root,game+'.html'))).digest('hex'),sha256)
}
for(const engine of [webkit,chromium]){
 const browser=await engine.launch()
 try{
  const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,serviceWorkers:'block'})
  const errors=[]
  page.setDefaultTimeout(4000)
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))})
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>{
   const dest=r.request().url()
   if(urls.has(dest)||dest.startsWith('data:'))return r.continue()
   errors.push('external request')
   return r.abort()
  })
  await page.goto(home)
  assert.equal(await page.locator('a').count(),titles.length)
  assert.equal(await page.locator('h1').textContent(),titles.includes('discovery')?'Three puzzles to try':'Six ways to play')
  await page.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())))
  assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth))
  if(process.argv[3])await page.screenshot({path:join(process.argv[3],engine.name()+'-menu.png'),fullPage:true})
  for(const {game} of sizes){
   const card=page.locator('a[href="'+game+'.html"]')
   if(game==='discovery'){
    assert.equal(await card.locator('span').evaluate(s=>s.firstChild.textContent.trim()),'Oddsea')
    assert.match(await card.locator('strong').textContent(),/five questions/i)
    assert.equal(await card.locator('img').getAttribute('src'),'discovery.png')
   }
   await card.tap()
   await page.locator('#game button').first().waitFor({state:'attached'})
   assert.equal(page.url(),new URL(game+'.html',home).href)
   if(game==='discovery'){
    assert.equal(await page.title(),'Oddsea · Witlands')
    assert.equal(await page.textContent('.brand span'),'Oddsea')
    assert.match(await page.textContent('#progress'),/1 \/ 5$/)
    assert.equal(await page.textContent('#metres'),'0')
    assert(await page.locator('#word').isVisible())
    assert(await page.locator('#next').isHidden())
    assert.equal(await page.textContent('#dive-goal'),'Find a Legendary for 100 m.')
    await page.fill('#word','sahan')
    await page.locator('#check').tap()
    assert.equal(await page.textContent('#discovery-tier'),'Legendary')
    assert.equal(await page.textContent('#gain'),'+100 m')
    assert.equal(await page.textContent('#metres'),'100')
    assert(await page.locator('#odd-find-legendary').isVisible())
    assert(await page.locator('#word').isHidden())
   }
   await page.goBack()
   assert.equal(page.url(),home)
  }
  assert.deepEqual(errors,[])
  console.log(engine.name(),sizes.length,'local opens, returns and hashes')
 }finally{await browser.close()}
}
