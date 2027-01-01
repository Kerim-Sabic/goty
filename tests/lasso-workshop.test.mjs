import test from 'node:test'
import assert from 'node:assert/strict'
import bank from '../content/lasso/groups.json' with {type:'json'}
import {DOMAINS,LOCALES,MAX_LETTERS} from '../content/lasso/build.mjs'
import {lasso,lassoView,lassoNear,lassoRefusal,lassoSolution,lassoScore} from '../packages/game-core/lasso.ts'
import {generateLassoWorkshop as deal,workshopTables,workshopExplanation as explain,
  LASSO_WORKSHOP_VERSION} from '../packages/game-core/lassoWorkshop.ts'

const lines=[[0,5,10,15],[3,6,9,12]]
for(let n=0;n<4;n++)lines.push([0,1,2,3].map(i=>n*4+i),[0,1,2,3].map(i=>n+i*4))
const lower=s=>s.toLowerCase()
// The published bank is intentionally finite. Add plausible secondary readings
// independently of the family that supplied each tile, including removed words.
const anatomy={
  en:'atlas chest bone colon jaw intestine eye hip eyelid',
  bs:'atlas oko kapak kuk crijevo vilica',
  hr:'atlas oko kapak kuk crijevo vilica',
  sr:'атлас око капак кук црево вилица'
}
const birds={en:'kite peacock kiwi',bs:'paun kivi',hr:'paun kivi',sr:'паун киви'}
const animals={en:'kite fox peacock lizard',bs:'zmaj lisica paun gušter',hr:'zmaj lisica paun gušter',sr:'змај лисица паун гуштер'}
test('1753603851 • the original Bosnian body quartet is detected and removed',()=>{
  const old='Vuna Pila Žica Radar Rječnik Roman Oko Kuk Film Zupčanik Dnevnik Časopis Grablje Crijevo Viljuška Kapak'
  const matches=words=>words.map(lower).filter(w=>anatomy.bs.split(' ').includes(w))
  assert.deepEqual(matches(old.split(' ')),['oko','kuk','crijevo','kapak'])
  assert.ok(matches(deal(1753603851,'bs').words).length<4)
})
for(const locale of LOCALES){
  const tables=workshopTables(locale)
  const families=tables.flat()
  test(locale+' • secondary readings across all families in each full pool',()=>{
    const body=bank[locale].find(g=>g.id==='body')
    const parts=new Set([...body.words,...body.also,...anatomy[locale].split(' ')])
    for(const table of tables){
      const pool=table.flatMap(g=>g.words)
      const matches=pool.filter(w=>parts.has(w))
      assert.ok(matches.length<4,matches.join(' '))
      assert.ok(pool.filter(w=>birds[locale].split(' ').includes(w)).length<4)
      // A second interpretation wholly within the tail family cannot steal a tile.
      for(const g of table.filter(g=>g.id!=='tail'))
        assert.ok(!g.words.some(w=>animals[locale].split(' ').includes(w)||birds[locale].split(' ').includes(w)))
    }
    if(locale!=='en'){
      const mirror=families.find(g=>g.id==='mirror')
      for(const w of locale==='sr'?['кајак','невен']:['kajak','neven'])assert.ok(mirror.words.includes(w))
    }
  })
  test(locale+' • cold starts, 15 distinct omissions, three-visit balance and cycle seams',()=>{
    for(const index of [0,1,2]){
      const table=tables[index]
      const sets=new Set()
      for(const cycle of [-2,-1,0,1,2,19088743]){
        const start=cycle*45+index
        const omitted=Array.from({length:16},(_,k)=>{
          const round=deal(start+(k-1)*3,locale)
          const visible=new Set(round.words.map(lower))
          return table.map(g=>g.words.filter(w=>!visible.has(w)))
        })
        for(let i=0;i<4;i++){
          const pairs=omitted.map(v=>v[i])
          assert.equal(new Set(pairs.slice(1).map(pair=>pair.join())).size,15)
          for(let j=1;j<=15;j++){
            assert.equal(pairs[j].length,2)
            assert.ok(pairs[j].every(w=>!pairs[j-1].includes(w)))
            if(j%3===0)assert.equal(new Set(pairs.slice(j-2,j+1).flat()).size,6)
          }
        }
        sets.add(JSON.stringify(omitted.slice(1)))
      }
      assert.equal(sets.size,6)
    }
  })
  const alphabet=locale==='en'?/^[a-z]+$/:locale==='sr'?/^[абвгдђежзијклљмнњопрстћуфхцчџш]+$/:/^[a-zčćđšž]+$/
  test(locale+' • 12 families, 72 tiles, no fourth legacy match in any full pool',()=>{
    assert.equal(tables.length,3)
    assert.equal(new Set(families.map(g=>g.id)).size,12)
    assert.equal(new Set(families.map(g=>g.name)).size,12)
    assert.equal(new Set(families.flatMap(g=>g.words)).size,72)
    for(const family of families){
      assert.ok(DOMAINS.includes(family.domain))
      assert.equal(family.words.length,6)
      assert.ok(family.name.trim()&&family.explanation.trim())
      assert.ok(!bank[locale].some(g=>g.id===family.id||g.name===family.name))
      for(const word of family.words){
        assert.match(word,alphabet)
        assert.equal(word.normalize('NFC'),word)
        assert.ok(word.length<=MAX_LETTERS,word)
      }
    }
    const hidden={en:'one',bs:'tri',hr:'tri',sr:'три'}[locale]
    for(const table of tables){
      assert.equal(table.length,4)
      const pool=table.flatMap(g=>g.words)
      for(const group of bank[locale]){
        const matches=pool.filter(w=>group.words.includes(w)||group.also.includes(w))
        assert.ok(matches.length<4,group.id+' '+matches.join(' '))
      }
      for(const group of table)for(const word of group.words){
        assert.equal(word===[...word].reverse().join(''),group.id==='mirror',word)
        assert.equal(word.includes(hidden),group.id==='numeral',word)
      }
    }
  })
  test(locale+' • 1500 seeds, all 15 subsets per family, no complete line, private only',()=>{
    const seen=new Map(families.map(g=>[g.id,new Set()]))
    for(let seed=0;seed<1500;seed++){
      const round=deal(seed,locale),calm=deal(seed,locale,true)
      const next=deal(seed+3,locale)
      assert.equal(round.words.filter(w=>next.words.includes(w)).length,8)
      assert.equal(new Set([...round.words,...next.words]).size,24)
      assert.deepEqual(round,deal(seed,locale))
      assert.deepEqual(calm,{...round,timed:false})
      assert.ok(round.timed&&Object.isFrozen(round.words)&&Object.isFrozen(round.groups))
      assert.equal(round.version,LASSO_WORKSHOP_VERSION)
      assert.equal(round.mode,'endless')
      assert.equal(new Set(round.words).size,16)
      assert.deepEqual(round.groups.map(g=>g.id).sort(),tables[seed%3].map(g=>g.id).sort())
      for(const group of round.groups){
        const entry=families.find(f=>f.id===group.id)
        const words=group.members.map(i=>lower(round.words[i]))
        assert.ok(words.length===4&&words.every(w=>entry.words.includes(w)))
        assert.equal(group.name,entry.name)
        assert.ok(!lines.some(line=>line.every(i=>group.members.includes(i))))
        seen.get(group.id).add(words.sort().join(' '))
      }
      const moves=lassoSolution(round)
      const view=lassoView(round,moves.pulls)
      assert.ok(view.solved&&view.taken.every(Boolean))
      assert.equal(lassoScore(round,view,120000),80)
      assert.equal(lassoScore(calm,view,120000),100)
      for(const board of [round,calm]){
        const input={round:board,moves,elapsedMs:120000}
        assert.equal(lasso.validate(input),false)
        assert.equal(lasso.score(input),0)
      }
    }
    for(const [id,sets] of seen)assert.equal(sets.size,15,id)
  })
  test(locale+' • explanations require committed bundles, including after a miss or a loss',()=>{
    for(const seed of [0,1,2,-1,Number.MAX_SAFE_INTEGER]){
      const round=deal(seed,locale)
      const {pulls}=lassoSolution(round)
      const misses=pulls[1].map(i=>[...pulls[0].slice(0,3),i])
      assert.equal(lassoNear(round,misses[0]),3)
      assert.equal(lassoRefusal(round,[misses[0]],[...misses[0]].reverse()),'repeat')
      assert.ok(lassoView(round,misses).over)
      for(let i=0;i<4;i++){
        for(const history of [[],[misses[0]],misses,[pulls[i],pulls[i]]])
          assert.equal(explain(round,history,i),undefined)
        const history=[misses[0],pulls[i]]
        for(let j=0;j<4;j++)assert.equal(explain(round,history,j),
          i===j?families.find(g=>g.id===round.groups[i].id).explanation:undefined)
      }
    }
  })
}
test('published fixture still validates, workshop rejects malformed inputs',()=>{
  const round=lasso.generate(241,'medium','en')
  assert.deepEqual(round.words,'Scooter Shelf Tram Onion Bench Ant Van Lettuce Sofa Locust Wasp Tractor Hornet Turnip Spinach Table'.split(' '))
  const moves=lassoSolution(round)
  assert.ok(lasso.validate({round,moves,elapsedMs:25000}))
  assert.equal(lasso.score({round,moves,elapsedMs:25000}),100)
  assert.equal(explain(round,moves.pulls,0),undefined)
  for(const args of [[0.5,'en'],[0,'fr'],[0,'en','daily']])assert.throws(()=>deal(...args),RangeError)
})
