// Render private practice links in actual guest contexts for visual review.
import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root=process.env.GAME_URL
assert.match(root??'',/^http:\/\/127\.0\.0\.1:\d+\/$/)
const origin=new URL(root).origin,dir='.cache/quality/amrudin/boards/'+new URL(root).port+'/'
const cases=[
 ['line','line-board'],['lockpick','lockpick-erase'],['lasso','tile-15',109],
 ['top','top-left',870,'medium'],['perfect','angle-pad',127,'medium'],
 ['nobody','answer',25,'medium','duel'],['touchdown','touchdown-action'],
]
await mkdir(dir,{recursive:true})
const pilot=process.argv.includes('--pilot')
for(const engine of pilot?[chromium]:[chromium,webkit]){
 const browser=await engine.launch()
 try{
  for(const [width,height,locale] of pilot?[[390,844,'en']]:[[390,844,'en'],[320,568,'sr'],[568,234,'sr']]){
   const context=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width,height},locale,serviceWorkers:'block'})
   await context.routeWebSocket('**/*',socket=>socket.close())
   await context.route('**/*',r=>{
    const req=r.request()
    return new URL(req.url()).origin===origin&&req.method()==='GET'?r.continue():r.abort()
   })
   const page=await context.newPage()
   const tag=engine.name()+'-'+locale+'-'+width
   const errors=[]
   page.on('pageerror',e=>errors.push(e.name))
   for(const [game,control,seed=25,difficulty='easy',mode='endless'] of cases){
    const params=new URLSearchParams({locale,game,seed,difficulty,mode})
    if(locale==='sr')params.set('large','1')
    await page.goto(root+'?'+params,{waitUntil:'domcontentloaded'})
    const target=page.getByTestId(control)
    await target.waitFor({timeout:16000})
    await page.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
      for(let i=0;i<20;i++)await new Promise(requestAnimationFrame)
    })
    await page.screenshot({path:dir+tag+'-'+game+'.png'})
    assert.deepEqual(errors,[],tag+' '+game)
    const b=await target.boundingBox()
    console.log(tag,game,Object.values(b).map(Math.round).join(' '))
    assert(b.y>=-1&&b.y+b.height<=height+1&&b.x>=-1&&b.x+b.width<=width+1,tag+' '+game+' first control outside viewport')
   }
   await context.close()
  }
 }finally{await browser.close()}
}
