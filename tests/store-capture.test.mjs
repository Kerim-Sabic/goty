import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,writeFile,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {allowed,firstGuess,verifiedSet,scenes} from '../creative/store-screenshots/capture.mjs'
import {lockpick,lockpickLetters,lockpickView} from '../packages/game-core/lockpick.ts'
import {options} from '../tools/store-scenes.mjs'

test('Each Lockpick opening gives the player a clue and another turn',()=>{
  assert.deepEqual(Object.keys(firstGuess).sort(),['bs','en','hr','sr'])
  for(const [locale,word] of Object.entries(firstGuess)){
    const round=lockpick.generate(25,'easy',locale,'endless')
    const guess=lockpickLetters(word,locale)
    const solution=lockpickLetters(round.secrets[0],locale)
    const locks=guess.filter((letter,i)=>letter===solution[i]).length
    assert.equal(guess.length,5)
    assert.ok(locks>=1&&locks<5)
    assert.ok(lockpickView(round,[guess]))
  }
})

test('Capture only requests local files for the current guest export',()=>{
  const {origin}=options('8724')
  const permit=(url,method='GET')=>allowed({url:()=>url,method:()=>method},origin)
  assert(permit(origin+'/assets/test.webp'))
  assert.equal(permit(origin+'/_play'),false)
  assert.equal(permit(origin+'/_play/start'),false)
  assert.equal(permit(origin+'/asset','POST'),false)
  assert.equal(permit(options('8723').origin+'/asset'),false)
})

test('A stopped take is preserved, including an incomplete picture',async()=>{
  const home='.cache/campaign-inputs'
  await mkdir(home,{recursive:true})
  const root=await mkdtemp(join(home,'interrupted-'))
  const folder=join(root,'compact','en')
  assert.equal(await verifiedSet(root,'compact','en'),undefined)
  await mkdir(folder,{recursive:true})
  const first=join(folder,scenes[0]+'.png')
  await writeFile(first,'incomplete',{flag:'wx'})
  await assert.rejects(verifiedSet(root,'compact','en'),/CAPTURE_OUT/)
  const files=Object.fromEntries(scenes.map(scene=>[scene,{file:'compact/en/'+scene+'.png'}]))
  await writeFile(join(folder,'manifest.json'),JSON.stringify({name:'compact',lang:'en',guess:'petal',files}),{flag:'wx'})
  await assert.rejects(verifiedSet(root,'compact','en'),assert.AssertionError)
  assert.equal(await readFile(first,'utf8'),'incomplete')
})
