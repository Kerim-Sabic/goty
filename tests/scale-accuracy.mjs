// Measure calibrated silhouettes, excluding the transparent WebP margins.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import anchors from '../art/scale/anchors.json' with {type:'json'}
import sizes from '../art/benchmarks/sizes.json' with {type:'json'}
import {chain} from '../packages/game-core/scale.ts'
import {scalePractice,band} from '../packages/game-core/scalePresentation.ts'
const base=process.env.GAME_URL??'http://127.0.0.1:8351/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const control=process.env.CONTROL==='1'
const folder='.cache/quality/mesa/visibility/'+new URL(base).port
await mkdir(folder,{recursive:true})
const records=[]
const specs={...Object.fromEntries(sizes.map(s=>[s.id,[s.width,s.height,s.pxPerMeter]])),
 ...Object.fromEntries(Object.entries(anchors).map(([k,a])=>[k,[a.pxWidth,a.pxHeight,a.real?.pxPerMeter]])),fridge:[338,687,357.358]}
for(const engine of [chromium,webkit]){
 if(process.env.BROWSER&&engine.name()!==process.env.BROWSER)continue
 const b=await engine.launch()
 try{
 for(const [width,height,locale,seeds] of [[320,568,'sr',[362,24013,12,9,2,17,15,210,158]],[390,844,'en',[24013,15,9]],[430,932,'bs',[8]],[1024,768,'hr',[12]]]){
  if(process.env.WIDTH&&Number(process.env.WIDTH)!==width)continue
  const p=await b.newPage({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  await p.addInitScript(({locale,width})=>localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,locale,large:width===320,reduced:true,sound:false,music:false})),{locale,width})
  p.setDefaultTimeout(6500)
  for(const seed of seeds){
   const r=scalePractice.generate(seed,'easy',locale,'endless')
   const a=chain[r.reference],z=chain[r.piece],rail=p.getByTestId('ruler')
   await p.goto(base+'?game=scale&mode=endless&scaleRev=sight-1&seed='+seed+'&locale='+locale)
   await p.getByTestId('size-fine').waitFor()
   for(const action of ['start','Home','End','reset',...(seed===158?['threshold']:[])]){
    if(action==='threshold'){
     for(const key of ['PageUp','PageUp',...Array(4).fill('Shift+ArrowRight')])await rail.press(key)
    }else if(action==='reset')await p.getByTestId('size-reset').click()
    else if(action!=='start')await rail.press(action)
    const guess=action==='threshold'?97.75:action==='Home'?band(z.unit).lo:action==='End'?band(z.unit).hi:r.start
    await p.waitForFunction(n=>Number(document.querySelector('[data-testid=ruler]').getAttribute('aria-valuenow'))===n,guess)
    const tag=[engine.name(),width,seed,action].join('-')
    const m=await p.evaluate(async([ref,obj])=>{
     const by=id=>document.querySelector('[data-testid="'+id+'"]')
     await document.fonts.ready
     await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
     for(let i=0;i<12;i++)await new Promise(requestAnimationFrame)
     await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
     const scene=by('scale-scene').getBoundingClientRect()
     const lens=by('scale-magnifier'),box=lens?.getBoundingClientRect()
     const shape=(id,[w,h,ppm])=>{
      const r=by(id).getBoundingClientRect(),foot=r.top+r.height*.94
      const width=r.width*w/768,height=r.height*h/768,x=r.left+(r.width-width)/2
      return {px:r.width/768*ppm,side:r.width,major:Math.max(width,height),foot,
       gap:foot-height-scene.top,edge:Math.min(x,innerWidth-x-width),
       overlap:!!box&&x<box.right&&x+width>box.left&&foot>box.top&&foot-height<box.bottom}
     }
     return {ref:shape('scale-reference',ref),obj:shape('scale-target',obj),lens:lens?.textContent,
      zoom:lens?.querySelector('img')?.getBoundingClientRect().width,lensGap:box?box.y-scene.y:null}
    },[specs[a.id],specs[z.id]])
    records.push({tag,guess,...m})
    if(!control){
     // Layout coordinates lose fractional precision for the subpixel tower.
     assert.ok(Math.abs(m.obj.px/m.ref.px*z.truth/guess-1)<.004,tag+' changed ratio')
     assert.ok(Math.abs(m.obj.foot-m.ref.foot)<1,tag+' floor')
     for(const s of [m.obj,m.ref]){
      assert.ok(s.gap>=20&&s.edge>=4,tag+' bounds '+JSON.stringify(s))
      assert.equal(s.overlap,false,tag+' covered')
     }
     const small=Math.min(m.obj.side,m.ref.side)
     if(m.lens){
      assert.match(m.lens,/^×[0-9]+$/)
      assert.ok(small<34.1&&m.lensGap>=7&&m.zoom>33,tag+' inset '+JSON.stringify(m))
      assert.ok(Math.abs(m.zoom/small/Number(m.lens.slice(1))-1)<.004,tag+' zoom')
     }else assert.ok(small>=33.9,tag+' missing detail')
     if(action==='reset'){
      const start=records.at(-4)
      assert.equal(m.lens,start.lens,tag+JSON.stringify({m,start}))
      assert.ok(Math.abs(m.obj.side-start.obj.side)<.5)
     }
    }
    if(action!=='reset')await p.screenshot({path:folder+'/'+tag+'.png'})
   }
  }
  assert.deepEqual(errors,[])
  await p.close()
 }
 }finally{await b.close()}
}
await writeFile(folder+'/measure.json',JSON.stringify(records,null,2))
console.log(records.length,'observations',Math.min(...records.flatMap(m=>[m.ref.gap,m.obj.gap])),'minimum headroom')
