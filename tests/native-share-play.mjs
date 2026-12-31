// Exercise the shipping Moment component, its native adapter and timeline inside
// React. The host primitives and OS callbacks below are deliberately simulated.
// No calls to the system share sheet, clipboard, network or device.
import {chromium, webkit} from 'playwright'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join, dirname} from 'node:path'
import assert from 'node:assert/strict'
import ts from 'typescript'
import {getMomentCopy} from '../src/clip.ts'

const locate = createRequire(import.meta.url)
const source = p => readFileSync(p, 'utf8')
const modules = {}
for (const [key, name] of Object.entries({
  react: 'react', 'react-dom': 'react-dom', 'react-dom/client': 'react-dom-client', scheduler: 'scheduler',
})) {
  const base = dirname(locate.resolve(key.split('/')[0]))
  modules[key] = source(join(base, 'cjs', name + '.production.js'))
}
for (const [key, file] of Object.entries({
  './Moment': 'src/Moment.tsx', './clip': 'src/clip.native.ts', './clip.ts': 'src/clip.ts',
  './clipGround.ts': 'src/clipGround.ts',
  './nativeMoment': 'src/nativeMoment.ts', './challengeCopy.ts': 'src/challengeCopy.ts',
  '../packages/game-core/realmWardrobe.ts': 'packages/game-core/realmWardrobe.ts',
  ...Object.fromEntries(['cloud','petal','meridian','ember','frost','sunken'].map(family =>
    ['./' + family + 'Looks.ts', 'packages/game-core/' + family + 'Looks.ts'])),
})) {
  modules[key] = ts.transpileModule(source(file), {fileName:file,compilerOptions:{
    module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.React, esModuleInterop:true,
  }}).outputText
}
const script = 'window.components={' + Object.entries(modules).map(([name, js]) =>
  JSON.stringify(name) + ':function(require,module,exports){\n' + js + '\n}').join(',\n') + '}'

function mount({platform, locale, hasEncoder}) {
  const cache = new Map()
  function use(key) {
    if (cache.has(key)) return cache.get(key)
    if (!Object.hasOwn(window.components,key)) throw Error('Unknown module ' + key)
    const record = {exports:{}}
    window.components[key](use, record, record.exports)
    cache.set(key, record.exports)
    return record.exports
  }
  const React = use('react')
  const h = React.createElement
  const root = use('react-dom/client').createRoot(document.querySelector('main'))
  const view = ({children,testID})=>h('div',{'data-testid':testID},children)
  const button = ({testID,label,disabled,onPress})=>h('button',{'data-testid':testID,onClick:onPress,disabled},label)
  const trace = window.trace = {
    links:[], media:[], cancelled:[], spoken:[], renders:0,
    codec:'mp4', reply:platform==='android'?'opened':'shared',
  }
  const still = locale==='sr'||locale==='en'
  const live = new Set()
  const encoder = {
    reserve:id=>{ live.add(id);return true },
    cancel:id=>{ if(live.delete(id))trace.cancelled.push(id) },
    addListener:()=>({remove(){}}),
    async render(id, data) {
      if(!live.has(id))throw Error('not reserved')
      trace.renders++
      const scene=JSON.parse(data)
      if(scene.frames.length!==150 || !scene.files['icons/dais'])throw Error('missing scene')
      const hero='wardrobe/knight-0'
      const figure=scene.frames[0].find(a=>a.key===(still?hero:hero+'-cheer'))
      if(!figure?.contacts?.length)throw Error('missing ground')
      if(still?scene.card!==undefined:scene.card?.uri!=='file:///cache/'+hero+'.webp')throw Error('wrong portrait')
      if(trace.codec==='pause')await new Promise(resolve=>{window.late=resolve})
      live.delete(id)
      if(trace.codec==='error')throw Error('simulated encoder error')
      const card=trace.codec==='png'
      return {url:'file:///cache/witlands-clips/0670f4c8-cd01-4834-94c2-5d95e17d1dce.'+(card?'png':'mp4'),
        bytes:16000,frames:card?1:150}
    },
    async share(url){
      trace.media.push(url)
      if(trace.reply==='pause')return new Promise(resolve=>{window.handoff=resolve})
      if(trace.reply==='error')throw Error('Simulated chooser error')
      return trace.reply
    },
  }
  cache.set('react-native',{View:view,Text:view,Platform:{OS:platform},
    AccessibilityInfo:{announceForAccessibility:value=>trace.spoken.push(value)},
    Share:{dismissedAction:'dismissed',async share(payload){
      trace.links.push(payload)
      return {action:platform==='android'?'shared':'dismissed'}
    }},
  })
  cache.set('expo',{requireOptionalNativeModule:()=>hasEncoder?encoder:null})
  cache.set('expo-asset',{Asset:{fromModule:key=>({downloadAsync:async()=>({localUri:'file:///cache/'+key+'.webp'})})}})
  cache.set('expo-linear-gradient',{LinearGradient:view})
  cache.set('./art',{art:new Proxy({}, {get:(_,prop)=>prop})})
  cache.set('./Chrome',{Back:button})
  cache.set('./Motion',{Frame:()=>null,useTimeline:()=>0})
  cache.set('./Realms',{SkyWorld:()=>null})
  cache.set('./ui',{CTA:button,Pic:()=>null,T:view,Tap:button,
    useScreen:()=>({w:320,h:568,calm:still,large:true,reduced:still})})
  const {Moment}=use('./Moment')
  window.draw=score=>root.render(h(Moment,{locale,title:'To Scale',game:'scale',score,mode:'daily',
    href:'witlands://play?game=scale',world:1,hero:'wardrobe/knight-0',exit:()=>{}}))
  window.draw(73)
}

async function verify(browser,platform,locale,hasEncoder) {
  const page=await browser.newPage()
  const errors=[]
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{errors.push('unexpected network');return route.abort()})
  try{
    await page.setContent('<main></main>')
    await page.addScriptTag({content:script})
    await page.evaluate(mount,{platform,locale,hasEncoder})
    const id=k=>page.getByTestId('moment-'+k)
    const tap=k=>id(k).click()
    const read=k=>page.evaluate(key=>window.trace[key],k)
    const update=state=>page.evaluate(s=>Object.assign(window.trace,s),state)
    const status=async expected=>{
      await page.waitForFunction(text=>document.querySelector('[data-testid=moment-status]')?.textContent===text,expected)
    }
    const copy=getMomentCopy(locale)
    const link=async()=>{
      assert.equal(await id('share').innerText(),copy.shareChallenge)
      await tap('share')
      await status(platform==='android'?copy.statusShared:copy.statusDismissed)
      const links=await read('links')
      const last=links.at(-1)
      assert.ok(last.message.includes('73/100'))
      assert.equal([last.message,last.url].join(' ').match(/witlands:\/\/play\?game=scale/g)?.length,1)
      assert.equal(!!last.url,platform==='ios')
    }
    await link()
    assert.equal(await id('copy').count(),0)
    if(!hasEncoder){
      assert.equal(await id('clip').count(),0)
      assert.equal(await id('native-url').innerText(),'witlands://play?game=scale')
      return
    }
    await update({codec:'pause'})
    await tap('clip')
    await page.waitForFunction(()=>window.late instanceof Function)
    await tap('cancel')
    await status(copy.statusCancelled)
    await page.evaluate(()=>window.late())
    assert.equal((await read('cancelled')).length,1)
    assert.equal((await read('media')).length,0)
    await update({codec:'error'})
    await tap('clip')
    await status(copy.statusFailed)
    await link()
    await update({codec:'mp4'})
    await tap('clip')
    await status(copy.statusShared)
    assert.equal(await id('clip').innerText(),copy.shareClip)
    assert.match((await read('media'))[0],/\.mp4$/)
    await link()
    assert.equal((await read('media')).length,1)
    await update({reply:'error'})
    await tap('clip')
    await status(copy.statusUnavailable)
    assert.equal(await id('clip').innerText(),copy.makeClip)
    await link()
    await update({codec:'png',reply:'pause'})
    await tap('clip')
    await page.waitForFunction(()=>window.handoff instanceof Function)
    assert.equal(await id('clip').innerText(),copy.shareCard)
    await tap('clip')
    await tap('share')
    const media=await read('media')
    assert.equal(media.length,3)
    assert.match(media[2],/\.png$/)
    assert.equal((await read('links')).length,4)
    // A late chooser completion belongs to the previous score.
    await page.evaluate(()=>window.draw(91))
    await page.waitForFunction(()=>document.querySelector('[data-testid=moment-score]')?.textContent.includes('91'))
    await page.evaluate(()=>window.handoff('shared'))
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    assert.equal(await id('status').textContent(),'')
    assert.equal(await id('clip').innerText(),copy.makeClip)
    if(platform==='ios')assert.ok((await read('spoken')).includes(copy.statusCancelled))
  }finally{
    await page.close()
    assert.deepEqual(errors,[])
  }
}
for (const [engine,platform] of [[chromium,'android'],[webkit,'ios']]){
  const browser=await engine.launch()
  try{
    for(const locale of ['en','bs','hr','sr'])for(const hasEncoder of [false,true]){
      await verify(browser,platform,locale,hasEncoder)
      console.log(engine.name(),platform,locale,hasEncoder?'encoder':'links only','PASS')
    }
  }finally{await browser.close()}
}
