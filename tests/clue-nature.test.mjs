import assert from 'node:assert/strict'
import test from 'node:test'
import original from '../content/cluefall/questions.json' with {type:'json'}
import nature from '../content/cluefall/nature.json' with {type:'json'}

const locales=['en','bs','hr','sr']
const groups=Map.groupBy(nature,q=>q.topic)
const norm=s=>s.normalize('NFD').toLowerCase().replace(/[^\p{L}]/gu,'')
const keys=o=>Object.keys(o).sort()

test('three six-card topics with the original schema and no reused answers',()=>{
  assert.deepEqual([...groups.keys()],['trees','minerals','rivers'])
  assert.equal(nature.length,18)
  const ids=new Set(),names=new Map()
  for(const q of [...original,...nature]){
    assert(!ids.has(q.id),q.id)
    ids.add(q.id)
    for(const label of [...Object.values(q.name),...q.aliases]){
      const key=norm(label)
      assert(key&&(!names.has(key)||names.get(key)===q.id),label)
      names.set(key,q.id)
    }
  }
  for(const q of nature){
    assert.deepEqual(keys(q),keys(original[0]))
    assert.match(q.id,/^[a-z]+(-[a-z]+)*$/)
    assert(q.aliases.length&&q.sources.length)
    for(const url of q.sources)assert.equal(new URL(url).protocol,'https:')
    for(const field of [q.name,q.lines,q.why])assert.deepEqual(keys(field),keys(original[0].name))
    for(const l of locales){
      assert.equal(q.lines[l].length,3)
      for(const s of [q.name[l],...q.lines[l],q.why[l]]){
        assert(s.trim()&&s.trim().normalize('NFC')===s&&s.length<=64,s)
        assert.doesNotMatch(s,l==='sr'?/\p{Script=Latin}/u:/\p{Script=Cyrillic}/u)
      }
      for(const line of q.lines[l]){
        assert(line.length<=46,line)
        for(const peer of groups.get(q.topic)){
          for(const label of [peer.name[l],...peer.aliases])assert(!norm(line).includes(norm(label)),line+' / '+label)
        }
      }
    }
  }
})

// Independent editorial anchors for the deciding clue. These catch swapped
// translations and a reused identifying detail, not factual accuracy by themselves.
const anchors={
  'silver-birch':/silvery|srebrn|сребрн/i,
  'pedunculate-oak':/acorn|žir|жир/i,
  'horse-chestnut':/shiny|sjajn|сјајн/i,
  'common-beech':/triangular|trobrid|тробрид/i,
  'scots-pine':/pairs|u paru|у пару/i,
  'common-yew':/red cup|crvenu čašicu|црвену чашицу/i,
  halite:/salt|zovu so|зову со/i,
  quartz:/amethyst|ametist|аметист/i,
  gypsum:/drywall|suhu gradnju|суву градњу/i,
  diamond:/ten\b|10/i,
  graphite:/pencil|olovke|оловке/i,
  pyrite:/gold|zlatom|златом/i,
  danube:/Budapest|Budimpeštu|Будимпешту/i,
  sava:/Zagreb|Загреб/i,
  drina:/Tara|Тара/i,
  neretva:/Mostar|Мостар/i,
  nile:/Cairo|Kaira|Каира/i,
  amazon:/more water|više vode|више воде/i,
}
test('every localized final clue distinguishes its answer in every three-rival panel',()=>{
  let panels=0
  for(const group of groups.values())for(const l of locales){
    assert.equal(group.length,6)
    assert.equal(new Set(group.flatMap(q=>q.lines[l].map(norm))).size,18)
    for(const q of group){
      const rivals=group.filter(p=>p!==q)
      for(let i=0;i<3;i++)for(let j=i+1;j<4;j++)for(let k=j+1;k<5;k++){
        const panel=[q,rivals[i],rivals[j],rivals[k]]
        assert.equal(new Set(panel.map(p=>norm(p.name[l]))).size,4)
        assert.deepEqual(panel.filter(p=>anchors[p.id].test(q.lines[l][2])).map(p=>p.id),[q.id],q.id+' '+l)
        panels++
      }
    }
  }
  assert.equal(panels,720)
})
