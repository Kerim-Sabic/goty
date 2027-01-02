// Verify the same single-file exports users will open, with all networking blocked.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {chromium,webkit} from 'playwright'
import {line,solveLine} from '../packages/game-core/line.ts'

const [dir,evidence,...selected]=process.argv.slice(2)
assert(dir&&evidence,'Pass the sample directory and new evidence path')
await mkdir(evidence,{recursive:true})
const pack=JSON.parse(await readFile(join(dir,'inventory.json'),'utf8'))
const ids=pack.map(g=>g.id).sort()
assert.deepEqual(ids,ids.includes('discovery')?['angle','discovery','landing']:['line','nobody','perfect','scale','top','touchdown'])
const visited=[]
const sha=b=>createHash('sha256').update(b).digest('hex')
const engines={webkit,chromium}
for (const name of selected.length?selected:Object.keys(engines)){
 const browser=await engines[name].launch()
 try{
  for(const {id,bytes,sha256,inputs} of pack){
   const path=resolve(dir,id+'.html'),url=pathToFileURL(path).href
   const file=await readFile(path)
   assert.equal(sha(file),sha256)
   assert.equal(file.length,bytes)
   assert.ok(file.includes('<meta name="ad.orientation" content="portrait,landscape">'),id)
   for(const [key,hash] of Object.entries(inputs))assert.equal(sha(await readFile(key)),hash,key)
   const errors=[]
   const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
   page.setDefaultTimeout(3500)
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
   await page.route('**/*',route=>{
    const dest=route.request().url()
    if(dest===url||dest.startsWith('data:'))return route.continue()
    errors.push('Unexpected request '+new URL(dest).protocol)
    return route.abort()
   })
   const sizes=[]
   async function check(stage){
    const metrics=await page.evaluate(async()=>{
     await document.fonts.ready
     const shown=node=>!!node.getClientRects().length
     const images=[...document.images].filter(shown)
     await Promise.all(images.map(im=>im.decode()))
     const controls=[...document.querySelectorAll('input,button,select')].filter(shown)
     return {
       width:innerWidth,scroll:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,
       images:images.length,controls:controls.length,fonts:[...document.fonts].map(font=>font.status),
       overflow:controls.filter(n=>{const b=n.getBoundingClientRect();return b.left< -1||b.right>innerWidth+1}).map(n=>n.id||n.className),
       unnamed:controls.filter(n=>!n.innerText&&!n.labels?.length&&!n.getAttribute('aria-label')&&!n.getAttribute('aria-labelledby')).map(n=>n.outerHTML.slice(0,95))
     }
    })
    const tag=[name,id,stage].join('-')
    await page.screenshot({path:join(evidence,tag+'.png'),fullPage:true})
    assert.equal(metrics.width,metrics.scroll,tag)
    assert(metrics.controls>0,tag)
    assert.deepEqual(metrics.overflow,[],tag)
    assert.deepEqual(metrics.unnamed,[],tag)
    assert(!metrics.fonts.includes('error'),tag)
    assert.deepEqual(errors,[],tag)
    sizes.push({stage,...metrics})
   }
   try{
    await page.goto(url)
    await check('open')
    const press=k=>page.keyboard.press(k),tap=s=>page.locator(s).first().tap()
    let reset,ready
    if(id==='line'){
     const seq=solveLine(line.generate(5,'easy','en','endless','calm'))
     assert.equal(seq.length,25)
     for(let i=1;i<seq.length;i++)await press('Arrow'+({1:'Right','-1':'Left',5:'Down','-5':'Up'})[seq[i]-seq[i-1]])
     reset='#another';ready='#undo'
    }else if(id==='scale'){
     await page.locator('#height').focus()
     await press('Home')
     for(let i=0;i<16;i++)await press('ArrowRight')
     await tap('#lock')
     reset='#again';ready='#height'
    }else if(id==='touchdown'){
     await page.locator('#atlas').focus()
     await press('ArrowLeft')
     await tap('#drop')
     reset='#next-city';ready='#drop'
    }else if(id==='top'){
     await press('ArrowRight')
     reset='#top-next';ready='#top-left'
    }else if(id==='nobody'){
     await page.fill('#ns-answer','Ostrich')
     await press('Enter')
     reset='#ns-next';ready='#ns-answer'
    }else if(id==='angle'){
     await tap('#angle-right')
     await tap('#instinct-submit')
     reset='#angle-again';ready='#angle-right'
    }else if(id==='landing'){
     await tap('#go')
     await page.locator('#game[data-phase="aim"]').waitFor()
     await press('ArrowRight')
     await tap('#go')
     reset='#game[data-phase="result"] #go';ready='#game[data-phase="aim"] #again'
    }else if(id==='discovery'){
     assert.equal(await page.textContent('.brand span'),'Oddsea')
     assert.equal(await page.textContent('#metres'),'0')
     assert.match(await page.textContent('#progress'),/1 \/ 5$/)
     assert.equal(await page.textContent('#dive-goal'),'Find a Legendary for 100 m.')
     await page.fill('#word','air fryer')
     await press('Enter')
     assert.equal(await page.textContent('#status strong'),'Air fryer')
     assert.equal(await page.getAttribute('#scene','data-depth'),'50')
     assert.equal(await page.textContent('#metres'),'50')
     assert(await page.locator('#word').isHidden())
     assert.equal(await page.textContent('#next'),'Descend')
     assert.equal(await page.textContent('#discovery-tier'),'Uncommon')
     assert.equal(await page.textContent('#rare-points'),'50')
     assert.equal(await page.textContent('#gain'),'+50 m')
     assert.equal(await page.textContent('#odd-stop-0'),'50')
     assert.doesNotMatch(await page.textContent('#status'),/100\s*[−-]/)
     reset='#play:has(#status strong) #next';ready='#word'
    }else{
     assert.equal(id,'perfect')
     await tap('#pf-inc')
     await tap('#pf-lock')
     reset='#pf-new';ready='#pf-inc'
    }
    await page.locator(reset).waitFor()
    await check('result')
    await page.setViewportSize({width:568,height:250})
    await check('landscape')
    await page.waitForTimeout(350)
    await tap(reset)
    await page.locator(ready).waitFor()
    await page.locator(reset).waitFor({state:'hidden'})
    if(id==='discovery'){
     assert.match(await page.textContent('#progress'),/2 \/ 5$/)
     assert.equal(await page.textContent('#metres'),'50')
     assert.equal(await page.inputValue('#word'),'')
     assert.equal(await page.locator('#status strong').count(),0)
    }
    await check('replay')
    await page.setViewportSize({width:390,height:844})
    await page.reload()
    assert.equal(page.url(),url)
    if(id==='discovery'){
     assert.equal(await page.textContent('#metres'),'0')
     assert.match(await page.textContent('#progress'),/1 \/ 5$/)
     assert(await page.locator('#word').isVisible())
    }
    await check('reload')
    visited.push({name,id,sha256,sizes})
    console.log(name,id,bytes,'bytes,',sizes.length,'states')
   }catch(error){
    console.error(name,id,errors)
    throw error
   }finally{await page.close()}
  }
 }finally{await browser.close()}
}
await writeFile(join(evidence,'report.json'),JSON.stringify(visited,null,2)+'\n',{flag:'wx'})
