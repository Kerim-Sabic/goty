import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dailySeed} from '../packages/game-core/common.ts'
import {lasso,lassoView,lassoRefusal,lassoNear,lassoSpeed,lassoScore,lassoSolution,LASSO_VERSION,LASSO_ROPES} from '../packages/game-core/lasso.ts'
import {build,LOCALES,DOMAINS,MAX_LETTERS} from '../content/lasso/build.mjs'

const bank=JSON.parse(readFileSync(new URL('../content/lasso/groups.json',import.meta.url),'utf8'))
const levels=['easy','medium','hard'],modes=['daily','endless','duel','war']
const sorted=list=>[...list].sort((a,b)=>a-b)
const play=(round,pulls,elapsedMs=5000)=>({round,moves:{pulls},elapsedMs})
const wire=value=>JSON.parse(JSON.stringify(value))
// Four words that are not a group, taken from groups not yet bundled. k = 0..3 gives four different sets.
const wrong=(round,k=0,done=[])=>{
  const open=round.groups.filter((_,n)=>!done.includes(n)).map(g=>g.members)
  assert.ok(open.length>1,'no wrong pull is left')
  return open.length>2?[open[0][0],open[0][1],open[1][k],open[2][0]]:[open[0][0],open[0][1],open[1][k],open[1][(k+1)%4]]
}

test('the bank is the checked build: 33 categories, plain words, one home per word',()=>{
  assert.deepEqual(bank,build())
  for(const locale of LOCALES){
    const groups=bank[locale],seen=new Map()
    assert.equal(groups.length,33)
    for(const group of groups){
      assert.ok(group.words.length>=6,locale+' '+group.id)
      assert.ok(group.name.length>0&&DOMAINS.includes(group.domain))
      for(const word of group.words){
        assert.equal(word,word.toLowerCase().normalize('NFC'))
        assert.ok([...word].length<=MAX_LETTERS,word)
        assert.match(word,locale==='sr'?/^[Ѐ-ӿ]+$/:locale==='en'?/^[a-z]+$/:/^[a-zčćđšž]+$/)
        assert.ok(!seen.has(word),locale+' '+word+' twice')
        seen.set(word,group.id)
      }
    }
    for(const group of groups){
      for(const word of group.also)assert.ok(seen.has(word)&&seen.get(word)!==group.id,locale+' '+group.id+' also '+word)
      for(const other of group.clash)assert.ok(groups.find(g=>g.id===other).clash.includes(group.id))
    }
    if(locale==='sr')assert.match(groups.map(g=>g.name).join(''),/^[Ѐ-ӿ ]+$/)
    for(const domain of DOMAINS)assert.ok(groups.filter(g=>g.domain===domain).length>=3)
  }
  // Declared double meanings really are kept apart.
  assert.ok(bank.en.find(g=>g.id==='birds').also.includes('rook'))
  assert.ok(bank.bs.find(g=>g.id==='chess').also.includes('konj'))
  assert.deepEqual(bank.hr.find(g=>g.id==='trees').clash,['fruit','nuts'])
})

test('a board is sixteen words in four groups of four, the same for the same seed',()=>{
  const round=lasso.generate(25,'easy','en','endless')
  assert.equal(round.version,LASSO_VERSION)
  assert.equal(round.timed,true)
  assert.equal(round.words.length,16)
  assert.equal(new Set(round.words).size,16)
  assert.equal(round.groups.length,4)
  assert.deepEqual(sorted(round.groups.flatMap(g=>g.members)),[...Array(16).keys()])
  for(const group of round.groups)assert.equal(group.members.length,4)
  for(const word of round.words)assert.equal(word[0],word[0].toUpperCase())
  assert.deepEqual(lasso.generate(25,'easy','en','endless'),round)
  assert.notDeepEqual(lasso.generate(26,'easy','en','endless').words,round.words)
  assert.notDeepEqual(lasso.generate(25,'easy','hr','endless').words,round.words)
  // The mode travels with the round but does not change the board.
  assert.deepEqual(lasso.generate(25,'easy','en','war').words,round.words)
  assert.equal(lasso.generate(25,'easy','en','endless','calm').timed,false)
  assert.deepEqual(lasso.generate(25,'easy','en','endless','calm').words,round.words)
  assert.ok(Object.isFrozen(round)&&Object.isFrozen(round.words)&&Object.isFrozen(round.groups)&&Object.isFrozen(round.groups[0].members))
  assert.throws(()=>lasso.generate(1,'easy','de'),RangeError)
  assert.throws(()=>lasso.generate(1,'brutal','en'),RangeError)
  const today=dailySeed('lasso','2026-12-31')
  assert.deepEqual(lasso.generate(today,'medium','sr','daily'),lasso.generate(today,'medium','sr','daily'))
  assert.match(lasso.generate(today,'medium','sr','daily').words.join(''),/^[Ѐ-ӿ]+$/)
})

test('pulls: a right one bundles, a wrong one snaps a rope, refused ones cost nothing',()=>{
  const round=lasso.generate(3,'medium','en','endless')
  const [a,b,c,d]=round.groups.map(g=>[...g.members])
  let view=lassoView(round,[])
  assert.deepEqual([view.bundled,view.mistakes,view.ropes,view.solved,view.over],[[],0,LASSO_ROPES,false,false])
  view=lassoView(round,[[...b].reverse()])
  assert.deepEqual(view.bundled,[1])
  assert.deepEqual(view.hits,[1])
  assert.deepEqual(view.taken.map((t,i)=>t?i:-1).filter(i=>i>=0),sorted(b))
  const miss=wrong(round)
  view=lassoView(round,[b,wrong(round,0,[1])])
  assert.deepEqual([view.bundled,view.mistakes,view.ropes,view.hits],[[1],1,3,[1,null]])
  assert.equal(lassoView(round,[b,miss]),null)
  assert.equal(lassoNear(round,[a[0],a[1],a[2],c[0]]),3)
  assert.equal(lassoNear(round,miss),2)
  assert.equal(lassoRefusal(round,[],[a[0],a[1],a[2]]),'count')
  assert.equal(lassoRefusal(round,[],[a[0],a[1],a[2],a[2]]),'count')
  assert.equal(lassoRefusal(round,[],[a[0],a[1],a[2],16]),'count')
  assert.equal(lassoRefusal(round,[],[a[0],a[1],a[2],1.5]),'count')
  assert.equal(lassoRefusal(round,[b],[b[0],a[1],a[2],a[3]]),'taken')
  assert.equal(lassoRefusal(round,[miss],[...miss].reverse()),'repeat')
  assert.equal(lassoRefusal(round,[a,b,c,d],a),'over')
  assert.equal(lassoRefusal(round,[miss],a),null)
  assert.equal(lassoView(round,[miss,miss]),null)
  assert.equal(lassoView(round,[a,a]),null)
  const solved=lassoView(round,[a,b,c,d])
  assert.deepEqual([solved.bundled,solved.solved,solved.over,solved.mistakes],[[0,1,2,3],true,true,0])
  const lost=lassoView(round,[a,...[0,1,2,3].map(k=>wrong(round,k,[0]))])
  assert.deepEqual([lost.bundled,lost.solved,lost.over,lost.mistakes,lost.ropes],[[0],false,true,4,0])
})

test('score: 20 a group, 5 off a snapped rope, 20 for speed from 30 down to 120 seconds',()=>{
  const round=lasso.generate(11,'hard','bs','duel'),{pulls}=lassoSolution(round)
  const score=(list,ms,r=round)=>lasso.score(play(r,list,ms))
  assert.deepEqual([0,29_999,30_000,75_000,97_500,120_000,600_000].map(lassoSpeed),[20,20,20,10,5,0,0])
  assert.equal(score(pulls,0),100)
  assert.equal(score(pulls,30_000),100)
  assert.equal(score(pulls,75_000),90)
  assert.equal(score(pulls,120_000),80)
  assert.equal(score(pulls,3_600_000),80)
  assert.equal(score([wrong(round),...pulls],30_000),95)
  assert.equal(score([wrong(round,0),wrong(round,1),wrong(round,2),...pulls],20_000),85)
  assert.equal(score([wrong(round,0),wrong(round,1),wrong(round,2),...pulls],200_000),65)
  // Four snapped ropes end it. Speed points only come with the last bundle.
  const four=(done=[])=>[0,1,2,3].map(k=>wrong(round,k,done))
  assert.equal(score(four(),1000),0)
  assert.equal(score([pulls[0],...four([0])],1000),0)
  assert.equal(score([pulls[0],pulls[1],...four([0,1])],1000),20)
  assert.equal(score([wrong(round,0),pulls[0],pulls[1],pulls[2],pulls[3]],1000),95)
  // A calm round has no clock: the speed points come with the last bundle.
  assert.equal(lasso.generate(11,'hard','bs','duel','calm').timed,true)
  const calm=lasso.generate(11,'hard','bs','endless','calm')
  assert.equal(calm.timed,false)
  assert.equal(score(lassoSolution(calm).pulls,3_600_000,calm),100)
  assert.equal(score([wrong(calm),...lassoSolution(calm).pulls],3_600_000,calm),95)
  assert.equal(lassoScore(calm,lassoView(calm,[lassoSolution(calm).pulls[0]]),1000),20)
})

test('10,000 boards in four languages each have exactly one solution and are solved from the bank',()=>{
  const shapes={easy:['1,1,1,1'],medium:['1,1,2'],hard:['1,3','2,2','4']}
  const used=Object.fromEntries(LOCALES.map(l=>[l,new Map()])),patterns=new Map(),boards=new Set()
  const fits=Object.fromEntries(LOCALES.map(locale=>{
    const map=new Map()
    bank[locale].forEach((group,n)=>{for(const word of [...group.words,...group.also])map.set(word,[...(map.get(word)??[]),n])})
    return [locale,map]
  }))
  let calm=0
  for(let seed=0;seed<10_000;seed++){
    const locale=LOCALES[seed%4],difficulty=levels[seed%3],mode=modes[Math.floor(seed/4)%4],variant=seed%7===0?'calm':undefined
    const round=lasso.generate(seed,difficulty,locale,mode,variant),groups=bank[locale]
    if(!round.timed){calm++;assert.equal(mode,'endless')}
    const words=round.words.map(word=>word.toLowerCase())
    assert.equal(new Set(words).size,16)
    assert.deepEqual(sorted(round.groups.flatMap(g=>g.members)),[...Array(16).keys()])
    const chosen=round.groups.map(group=>groups.findIndex(g=>g.id===group.id))
    assert.equal(new Set(chosen).size,4)
    round.groups.forEach((group,n)=>{
      assert.equal(group.name,groups[chosen[n]].name)
      for(const i of group.members)assert.ok(groups[chosen[n]].words.includes(words[i]),seed+' '+words[i])
    })
    for(const a of chosen)for(const b of chosen)assert.ok(!groups[a].clash.includes(groups[b].id),seed+' clash')
    const shape=[...chosen.reduce((m,n)=>m.set(groups[n].domain,(m.get(groups[n].domain)??0)+1),new Map()).values()].sort().join(',')
    assert.ok(shapes[difficulty].includes(shape),seed+' '+difficulty+' '+shape)
    patterns.set(shape,(patterns.get(shape)??0)+1)
    // No row or column is a ready-made group.
    const home=Array(16);round.groups.forEach((group,n)=>{for(const i of group.members)home[i]=n})
    for(let i=0;i<4;i++){
      assert.ok(new Set([0,1,2,3].map(j=>home[i*4+j])).size>1,seed+' row')
      assert.ok(new Set([0,1,2,3].map(j=>home[j*4+i])).size>1,seed+' column')
    }
    // One solution: of all 1,820 sets of four words, only the four groups fit a single
    // category of the whole bank, counting every declared double meaning.
    const where=words.map(word=>fits[locale].get(word))
    const found=[]
    for(let a=0;a<16;a++)for(let b=a+1;b<16;b++){
      const ab=where[a].filter(n=>where[b].includes(n))
      if(!ab.length)continue
      for(let c=b+1;c<16;c++){
        const abc=ab.filter(n=>where[c].includes(n))
        if(!abc.length)continue
        for(let d=c+1;d<16;d++)if(abc.some(n=>where[d].includes(n)))found.push([a,b,c,d].join(','))
      }
    }
    assert.deepEqual(found.sort(),round.groups.map(g=>sorted(g.members).join(',')).sort(),seed+' is not unique')
    // Solve it knowing only the bank, then send it over the wire.
    const solved=chosen.map(n=>words.flatMap((word,i)=>groups[n].words.includes(word)?[i]:[]))
    const input=wire(play(round,solved,30_000))
    assert.ok(lasso.validate(input),seed+' not accepted')
    assert.equal(lasso.score(input),100)
    assert.ok(!lasso.validate(play(round,solved.slice(0,3))),seed+' one short')
    assert.ok(!lasso.validate(play(round,[...solved,solved[0]])),seed+' one extra')
    if(seed%50===0){
      assert.deepEqual(lassoSolution(round).pulls.map(p=>sorted(p).join()).sort(),solved.map(p=>sorted(p).join()).sort())
      const messy=[wrong(round,seed%4),wrong(round,(seed+1)%4),solved[3],wrong(round,(seed+2)%4,[3]),solved[1],solved[0],solved[2]]
      assert.ok(lasso.validate(wire(play(round,messy,45_000))))
      assert.equal(lasso.score(play(round,messy,45_000)),round.timed?82:85)
    }
    for(const group of round.groups)used[locale].set(group.id,(used[locale].get(group.id)??0)+1)
    boards.add(locale+round.words.join())
  }
  assert.ok(boards.size>9_990,'boards repeat: '+boards.size)
  for(const locale of LOCALES){
    assert.equal(used[locale].size,33,locale+' leaves a category out')
    assert.ok(Math.min(...used[locale].values())>=120,locale+' rare category '+Math.min(...used[locale].values()))
  }
  for(const shape of Object.values(shapes).flat())assert.ok(patterns.get(shape)>300,shape+' '+patterns.get(shape))
  console.log('shapes',[...patterns].map(([k,v])=>k+' x '+v).join(', '),'| calm',calm,'| distinct boards',boards.size,
    '| least used',LOCALES.map(l=>l+' '+Math.min(...used[l].values())).join(', '))
})

test('reject doctored rounds, illegal pulls, unfinished and overlong play',()=>{
  const round=lasso.generate(42,'medium','hr','war'),{pulls}=lassoSolution(round)
  const good=play(round,pulls)
  assert.ok(lasso.validate(good))
  const bad=(input,label)=>{assert.equal(lasso.validate(input),false,label);assert.equal(lasso.score(input),0,label)}
  const miss=wrong(round)
  const swap=wire(round);[swap.words[0],swap.words[1]]=[swap.words[1],swap.words[0]]
  const easy=wire(round);easy.groups=[0,1,2,3].map(n=>({...easy.groups[n],members:[0,1,2,3].map(j=>n*4+j)}))
  const cases={
    nothing:undefined,empty:{},'no moves':{round,elapsedMs:1},'no round':{moves:{pulls},elapsedMs:1},
    'pulls not a list':play(round,'0123'),'no time':{round,moves:{pulls}},'time NaN':play(round,pulls,NaN),
    'time negative':play(round,pulls,-1),'time infinite':play(round,pulls,Infinity),'time text':play(round,pulls,'5000'),
    unfinished:play(round,pulls.slice(0,3)),'not started':play(round,[]),'after the end':play(round,[...pulls,miss]),
    'three words':play(round,[pulls[0].slice(0,3),...pulls.slice(1)]),'five words':play(round,[[...pulls[0],pulls[1][0]],...pulls.slice(1)]),
    'same word twice':play(round,[[pulls[0][0],pulls[0][0],pulls[0][1],pulls[0][2]],...pulls]),
    'off the board':play(round,[[16,17,18,19],...pulls]),'fraction':play(round,[[0.5,1,2,3],...pulls]),'text index':play(round,[['0','1','2','3'],...pulls]),
    'bundled word again':play(round,[pulls[0],[pulls[0][0],pulls[1][1],pulls[1][2],pulls[1][3]],...pulls.slice(1)]),
    'same wrong pull twice':play(round,[miss,[...miss].reverse(),...pulls]),
    'five snapped ropes':play(round,[0,1,2,3,0].map((k,i)=>i<4?wrong(round,k):[...pulls[0]])),
    'eight pulls':play(round,[wrong(round,0),wrong(round,1),wrong(round,2),wrong(round,3),...pulls]),
    'words swapped':play(swap,pulls),'groups rewritten':play(easy,easy.groups.map(g=>g.members)),
    'renamed group':play({...wire(round),groups:wire(round).groups.map((g,n)=>n?g:{...g,name:'X'})},pulls),
    'other version':play({...round,version:'r0'},pulls),'other locale':play({...round,locale:'bs'},pulls),
    'other level':play({...round,difficulty:'easy'},pulls),'other seed':play({...round,seed:43},pulls),
    'made calm':play({...round,timed:false},pulls),'timed not boolean':play({...round,timed:1},pulls),
    'bad mode':play({...round,mode:'solo'},pulls),'seed fraction':play({...round,seed:1.5},pulls),'seed text':play({...round,seed:'42'},pulls),
    'unknown locale':play({...round,locale:'de'},pulls),'no words':play({...round,words:null},pulls),'round is text':play('round',pulls)
  }
  for(const [label,input] of Object.entries(cases))bad(input,label)
  // The mode is not part of the board, and extra fields earn nothing.
  assert.ok(lasso.validate(play({...round,mode:'daily'},pulls)))
  assert.equal(lasso.score({...good,score:1000,moves:{pulls,score:1000}}),100)
  // Calm is for endless practice only. Its timed twin is the same board without the gift.
  const calm=lasso.generate(42,'medium','hr','endless','calm')
  assert.equal(lasso.score(play(calm,lassoSolution(calm).pulls,500_000)),100)
  assert.equal(lasso.score(play({...calm,timed:true},lassoSolution(calm).pulls,500_000)),80)
  bad(play({...calm,mode:'daily'},lassoSolution(calm).pulls,500_000),'calm daily')
})
