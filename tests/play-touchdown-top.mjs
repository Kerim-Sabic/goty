// Run the builder first. Only open the two requested local documents.
import assert from 'node:assert/strict'
import {mkdirSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {touchdown,touchdownPlace,greatCircleKm,wrap} from '../packages/game-core/touchdown.ts'
import {top,topTurns,topName,topScope,topMark,topValue} from '../packages/game-core/top.ts'
import {topInsight} from '../packages/game-core/topInsight.ts'

const folder=process.argv[2]
assert(folder && !/^([/\\]{2}|[a-z]+:\/\/)/i.test(folder),'Pass a local build directory')
const files=['touchdown','top'].map(game=>pathToFileURL(realpathSync(join(folder,game+'.html'))))
assert(files.every(u=>!u.host))
const evidence=process.argv.includes('--shots') ? '.cache/quality/nabke/play-touchdown-top/'+Date.now() : null
if(evidence)mkdirSync(evidence,{recursive:true})
const issues=[], report={screens:0,headings:0,targets:0,taps:0,landings:[],runs:[],evidence}
const browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-background-networking',
  '--disable-component-update','--no-first-run','--renderer-process-limit=1','--js-flags=--max-old-space-size=128']})
try {
  const ctx=await browser.newContext({hasTouch:true,offline:true,serviceWorkers:'block',locale:'en-US'})
  await ctx.route('**/*',route=>{
    const r=route.request()
    if(r.method()==='GET' && r.resourceType()==='document' && files.some(f=>r.url()===f.href))return route.continue()
    issues.push('unexpected request '+r.resourceType())
    return route.abort()
  })
  const p=await ctx.newPage()
  p.setDefaultTimeout(3000)
  p.on('pageerror',e=>issues.push(e.message))
  p.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,120))})
  p.on('popup',()=>issues.push('popup'))
  const dev=await ctx.newCDPSession(p)
  const id=s=>p.locator('#'+s)
  const text=s=>id(s).innerText()
  const shot=async name=>{if(evidence)await p.screenshot({path:evidence+'/'+name+'.png'})}
  const focus=()=>p.evaluate(()=>document.activeElement.id)
  const setSize=(width,height)=>p.setViewportSize({width,height})
  async function open(game,width,height,reduced=false) {
    await setSize(width,height)
    await p.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'})
    const file=files[game==='touchdown'?0:1]
    await p.goto(file.href)
    assert.equal(p.url(),file.href)
    await p.waitForSelector('#game h1')
    await p.evaluate(async()=>{
      await document.fonts.ready
      for(const image of document.images) {
        if(!image.src.startsWith('data:image/'))throw Error('External image')
        await image.decode()
      }
    })
    assert.equal(await p.locator('.brand span').innerText(),game==='top'?'Top That':'Touchdown')
  }
  // Check even offscreen controls for horizontal loss. Scrolling vertically
  // is allowed. Every actual touch also has to hit its own rendered target.
  async function inspect() {
    const r=await p.evaluate(()=>{
      const bad=[]
      let headings=0,targets=0
      if(document.documentElement.scrollWidth>innerWidth)bad.push(['document',innerWidth,document.documentElement.scrollWidth,document.querySelector('h1').textContent])
      for(const n of document.querySelectorAll('.brand,h1,h2,button,label[for],#atlas,#fix,#notice,#instruction,#rules,#run,#feedback,.sub')) {
        const b=n.getBoundingClientRect()
        if(!b.width || !b.height)continue
        if(n.matches('.brand,h1,h2'))headings++
        // Pin sprites have transparent margins. Their tips and opaque extents
        // are checked separately from the map's intentionally cropped texture.
        const lostText=n.id!=='atlas'&&(n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)
        if(b.left<-.5 || b.right>innerWidth+.5 || lostText)
          bad.push([n.id||n.className,'clipped',b.x,b.width,n.scrollWidth,n.scrollHeight,n.clientHeight])
        if(n.id==='atlas'){
          const inset=parseFloat(getComputedStyle(n).overflowClipMargin)
          for (const img of n.querySelectorAll('.mark:not([hidden]) img')) {
            const r=img.getBoundingClientRect()
            // Opaque x range in pin.webp is 91..308 out of 400. The flag can flip.
            const clear=img.parentElement.id==='pin'?.22:.03
            if (r.left+r.width*clear<Math.max(0,b.left-inset) || r.right-r.width*clear>Math.min(innerWidth,b.right+inset)
              ||r.top<b.top-inset||r.bottom>b.bottom+inset)bad.push([img.parentElement.id,'marker clipped'])
          }
        }
        if(!n.matches('button, label[for], #atlas'))continue
        targets++
        if(n.offsetWidth<44 || n.offsetHeight<44)bad.push([n.id||n.textContent,'small',n.offsetWidth,n.offsetHeight])
        const x=b.x+b.width/2,y=b.y+b.height/2
        if(y>=0&&y<innerHeight&&!n.contains(document.elementFromPoint(x,y)))bad.push([n.id||n.textContent,'covered'])
      }
      return {bad,headings,targets}
    })
    assert.deepEqual(r.bad,[])
    assert.equal(r.headings,2)
    report.headings+=r.headings
    report.targets+=r.targets
    report.screens++
  }
  async function tap(selector,xy) {
    const node=p.locator(selector)
    await node.scrollIntoViewIfNeeded()
    const [x,y]=await node.evaluate((n,xy)=>{
      const r=n.getBoundingClientRect()
      const x=r.left+r.width*(xy?.[0]??.5),y=r.top+r.height*(xy?.[1]??.5)
      if(n.matches(':disabled')||!n.contains(document.elementFromPoint(x,y)))throw Error('Cannot tap '+n.id)
      return [x,y]
    },xy)
    await p.touchscreen.tap(x,y)
    report.taps++
  }
  const contact=(type,point)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]})
  async function spot(point){
    const b=await id('atlas').boundingBox()
    return {x:b.x+(point.lon+180)*b.width/360,y:b.y+(90-point.lat)*b.height/180}
  }
  async function marker(which,point){
    const box=await id('earth').boundingBox()
    const m=await id(which).boundingBox()
    const map=await id('atlas').boundingBox()
    assert(m&&m.x>=map.x-.1&&m.x<=map.x+map.width+.1&&m.y>=map.y-.1&&m.y<=map.y+map.height+.1)
    const lon=wrap((m.x-box.x)*720/box.width-180),lat=90-(m.y-box.y)*180/box.height
    assert(Math.abs(wrap(lon-point.lon))<.05&&Math.abs(lat-point.lat)<.05,which+' registration')
  }
  async function landing(r,moves){
    const place=touchdownPlace(r)
    const input={round:r,moves,elapsedMs:1000}
    assert(touchdown.validate(input))
    const distance=Math.round(greatCircleKm(moves,place)),score=touchdown.score(input)
    assert.equal(await text('city'),place.names.en)
    assert.equal(await text('distance'),distance.toLocaleString('en-US')+' km')
    assert.equal(await text('points'),score+' / 100')
    assert.equal(await focus(),'next-city')
    assert(await id('aim').isHidden())
    await marker('pin',moves)
    await marker('target',place)
    await inspect()
    report.landings.push({seed:r.seed,distance,score})
  }

  await open('touchdown',320,568)
  const first=touchdown.generate(13,'easy'),city=touchdownPlace(first)
  assert.equal(await text('city'),city.names.en)
  assert(await id('target').isHidden()&&await id('notice').isHidden())
  assert.deepEqual(await id('earth').evaluate(async n=>{
    const image=new Image()
    image.src=n.style.backgroundImage.slice(5,-2)
    await image.decode()
    return [image.width,image.height]
  }),[1024,512])
  await marker('pin',first.start)
  await inspect()
  await shot('map')
  await p.keyboard.press('Tab')
  assert.equal(await focus(),'atlas')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Shift+ArrowUp')
  const moved={lon:wrap(first.start.lon+6),lat:first.start.lat+1}
  await marker('pin',moved)
  await p.keyboard.press('=')
  await tap('#more')
  assert(await id('more').isDisabled())
  await marker('pin',moved)
  await tap('#less')
  await p.keyboard.press('-')
  assert(await id('less').isDisabled())
  const remembered=await text('fix')
  await contact('touchStart',await spot({lon:-55,lat:10}))
  await contact('touchMove',await spot({lon:22,lat:-31}))
  assert.notEqual(await text('fix'),remembered)
  assert(await id('loupe').isVisible())
  await shot('drag')
  await contact('touchCancel')
  assert.equal(await text('fix'),remembered)
  assert(await id('loupe').isHidden())
  await marker('pin',moved)
  await id('atlas').focus()
  await p.keyboard.down('Enter')
  await p.keyboard.down('Enter')
  await p.keyboard.up('Enter')
  await landing(first,moved)
  await tap('#retry')
  assert(await id('notice').isHidden()&&await id('target').isHidden())
  await marker('pin',first.start)
  await contact('touchStart',await spot({lat:18,lon:-60}))
  await contact('touchMove',await spot(city))
  await contact('touchEnd')
  const drop=await id('drop').boundingBox()
  await tap('#drop')
  await p.touchscreen.tap(drop.x+drop.width/2,drop.y+drop.height/2)
  await landing(first,{lat:city.lat,lon:city.lon})
  await shot('precise')
  await tap('#next-city')
  const across=touchdown.generate(14,'easy')
  assert.equal(await text('city'),touchdownPlace(across).names.en)
  await tap('#drop')
  await landing(across,across.start)
  assert(await p.locator('#route path').first().evaluate(n=>n.getTotalLength()<150),'route took long way across date line')
  await shot('date-line')
  // Both starts should be playable to 100 with only the keyboard. Auckland
  // requires crossing the date line and moving more finely than 1/4 degree.
  async function byKeyboard(round,name) {
    assert.equal(await focus(),'atlas')
    const goal=touchdownPlace(round)
    const moves={...round.start}
    for(const [step,zoomIn,fine] of [[6,false,false],[1,false,true],[.25,true,true],[.0625,true,true]]){
      if(zoomIn)await p.keyboard.press('=')
      for(const axis of ['lon','lat']){
        const delta=goal[axis]-moves[axis]
        const steps=Math.round((axis==='lon'?wrap(delta):delta)/step)
        const direction=axis==='lon'?(steps>0?'Right':'Left'):(steps>0?'Up':'Down')
        for(let i=0;i<Math.abs(steps);i++)await p.keyboard.press((fine?'Shift+':'')+'Arrow'+direction)
        moves[axis]+=steps*step
        if(axis==='lon')moves.lon=wrap(moves.lon)
      }
    }
    await marker('pin',moves)
    assert.match(await text('fix'),/\d+\.\d{2}° S.*\d+\.\d{2}° E/)
    await inspect()
    await shot(name)
    await p.keyboard.press('Enter')
    await landing(round,moves)
    assert.equal(await text('points'),'100 / 100')
  }
  await p.keyboard.press('Shift+Tab')
  assert.equal(await focus(),'retry')
  await p.keyboard.press('Enter')
  await byKeyboard(across,'across-180')
  await open('touchdown',320,568,true)
  await p.keyboard.press('Tab')
  await byKeyboard(first,'fine-aim')

  await open('touchdown',568,250,true)
  await inspect()
  await tap('#atlas',[.5,.5])
  await tap('#drop')
  await landing(first,{lat:0,lon:0})
  await shot('landscape-map')

  await open('touchdown',390,844)
  await tap('#atlas',[.999,.5])
  await marker('pin',{lon:179.64,lat:0})
  await inspect()
  await p.keyboard.press('ArrowRight')
  await marker('pin',{lon:-174.36,lat:0})
  await tap('#atlas',[.25,.5])
  await tap('#more')
  await tap('#more')
  await inspect()
  await shot('magnified')
  await tap('#drop')
  await landing(first,{lat:0,lon:-90})

  const choice=['top-left','top-right']
  const questions={area:'Which state is bigger?',mass:'Which element is heavier?',
    birth:'Who was born first?',views:'Which page got more views?'}
  const checkFocus=async selector=>{
    const n=p.locator(selector)
    assert(await n.isVisible())
    assert.equal(await n.evaluate(el=>el.matches(':focus-visible')),true)
  }
  async function compare(turn,r,i,revealed) {
    const previous=i ? topTurns(r)[i-1].winner : -1
    assert.equal(await text('question'),questions[r.kind])
    assert.equal(await text('scope'),topScope[r.kind].en)
    assert.equal(await text('pair'),'Pair '+(i+1)+' of 10')
    for (const side of [0,1]) {
      const card=id(choice[side]),fact=turn.pair[side]
      assert.equal(await card.locator('span').innerText(),topName(fact,'en'))
      assert.equal(await p.locator('label').nth(side).innerText(),topMark(fact,'en'))
      assert.equal(await card.isDisabled(),revealed)
      assert.equal(await card.locator('small').textContent(),revealed||previous===side ? topValue(r.kind,fact.value) : '')
      assert.equal(await card.evaluate(n=>n.classList.contains('winner')),revealed&&side===turn.winner)
    }
    assert.equal(await id('feedback').isVisible(),revealed)
    await inspect()
  }
  await open('top',320,568,true)
  await p.keyboard.press('Tab')
  assert.equal(await focus(),'top-left')
  await checkFocus('#top-left')
  assert.equal(await id('beam').evaluate(n=>getComputedStyle(n).transitionDuration),'0s')
  await shot('pair')
  const plans=[
    [24,10,320,568], // one complete run
    [25,1,568,250], // first miss after a correct pick
    [26,5,320,568], // reversed comparison, long names
    [27,3,390,844], // views and date scope
    [28,0,568,250] // immediate miss, zero
  ]
  for (const [seed,wins,width,height] of plans) {
    await setSize(width,height)
    if(seed===28)await p.emulateMedia({reducedMotion:'no-preference'})
    const r=top.generate(seed,'easy'), turns=topTurns(r), picks=[]
    for (const [i,turn] of turns.entries()) {
      assert.equal(await text('score'),i*10+' pts')
      await compare(turn,r,i,false)
      const side=i<wins?turn.winner:1-turn.winner
      picks.push(side)
      const last=side!==turn.winner||i===9
      if (i===0&&seed===24) {
        // Hit the bowl, then press Next before the reveal settles.
        await tap('label[for="'+choice[side]+'"]')
        await id('top-next').waitFor()
        await inspect()
        assert.equal(await text('score'),'10 pts')
        assert.equal(await text('verdict'),'Correct! +10')
        await tap('#top-next')
        await p.waitForFunction(()=>document.getElementById('pair').textContent==='Pair 2 of 10')
        assert.equal(await text('score'),'10 pts')
        continue
      }
      if (i%2) {
        const key=side?'ArrowRight':'ArrowLeft'
        await p.keyboard.down(key)
        await p.keyboard.down(key)
        await p.keyboard.up(key)
      } else await tap('#'+choice[side])
      await id('top-next').waitFor()
      await compare(turn,r,i,true)
      const input={round:r,moves:{picks},elapsedMs:5000}
      assert.equal(top.validate(input),last)
      const score=last?top.score(input):10*picks.length
      assert.equal(await text('score'),score+' pts')
      assert.equal(await text('difference'),topInsight(r.kind,turn,'en').text)
      assert.equal(await focus(),'top-next')
      assert.equal(await text('top-next'),last?'Play again':'Next pair')
      if (seed===28)await id('beam').evaluate(n=>Promise.all(n.getAnimations().map(a=>a.finished)))
      const angle=await id('beam').evaluate(n=>new DOMMatrix(getComputedStyle(n).transform).b)
      const tilt=topInsight(r.kind,turn,'en').tilt*(turn.winner===1?1:-1)
      assert(Math.abs(angle-Math.sin(tilt*Math.PI/180))<.001,'Beam did not point toward winner')
      const verdict=last ? (wins===10?'Perfect! · 100 pts':'Missed · '+score+' total') : 'Correct! +10'
      assert.equal(await text('verdict'),verdict)
      assert((await id('spoken').textContent()).includes(verdict))
      await p.keyboard.press(side?'ArrowLeft':'ArrowRight')
      assert.equal(await text('score'),score+' pts')
      if(last||i===2)await shot(r.kind+'-'+seed+'-'+(i+1))
      if(last){
        assert.equal(score,wins*10)
        report.runs.push({kind:r.kind,seed,score,pairs:picks.length})
      }
      if(seed===28&&last)break
      if(i%2)await p.keyboard.press('Enter')
      else await tap('#top-next')
      await id('top-left').waitFor()
      await p.waitForFunction(()=>!document.getElementById('top-left').disabled)
      assert.equal(await focus(),'top-left')
      if(last)break
    }
  }
  assert.equal(report.runs.length,plans.length)
  assert.equal(report.landings.length,7)
  assert.deepEqual(issues,[])
  console.log(JSON.stringify(report))
}finally{await browser.close()}
