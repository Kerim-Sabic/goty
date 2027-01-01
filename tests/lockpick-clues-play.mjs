import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {lockpick,lockpickAlphabet,lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/$/.test(base)&&new URL(base).href===base)
const dir='.cache/quality/cipher/'+new URL(base).port
await mkdir(dir,{recursive:true})
const browser=await chromium.launch()
try{
 for(const [locale,seed,width,height,colorScheme] of [
   ['en',1,320,568,'dark'],['bs',44,1280,800,'light'],['hr',9,320,568,'light'],['sr',12,1280,800,'dark']
 ]){
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,colorScheme,serviceWorkers:'block'})
   await ctx.routeWebSocket('**/*',ws=>ws.close())
   await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
   const p=await ctx.newPage(),id=k=>p.getByTestId(k),review=id('lockpick-review'),status=id('lockpick-status')
   p.setDefaultTimeout(8000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   const difficulty=locale==='en'?'medium':'easy'
   const round=lockpick.generate(seed,difficulty,locale,'endless')
   const answer=lockpickLetters(round.secrets[0],locale)
   const absent=lockpickAlphabet(locale).find(x=>!answer.includes(x))
   const token=locale==='en'?'e':answer.find(x=>x.length===2||x==='њ')
   assert.ok(token)
   const first=answer.map(x=>x===token?absent:token)
   const second=answer.map(()=>absent)
   const lock=lockpickView(round,[first,second]).locks[0]
   assert.ok(lock.loose.length&&!lock.marks.includes('rattle'))
   await p.goto(base+'?game=lockpick&mode=endless&difficulty='+difficulty+'&seed='+seed+'&locale='+locale+'&large=1',{waitUntil:'domcontentloaded'})
   await id('lockpick-erase').waitFor({timeout:18000})
   assert.equal(await review.count(),0)
   for(const x of first)await id('key-'+x).tap()
   await id('lockpick-try').tap()
   await review.waitFor()
   await p.keyboard.type(locale==='sr'?'bbbbb':second.join(''))
   await p.keyboard.press('Enter')
   await review.waitFor({state:'hidden'})
   await review.waitFor()
   assert.ok((await status.innerText()).includes(lock.loose.map(x=>x.toUpperCase()).join(' ')))
   await p.screenshot({path:dir+'/'+locale+'-loose.png'})
   await id('key-'+answer[0]).tap()
   await review.tap()
   assert.match(await status.innerText(),/2\/2/)
   await review.focus()
   await p.keyboard.press('Enter')
   assert.match(await status.innerText(),/1\/2/)
   const b=await review.boundingBox()
   assert.ok(b.x>=0&&b.x+b.width<=width+1&&b.height>=44)
   await p.screenshot({path:dir+'/'+locale+'-history.png'})
   await p.keyboard.press('Backspace')
   for(const x of answer)await id('key-'+x).tap()
   if(process.argv.includes('--touch-finish'))await id('lockpick-try').tap()
   else await p.keyboard.press('Enter')
   await id('lockpick-score').waitFor()
   assert.equal(await review.count(),0)
   assert.equal(Number(await id('lockpick-score').innerText()),lockpick.score({round,moves:{guesses:[first,second,answer]},elapsedMs:10000}))
   assert.deepEqual(errors,[])
   console.log(locale,width,colorScheme,'loose',lock.loose,'history 2/2 1/2 score',await id('lockpick-score').innerText())
   await ctx.close()
 }
}finally{await browser.close()}
