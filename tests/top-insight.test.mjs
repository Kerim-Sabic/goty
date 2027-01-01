import test from 'node:test'
import assert from 'node:assert/strict'
import {top,topTurns,topKinds} from '../packages/game-core/top.ts'
import {topInsight} from '../packages/game-core/topInsight.ts'

const languages=['en','bs','hr','sr']
test('Margins in a full run, including the year direction and near ties',()=>{
  const opening=(seed,locale='en')=>{
    const round=top.generate(seed,'medium',locale,'endless')
    return topInsight(round.kind,topTurns(round)[0],locale)
  }
  assert.equal(opening(24).text,'≈6.25× as large')
  assert.equal(opening(25).text,'≈84× as heavy')
  assert.equal(opening(26).text,'1890 → 1961')
  assert.equal(opening(27,'sr').text,'≈85,7% више прегледа')
  const close=topTurns(top.generate(27,'medium'))[9]
  assert.equal(topInsight('views',close,'en').text,'<1% more views')
  assert.ok(topInsight('views',close,'en').tilt<opening(27).tilt)
})

test('Compare marks, proportional bars and contextual reveals on 12,000 actual pairs',()=>{
  const stats={turns:0,tooCloseForBar:0,years:0,lessThanOnePercent:0,multiples:0,percent:0}
  const shapes=new Set()
  for(let seed=0;seed<1200;seed++){
    const round=top.generate(seed,['easy','medium','hard'][seed%3],'en','endless')
    const turns=topTurns(round)
    const picks=turns.map(t=>t.winner)
    const original=JSON.stringify(turns)
    for(const t of turns){
      stats.turns++
      const [a,b]=t.pair.map(p=>p.value).sort((a,b)=>a-b)
      const dates=round.kind==='birth'
      if(dates)stats.years++
      else{
        if((1-a/b)*100<2)stats.tooCloseForBar++
        if(b>=2*a)stats.multiples++
        else if((b-a)*100<a)stats.lessThanOnePercent++
        else stats.percent++
      }
      for(const lang of languages){
        const {text,tilt}=topInsight(round.kind,t,lang)
        assert.ok(tilt>=4&&tilt<=11)
        assert.equal(t.pair[t.winner].value,dates?a:b)
        assert.deepEqual(topInsight(round.kind,{...t,pair:[...t.pair].reverse(),winner:1-t.winner},lang),{text,tilt})
        if(dates)assert.equal(text,a+' → '+b)
        else{
          const multiple=b>=2*a
          const match=text.match(/^(≈|<)?([0-9]+(?:[.,][0-9]+)?)(×|%) /)
          assert.ok(match,text)
          assert.equal(match[3],multiple?'×':'%')
          const actual=multiple?b/a:(b-a)/a*100
          const number=Number(match[2].replace(',','.'))
          if(actual<1)assert.ok(match[1]==='<'&&number===1)
          else{
            assert.ok(Math.abs(actual-number)<=(multiple?.005:.05)+1e-9,text)
            if(round.kind==='mass'||Math.abs(actual-number)>1e-9)assert.equal(match[1],'≈')
          }
          if(/[.,]/.test(text))assert.ok(text.includes(lang==='en'?'.':','))
        }
        shapes.add(round.kind+'-'+lang)
      }
    }
    assert.equal(JSON.stringify(turns),original)
    const replay={round,moves:{picks},elapsedMs:1800}
    assert.ok(top.validate(replay))
    assert.equal(top.score(replay),100)
    const missed=seed%10
    const failure={...replay,moves:{picks:[...picks.slice(0,missed),1-picks[missed]]}}
    assert.ok(top.validate(failure))
    assert.equal(top.score(failure),missed*10)
  }
  assert.equal(shapes.size,topKinds.length*languages.length)
  console.log(stats)
})
