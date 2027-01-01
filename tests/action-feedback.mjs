// Node + serial Chromium. Fresh guest, fixed allowlist of local preview controls.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {probe} from './playback-probe.mjs'

const [port='8596',flag]=process.argv.slice(2)
assert.ok(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535)
const base='http://127.0.0.1:'+port+'/',baseline=flag==='--before'
const out='.cache/quality/cipher/action-feedback'
await mkdir(out,{recursive:true})
const browser=await chromium.launch()
const rows=[],issues=[],errors=[],blocked=[]
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'en',hasTouch:true,isMobile:true,serviceWorkers:'block'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>{
   const req=r.request()
   if(req.method()==='GET'&&req.url().startsWith(base))return r.continue()
   blocked.push(req.method()+' '+new URL(req.url()).pathname)
   return r.abort()
 })
 await ctx.addInitScript(probe,{record:false})
 await ctx.addInitScript(()=>{
   window.contacts=[]
   for(const type of ['pointerdown','pointerup','pointercancel','click','keydown','keyup']){
     addEventListener(type,e=>contacts.push({type,at:performance.now(),repeat:e.repeat,
       target:e.target.closest?.('[role=button],[role=switch]')?.dataset.testid}),true)
   }
 })
 const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p)
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 const id=k=>p.getByTestId(k)
 const button=name=>p.getByRole('button',{name,exact:true})
 const guest=()=>p.evaluate(()=>{
   const {owned,xp,rounds,role,skin,wishlist=[]}=JSON.parse(localStorage.getItem('witlands.journey.2')).save
   return {owned,xp,rounds,role,skin,wishlist}
 })
 const frames=ms=>p.evaluate(ms=>new Promise(done=>{
   const t=performance.now()
   function sample(){if(performance.now()-t>=ms)done();else requestAnimationFrame(sample)}
   requestAnimationFrame(sample)
 }),ms)
 const dispatch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y,id:1}]})
 async function exercise(label,target,action,expected,attr='aria-pressed',after){
   const el=typeof target==='string'?id(target):target
   await el.waitFor()
   await el.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}))
   if(['Space','Enter','held','heldEnter'].includes(action))await el.focus()
   await frames(135)
   const before=await el.getAttribute(attr)
   const {x,y,hit}=await el.evaluate(e=>{
     const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
     return {x,y,hit:e.contains(document.elementFromPoint(x,y))}
   })
   assert.ok(hit,label+' covered')
   const scroll=()=>id('offers').evaluate(e=>e.scrollTop)
   const initial=action==='scroll'?await scroll():0
   await el.evaluate((e,attr)=>{
     window.changes=[]
     window.obs=new MutationObserver(rs=>rs.forEach(r=>changes.push({old:r.oldValue,to:e.getAttribute(attr)})))
     obs.observe(e,{attributeFilter:[attr],attributeOldValue:true})
     window.played.length=0
     contacts.length=0
   },attr)
   if(action==='double'){
     await p.touchscreen.tap(x,y)
     await frames(110)
     assert.ok(await el.evaluate((e,{x,y})=>e.contains(document.elementFromPoint(x,y)),{x,y}),label+' shifted')
     await p.touchscreen.tap(x,y)
   }else if(action==='cancel'||action==='scroll'||action==='hold'){
     await dispatch('touchStart',x,y)
     await frames(175)
     if(action==='hold')await dispatch('touchEnd')
     else if(action==='cancel')await dispatch('touchCancel')
     else{
       for(let i=1;i<=7;i++)await dispatch('touchMove',x,y-i*15)
       await dispatch('touchEnd')
     }
   }else if(action==='touch')await p.touchscreen.tap(x,y)
   else if(action==='held'||action==='heldEnter'){
     const key=action==='held'?'Space':'Enter'
     await p.keyboard.down(key)
     await frames(120)
     await p.keyboard.down(key)
     await p.keyboard.up(key)
   }else await p.keyboard.press(action)
   await frames(360)
   const event=await p.evaluate(()=>{obs.disconnect();return {voices:played.slice(),contacts,changes}})
   const actual=event.voices.filter(v=>/^(button|back|key-)/.test(v.name))
   const kinds=actual.map(v=>v.name.replace(/-\d+$/,''))
   const ends=event.contacts.filter(c=>c.type==='pointerup'||c.type==='pointercancel')
   const early=actual.some((v,i)=>ends[i]&&v.at<ends[i].at)
   assert.deepEqual(errors,[],label+' page error '+errors.join(', '))
   const value=after==null?null:await el.getAttribute(attr)
   const moved=action==='scroll'?(await scroll())-initial:0
   const row={label,action,expected,before,value,early,moved,...event}
   rows.push(row)
   const problems=[]
   if(kinds.join(',')!==(action==='double'?[expected,expected].join(','):expected??''))problems.push('routing')
   if(early)problems.push('early')
   if(after!=null&&value!==String(after))problems.push('state')
   if(after!=null&&event.changes.length!==(action==='double'?2:before===String(after)?0:1))problems.push('changes')
   if(action==='scroll'&&moved<=0)problems.push('no movement')
   if(['scroll','cancel'].includes(action)&&(!event.contacts.some(c=>c.type==='pointercancel')||event.contacts.some(c=>c.type==='click')))problems.push('cancel')
   if(action.startsWith('held')&&!event.contacts.some(c=>c.repeat))problems.push('repeat missing')
   const clicks=event.contacts.filter(c=>c.type==='click').length
   if(action==='double'?clicks!==2:clicks>1)problems.push('click count')
   if(problems.length)issues.push([label,...problems])
   console.log(label,action,before,'->',value,event.voices.map(v=>v.name).join(',')||'-',early?'early':'',moved||'',problems.join('/'))
 }
 await p.goto(base)
 await id('drop').waitFor({timeout:18000})
 await id('size-plus').tap()
 await id('drop').tap()
 await id('tab-Hero').waitFor()
 const initial=await guest()
 assert.deepEqual(initial.owned,[])
 await button('Settings').tap()
 const toggle=(name,key,how,value,voice='key-toggle')=>exercise(name,'toggle-'+key,how,voice,'aria-checked',value)
 await toggle('switch cancel','reduced','cancel',false,null)
 await toggle('switch touch','reduced','touch',true)
 await toggle('switch held space','reduced','held',false)
 await toggle('switch held enter','reduced','heldEnter',true)
 if(await id('toggle-reduced').getAttribute('aria-checked')==='true')await toggle('switch reset','reduced','touch',false)
 await toggle('switch enter','calm','Enter',true)
 assert.equal(await id('toggle-alerts').getAttribute('aria-disabled'),'true')
 await toggle('disabled','alerts','touch',false,null)
 await toggle('calm off','calm','touch',false)
 const select=(name,k,how,voice,value=true)=>exercise(name,k,how,voice,'aria-pressed',value)
 await select('language cancel',button('Hrvatski'),'cancel',null,false)
 await toggle('mute','sound','touch',false,null)
 await toggle('muted change','reduced','touch',true,null)
 await toggle('muted reset','reduced','Space',false,null)
 await toggle('unmute','sound','Enter',true,null)
 await select('same language',button('English'),'touch',null)
 await select('language touch',button('Hrvatski'),'touch','key-mode')
 await select('language enter',button('English'),'Enter','key-mode')
 await id('back-map').tap()
 await id('tab-Hero').tap()
 await id('hero-shop').tap()
 await id('storefront').waitFor()
 assert.equal(await p.locator('[data-testid=shop-confirm],[data-testid=shop-action]').count(),0)
 await select('shop cancel','section-heroes','cancel',null,false)
 await select('shop tab','section-heroes','touch','key-mode')
 await select('shop same','section-heroes','touch',null)
 await select('shop scroll','shop-compare','scroll',null,false)
 await select('shop compare','shop-compare','touch','key-toggle')
 await select('shop compare enter','shop-compare','Enter','key-toggle',false)
 await select('save local','shop-save','touch','key-toggle')
 await select('unsave local','shop-save','Space','key-toggle',false)
 await select('product cancel','product-divine-mage','cancel',null,false)
 await select('product hold','product-divine-mage','hold','key-info')
 await select('shop same after preview','section-heroes','touch',null)
 const product=p.locator('[data-testid^=product-][aria-pressed=true]')
 rows.at(-1).selection=await product.getAttribute('data-testid')
 if(rows.at(-1).selection!=='product-divine-mage')issues.push(['active tab reset product',rows.at(-1).selection])
 await select('shop tab space','section-featured','Space','key-mode')
 await exercise('back','shop-back','touch','key-dismiss')
 await id('hero-keepers').tap()
 await id('petal-wardrobe').waitFor()
 const family=await p.locator('[data-testid=petal-cloud][aria-pressed=true],[data-testid=petal-canal][aria-pressed=true],[data-testid^=family-][aria-pressed=true]').getAttribute('data-testid')
 await select('wardrobe same',family,'touch',null)
 const other=family==='family-meridian'?'petal-canal':'family-meridian'
 await select('wardrobe family',other,'Enter','key-mode')
 await select('wardrobe cancel','petal-2','cancel',null,false)
 await select('wardrobe outfit','petal-2','touch','key-card')
 await select('wardrobe same outfit','petal-2','touch',null)
 await select('wardrobe keyboard','petal-3','Space','key-card')
 await select('wardrobe rapid pair','petal-compare','double','key-toggle',false)
 await select('wardrobe compare','petal-compare','touch','key-toggle')
 await select('wardrobe companion','petal-companion','Enter','key-toggle')
 await exercise('wardrobe close','petal-return','touch','key-dismiss')
 await id('hero-keepers').waitFor()
 assert.deepEqual(await guest(),initial)
 assert.deepEqual(errors,[])
 console.log('rows',rows.length,'deviations',issues.length,'blocked',blocked.length)
 if(!baseline)assert.deepEqual(issues,[])
}finally{
 await browser.close()
 await writeFile(out+'/'+port+'.json',JSON.stringify({rows,issues,errors,blocked},null,1))
}
