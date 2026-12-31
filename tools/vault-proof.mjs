import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {lockpick,lockpickLetters} from '../packages/game-core/lockpick.ts'
const base=process.env.GAME_URL||'http://localhost:8137/'
const folder='design-log/'+(process.argv[2]||'locks')
await mkdir(folder,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
p.setDefaultTimeout(7000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message.slice(0,140)))
const id=t=>p.getByTestId(t)
const tap=async t=>id(t).tap()
const shot=async t=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:folder+'/'+t+'.png'})}
try{
 await p.goto(base)
 await id('drop').waitFor({timeout:16000})
 await tap('drop');await id('map').waitFor();await p.evaluate(()=>new Promise(done=>{const t=Date.now();function frame(){if(Date.now()-t>1400)done();else requestAnimationFrame(frame)}frame()}))
 await shot('welcome')
 await tap('first-lock');await id('lockpick').waitFor()
 await shot('tutorial')
 for(const [locale,variant] of [['en','single'],['bs','single'],['hr','four'],['sr','single']]){
  await p.goto(base+'?game=lockpick&seed=25&locale='+locale+'&variant='+variant)
  await id('lockpick').waitFor()
  const round=lockpick.generate(25,'easy',locale,'endless',variant)
  for(const word of round.secrets){
   for(const k of lockpickLetters(word,locale))await tap('key-'+k)
   await shot(locale)
   await tap('lockpick-try')
  }
  await id('lockpick-continue').waitFor()
  assert.equal(await id('lockpick-score').innerText(),'100')
  await shot(locale+'-solved');await tap('lockpick-continue')
  await id('retry').waitFor();await p.getByText('Pick a hero',{exact:true}).tap()
  await id('choose-hero').waitFor()
  console.log(locale,variant,'passed')
 }
 assert.deepEqual(errors,[])
}catch(e){console.error((await p.locator('body').innerText()).slice(0,240),errors);await shot('diagnosis');throw e}finally{await browser.close()}
