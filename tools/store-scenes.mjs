// Internal layout QA. Only the individual scene PNGs are direct browser captures.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir, mkdtemp, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const root=fileURLToPath(new URL('../.cache/quality/amrudin/store-scenes/',import.meta.url))
const start='2026-12-31T12:00:00Z'
const label='Internal web captures · Layout QA only · Signed native screenshots still required'
export const devices={
  'iphone-69':{width:440,height:956,dpr:3},
  'iphone-medium':{width:402,height:874,dpr:3},
  'ipad-13':{width:1032,height:1376,dpr:2},
  'android':{width:360,height:640,dpr:3},
}
const languages={en:'en-US',bs:'bs-BA',hr:'hr-HR',sr:'sr-RS'}
const titles={en:'Minute Reader',bs:'Čitač minuta',hr:'Čitač minuta',sr:'Читач минута'}
export const scenes=['01-pip','02-survey','03-crossing','04-island','05-meridian']

export function options(port='8400',device='all',locale='all'){
  assert(/^[1-9]\d{0,4}$/.test(port)&&Number(port)<=65535,'Expected a loopback port')
  const keys=(o,k)=>{assert(k==='all'||Object.hasOwn(o,k),'Unknown selection '+k);return k==='all'?Object.keys(o):[k]}
  const runs=keys(languages,locale).flatMap(lang=>keys(devices,device).map(name=>({name,lang})))
  return {origin:'http://127.0.0.1:'+port,runs}
}

export function local(url,origin){
  const u=new URL(url)
  return (u.protocol==='http:'||u.protocol==='blob:')&&u.origin===origin&&!u.username&&!u.password
}

export function inspect(png,{width,height,dpr}){
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  assert.equal(png.toString('ascii',12,16),'IHDR')
  const pixels=[png.readUInt32BE(16),png.readUInt32BE(20)]
  assert.deepEqual(pixels,[width*dpr,height*dpr])
  assert.deepEqual([...png.subarray(24,26)],[8,2],'Expected 24-bit RGB without alpha')
  assert(png.length<=8_000_000,'Over size budget')
  let data=false,end=false
  for(let offset=8;offset<png.length;){
    const kind=png.toString('ascii',offset+4,offset+8)
    assert.notEqual(kind,'tRNS','Transparency')
    offset+=12+png.readUInt32BE(offset)
    if(kind==='IDAT')data=true
    if(kind==='IEND'){end=offset===png.length;break}
  }
  assert(data&&end,'Incomplete PNG')
  return {pixels,bytes:png.length,sha256:createHash('sha256').update(png).digest('hex')}
}

export async function capture(browser,dir,origin,{name,lang}){
  assert(/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin)&&Number(new URL(origin).port||80)<=65535)
  assert(Object.hasOwn(devices,name)&&Object.hasOwn(languages,lang))
  const profile=devices[name],{width,height,dpr}=profile
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,
    isMobile:true,hasTouch:true,locale:languages[lang],timezoneId:'UTC',serviceWorkers:'block'})
  const errors=[],files=[]
  try{
    await context.route('**/*',route=>{
      const req=route.request(),url=req.url()
      if(local(url,origin)){
        if(new URL(url).pathname==='/_play')return route.abort()
        if(req.method()==='GET')return route.continue()
      }
      errors.push('blocked external request')
      return route.abort()
    })
    await context.routeWebSocket('**/*',socket=>socket.close())
    const page=await context.newPage()
    page.setDefaultTimeout(18000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.clock.install({time:new Date(start)})
    await page.goto(origin+'/?locale='+lang,{waitUntil:'domcontentloaded'})
    const id=t=>page.getByTestId(t),tap=t=>id(t).tap()
    await mkdir(resolve(dir,name,lang),{recursive:true})
    async function shot(...anchors){
      // The offline fixture rejects the play endpoint. Dismiss the real
      // notice through its own control, never retouch a captured frame.
      const notice=id('network-notice').first()
      if(await notice.isVisible()){
        await notice.tap()
        await notice.waitFor({state:'hidden'})
      }
      for(const key of anchors){
        await id(key).waitFor()
        const r=await id(key).boundingBox()
        assert(r&&r.width>0&&r.height>0&&r.x>=-1&&r.y>=-1&&r.x+r.width<=width+1&&r.y+r.height<=height+1,
          name+'/'+lang+' '+key+' outside viewport '+JSON.stringify(r))
      }
      await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all([...document.images].map(i=>i.decode()))
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
        if(document.documentElement.scrollWidth>innerWidth)throw Error('Horizontal overflow')
      })
      assert(!await notice.isVisible(),'Offline banner before capture')
      const png=await page.screenshot({type:'png',scale:'device'})
      assert(!await notice.isVisible(),'Offline banner during capture')
      const file=[name,lang,scenes[files.length]+'.png'].join('/')
      files.push({file,...inspect(png,profile)})
      await writeFile(resolve(dir,file),png,{flag:'wx'})
    }
    await id('drop').waitFor()
    for(let i=0;i<6;i++)await tap('size-plus')
    await id('guess').filter({hasText:/^28\b/}).waitFor()
    await page.waitForTimeout(600) // Let the opening camera and press settle.
    await shot('guess','drop','size-plus')
    await tap('drop')
    await tap('map-canal')
    await id('survey-lock').waitFor()
    await shot('survey-reading','survey-lock','survey-ruler')
    await id('survey-ruler').focus()
    for(const key of ['PageUp','PageUp','ArrowLeft'])await page.keyboard.press(key)
    assert.match(await id('survey-reading').innerText(),/^4[.,]9 m/)
    await tap('survey-lock')
    await id('survey-answer').filter({hasText:/97\s*\/\s*100/}).waitFor()
    await id('survey-skip').waitFor({state:'hidden'})
    await shot('survey-answer','survey-garden','crossing-pip')
    await tap('survey-back')
    await tap('route-map')
    await id('map').waitFor()
    await page.waitForTimeout(1200) // Map entrance and bottom navigation.
    await shot('tab-Hero','tab-Map')
    await tap('tab-Hero')
    await tap('hero-keepers')
    // Family count and order can change. A narrower layout may scroll the strip.
    await id('family-meridian').scrollIntoViewIfNeeded()
    await tap('family-meridian')
    await tap('petal-1')
    await id('petal-title').filter({hasText:titles[lang]}).waitFor()
    await page.waitForTimeout(500) // Outfit swap.
    await shot('family-meridian','petal-title','petal-1','petal-7','petal-return')
    assert.deepEqual(errors,[])
    assert.equal(files.length,scenes.length)
    console.log(name,lang,files.length,'verified')
    return {name,lang,profile,files}
  }finally{await context.close()}
}

function gallery(rows){
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+label+'</title>'+
    '<style>body{margin:16px;background:#09192f;color:white;font:15px system-ui}h1{font-size:19px;color:#ffcf67}h2{font-size:16px}section{display:grid;gap:10px;grid-template-columns:repeat(5,1fr)}img{display:block;width:100%}a{color:#a7dee9;text-decoration:none}@media(max-width:760px){section{grid-template-columns:1fr 1fr}}</style>'+
    '<h1>'+label+'</h1>'+rows.map(({lang,name,files})=>
      '<h2>'+name+' · '+languages[lang]+' · '+files[0].pixels.join(' × ')+'</h2><section>'+
      files.map(({file},i)=>'<a href="'+file+'"><img src="'+file+'" alt="'+scenes[i]+'">'+scenes[i]+'</a>').join('')+'</section>').join('')+'</html>'
}

async function main(){
  const {origin,runs}=options(...process.argv.slice(2))
  await mkdir(root,{recursive:true})
  const dir=await mkdtemp(resolve(root,'run-'))
  console.log(label,dir)
  const browser=await chromium.launch()
  try{
    const rows=[]
    for(let i=0;i<runs.length;i+=2){
      rows.push(...await Promise.all(runs.slice(i,i+2).map(run=>capture(browser,dir,origin,run))))
    }
    const manifest={label,origin,start,browser:'Chromium '+browser.version(),rows}
    await writeFile(resolve(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
    await writeFile(resolve(dir,'index.html'),gallery(rows))
    // Render the proof separately. Originals are never reopened for writing.
    const proof=await browser.newPage({viewport:{width:1120,height:400}})
    for(const lang of new Set(rows.map(r=>r.lang))){
      const file=resolve(dir,lang+'.html')
      await writeFile(file,gallery(rows.filter(r=>r.lang===lang)))
      await proof.goto(pathToFileURL(file).href)
      await proof.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
      await proof.screenshot({path:resolve(dir,'proof-'+lang+'.png'),fullPage:true})
    }
    console.log(rows.length*scenes.length,'direct captures',resolve(dir,'index.html'))
  }finally{await browser.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main()
