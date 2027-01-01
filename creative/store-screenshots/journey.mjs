// One browser context at a time, without the play endpoint.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {options,capture} from '../../tools/store-scenes.mjs'

const [port,dir]=process.argv.slice(2)
if(!port||!dir)throw Error('Pass loopback port and fresh output folder')
const {origin,runs}=options(port)
await mkdir(dir)
const browser=await chromium.launch()
try {
 const rows=[]
 for (const run of runs.filter(r=>r.name!=='iphone-medium')){
   rows.push(await capture(browser,dir,origin,run))
 }
 await writeFile(join(dir,'manifest.json'),JSON.stringify({engine:browser.version(),rows},null,2)+'\n',{flag:'wx'})
} finally {await browser.close()}
