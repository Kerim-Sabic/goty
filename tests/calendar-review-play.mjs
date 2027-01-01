// Private editorial files only. Fresh browser contexts and no live decisions.
import {chromium,webkit} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {buildCalendar,renderReviewHtml,START_DAY} from '../tools/calendar.mjs'

const startDay=process.env.CALENDAR_START||START_DAY
assert.match(startDay,/^\d{4}-\d\d-\d\d$/)
const dir='.cache/quality/amrudin/calendar/'+startDay
const {report}=await buildCalendar({startDay})
const source=await readFile('content/calendar/approvals.json','utf8')
const queue=report.reviewItems.filter(item=>item.category==='digraph-check')
assert.ok(queue.length)
await mkdir(dir,{recursive:true})
const file=dir+'/review.html'
await writeFile(file,renderReviewHtml(report,JSON.parse(source)))
const url=pathToFileURL(file).href

async function inspect(browser,width){
  const label=browser.browserType().name()+'-'+width
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'})
  const requests=[],errors=[]
  await context.route('**/*',route=>{
    if(route.request().url()===url)return route.continue()
    requests.push(route.request().resourceType())
    return route.abort()
  })
  const page=await context.newPage()
  page.on('pageerror',exc=>errors.push(exc.name))
  page.setDefaultTimeout(5000)
  try{
    await page.goto(url)
    const q=page.locator('#qSearch'),list=page.locator('#queueList')
    const cards=list.locator('.card')
    assert.equal(await cards.count(),report.reviewItems.length)
    await q.fill('digraph-check')
    assert.equal(await cards.count(),queue.length)
    if(width===390)await page.locator('#themeToggle').click()
    await list.screenshot({path:dir+'/'+label+'.png'})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' viewport overflow')
    let dates=0
    for(const item of queue){
      await q.fill('digraph-check')
      const card=cards.filter({has:page.locator('[data-qid="'+item.id+'"]')})
      const details=await card.locator('.meta').innerText()
      for(const {day,word} of item.evidence.plays){
        assert.ok(details.includes(day+' · '+word),label+' missing play date')
        dates++
      }
      const fits=await card.evaluate(el=>[...el.querySelectorAll('button,.meta,strong')].every(node=>{
        const r=node.getBoundingClientRect()
        return r.x>=0&&r.right<=innerWidth&&node.scrollWidth<=node.clientWidth+1
      }))
      assert.ok(fits,label+' inaccessible detail or action')
      await q.fill(item.days.at(-1))
      assert.equal(await card.count(),1,label+' date filter')
    }
    // A search field losing focus used to replace the button during the first click.
    const first=queue[0].id
    const action=kind=>page.locator('[data-qid="'+first+'"][data-qact="'+kind+'"]')
    const approvals=()=>page.evaluate(()=>localStorage.getItem('witlands.editorial.approvals.v1'))
    const initial=await approvals()
    await q.fill('digraph-check')
    await action('followup').click()
    assert.equal(await cards.count(),queue.length-1,'first click after typing')
    assert.equal(await approvals(),initial,'queue flag changed the answer ledger')
    await page.reload()
    await page.selectOption('#qStatus','needs_followup')
    assert.equal(await cards.count(),1,'lost flag on reload')
    const pending=page.waitForEvent('download')
    await page.click('#exportQueue')
    const download=await pending
    const data=JSON.parse(await readFile(await download.path(),'utf8'))
    assert.equal(data.schema,'witlands.review-queue.v1')
    assert.deepEqual(data.entries.filter(e=>e.status!=='open').map(e=>e.id),[first])
    assert.ok(data.entries.every(e=>Object.keys(e).every(k=>['id','game','category','locale','days','status'].includes(k))))
    await action('open').click()
    assert.equal(await cards.count(),0,'reopen')
    await page.selectOption('#qStatus','open')
    await action('reviewed').click()
    await page.reload()
    await page.selectOption('#qStatus','reviewed')
    assert.equal(await cards.count(),1)
    assert.equal(await approvals(),initial,'queue review changed the answer ledger')
    // A changed queue can reuse an item number but must start unmarked.
    const changed=structuredClone(report)
    changed.reviewItems.find(i=>i.id===first).days.pop()
    await page.setContent(renderReviewHtml(changed,JSON.parse(source)))
    assert.equal(await cards.count(),report.reviewItems.length,'obsolete mark carried forward')
    await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}})
    await q.fill('digraph-check')
    await action('followup').click()
    assert.match(await page.innerText('#queueStatus'),/Storage unavailable/)
    assert.equal(await cards.count(),queue.length-1,'session marks after storage failure')
    assert.deepEqual(requests,[])
    assert.deepEqual(errors,[])
    console.log(label,queue.length,'groups',dates,'scheduled instances')
  }finally{await context.close()}
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{for(const w of [390,1200])await inspect(browser,w)}
  finally{await browser.close()}
}
assert.equal(await readFile('content/calendar/approvals.json','utf8'),source)
