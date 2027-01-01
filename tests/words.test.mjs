import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {translate} from '../src/words.ts'
import {games,teams,signals,labels,objects} from '../packages/game-core/words.ts'
import {products,tiers} from '../packages/game-core/catalog.ts'
import {outfits,ranks,roles} from '../packages/game-core/progress.ts'
import {buildings} from '../packages/game-core/world.ts'
import {chain} from '../packages/game-core/scale.ts'

const languages=['bs','hr','sr']
const cap=name=>name[0].toUpperCase()+name.slice(1)
function check(text){
 assert.equal(translate('en',text),text)
 for(const locale of languages){
   const value=translate(locale,text)
   assert.notEqual(value,text,locale+' missing '+text)
   assert.doesNotMatch(value,/undefined|null|NaN|\uFFFD/)
   assert.equal(translate(locale,value),value,'double translation of '+text)
   if(locale==='sr'){
     const localized=value.replace(/\b(?:Witlands|Oddsea|Plus|Cloudbreak|Emberfall|Frostveil|Sunken Crown|Celestial|CELESTIAL|Deluxe|XP|bot-\d+)\b/g,'')
     assert.doesNotMatch(localized,/[a-zA-Zčćđšž]/i,text)
   }
 }
}

test('all shared labels have four definite forms and Serbian uses Cyrillic',()=>{
 const unique=new Set()
 for(const [english,...forms] of labels){
   assert.ok(!unique.has(english),english)
   unique.add(english)
   assert.equal(translate('en',english),english)
   for(const [i,locale] of languages.entries()){
     assert.ok(forms[i].trim(),english)
     assert.equal(translate(locale,english),forms[i],english)
   }
   if(!['Bot','cm','km','m'].includes(english))check(english)
 }
 assert.ok(unique.size>=280)
 assert.equal(translate('sr','TO SCALE'),'У РАЗМЕРИ')
 // Oddsea is a brand name: the same Latin spelling in every locale, like Witlands.
 for(const locale of ['en',...languages]){
   assert.equal(translate(locale,'Oddsea'),'Oddsea')
   assert.equal(translate(locale,'ODDSEA'),'ODDSEA')
 }
 assert.deepEqual(games.find(g=>g[0]==='Oddsea'),['Oddsea','Oddsea','Oddsea','Oddsea'])
 assert.equal(translate('bs','Play Oddsea'),'Igraj · Oddsea')
 assert.equal(translate('sr','Play Oddsea'),'Играј · Oddsea')
 assert.ok(!games.some(g=>g.includes('Nobody Said That')),'the old title is gone')
})

test('every scale item has a prompt, ruler, hint, axis and measurement',()=>{
 const roster=objects.map(([row])=>row[0])
 for(const item of chain){
   const name=item.id==='cat'?'Pip':item.id==='tv'?'TV':item.name
   const subject=name==='TV'?'TV':name.toLowerCase()
   assert.ok(roster.includes(item.name),item.name)
   check(item.id==='cat'?'Size up Pip':'Size the '+subject)
   check('Resize '+name)
   check('Drag up or pinch to resize '+(item.id==='cat'?name:'the '+subject))
   check('Match the real '+(item.axis==='diameter'?'size':item.axis))
   check(item.axis)
   check('You chose '+item.truth+' '+item.unit)
   check('True size · '+item.truth+' '+item.unit)
 }
 assert.equal(translate('bs','Size the fridge'),'Izmjeri frižider')
 assert.equal(translate('hr','Size the fridge'),'Izmjeri hladnjak')
 assert.equal(translate('sr','Size the fridge'),'Измери фрижидер')
 assert.equal(translate('bs','Rubber duck'),'Gumena patka')
 assert.equal(translate('bs','Resize Rubber duck'),'Podesi gumenu patku')
 assert.equal(translate('hr','Size the blue whale'),'Izmjeri plavog kita')
 assert.equal(translate('sr','Resize Pip'),'Подеси Пипа')
 assert.equal(translate('sr','Size the the moon'),translate('sr','Size the moon'))
 assert.equal(translate('sr','3.47 m'),'3,47 м')
 assert.equal(translate('hr','You chose 11.25 cm'),'Tvoj odabir · 11,25 cm')
 assert.equal(translate('sr','3475 km'),'3475 км')
})

test('counts distinguish one, few and many through the teens and hundreds',()=>{
 for(const [n,bs,sr] of [[0,'rundi','рунди'],[1,'runda','рунда'],[2,'runde','рунде'],[4,'runde','рунде'],
   [5,'rundi','рунди'],[11,'rundi','рунди'],[12,'rundi','рунди'],[14,'rundi','рунди'],
   [21,'runda','рунда'],[24,'runde','рунде'],[101,'runda','рунда'],[114,'rundi','рунди']]){
   for(const l of languages)assert.equal(translate(l,n+' rounds'),n+' '+(l==='sr'?sr:bs))
 }
 assert.equal(translate('bs','1 round played'),'1 odigrana runda')
 assert.equal(translate('bs','1 rounds played'),'1 odigrana runda')
 assert.equal(translate('hr','22 rounds played'),'22 odigrane runde')
 assert.equal(translate('sr','111 rounds played'),'111 одиграних рунди')
 assert.equal(translate('hr','1 permanent discovery'),'1 trajno otkriće')
 assert.equal(translate('hr','1 permanent discoveries'),'1 trajno otkriće')
 assert.equal(translate('bs','21 discoveries'),'21 otkriće')
 assert.equal(translate('bs','Next outfit in 1 rounds'),'Nova odjeća za 1 rundu')
 assert.equal(translate('sr','Play 2 more to unlock it.'),'За откључавање одиграј још 2 рунде.')
 assert.equal(translate('hr','+1 scout'),'+1 izviđač')
 assert.equal(translate('hr','+12 scouts'),'+12 izviđača')
 assert.equal(translate('sr','1 captures'),'1 освајање')
})

test('game labels, mixed result children, ranks and available hero combinations',()=>{
 for(const [title] of games){
   check('Play '+title)
   check('Took '+title+' with 72')
   check(title+' · Next')
   for(const locale of languages)assert.equal(translate(locale,title+' 65'),translate(locale,title)+' 65')
 }
 for(const rank of ranks){
   check(rank+'   ·   Best –')
   check(rank+' · 21 played')
 }
 for(const role of roles){
   check('Choose '+cap(role))
   for(const outfit of outfits)check(outfit+' '+cap(role))
 }
 for(const mode of ['Daily','Endless','Duel','War','Challenge','Target 42','Beat 42']){
   for(const verdict of ['Perfect','Great round','Round complete','The wind changed'])check(mode+'   ·   '+verdict)
 }
 for(const s of ['Night stadium  ·  Switch','Four locks  ·  Switch','LEVEL 17   ·   5 / 250 XP',
   'Level 22   +70 XP   ·   +1 scout','Daily score  82 / 100','Daily streak · 2 · two rest days included',
   '60 seconds · Bot opponents','Untimed practice · Bot opponents','1v1 practice','5v5 practice','Victory · +1 scout'])check(s)
})

test('territory, crew, protected hours, local signals and building slots',()=>{
 for(const [team] of teams){
   check('Join '+team)
   check(team+' · bot')
   check(team+' · Bot')
 }
 for(const [signal] of signals)check('You · '+signal)
 for(const b of buildings){
   check(b)
   check(cap(b))
 }
 for(const s of ['Grove captured  ·  55','Hex captured · 75','Territory changed · scout earned · 65',
   '0 / 3 built   ','3 / 3 built   Harbor · Market · Watchtower','Boss · Beat 65','Safe for 12h',
   '100 · drops in 12h','100 · drops in 1min','100 · until season end','Attack unavailable',
   'All 169','1 / 12 members · local practice','Relic +15 gold','91 hexes · 7 explored','0 gold · 1 / 3 slots',
   'Costs 36 gold','Build · 48 gold','#11 · held 1 minutes today','Take back hex 10','bot-1 · Defend'])check(s)
 assert.equal(translate('hr','12 gold · +9.6 / hour'),'12 zlatnika · +9,6 na sat')
 assert.equal(translate('sr','2 / 3 built   Road · Wall'),'Изграђено 2 / 3 · Пут · Зид')
})

test('store, season ranks and pins preserve prices, dates and entitlements',()=>{
 for(const p of products){
   if(p.title!=='Witlands Plus')check(p.title)
   check(p.about)
   if(p.price.includes('/'))check(p.price)
   else assert.equal(translate('sr',p.price),p.price)
 }
 assert.equal(tiers.length,40)
 for(const t of tiers){
   check(t.title)
   check((t.free?'Free':'Pass')+' · '+t.xp+' XP')
   check(t.xp+' XP to go')
 }
 check('0 / 40 tiers   ·   43 XP')
 check('Golden hex · 2026-12-31')
 check('Wear pin')
 check('Remove pin')
 for(const price of ['€9.99','1\u202f234,50\u00a0€','$24.99','BAM 12,99']){
   assert.equal(translate('hr','Buy · '+price),'Kupi · '+price)
   assert.equal(translate('sr','Buy · '+price),'Купи · '+price)
 }
})

test('account and multiplayer labels, monthly collection and reminders',()=>{
 for(const label of [
  'Manage account','Sign out','Email address','Email code','Verify email','Cloud','This device',
  'Load from cloud','Replace this device’s progress','Replace cloud save','Save changed. Review it again.',
  'Daily puzzle','A fresh set of puzzles is ready.','View','Dismiss','Play with friends','Local multiplayer',
  'Archive','Season Pass','Monthly collection','Plus collection','Monthly outfit','Available with Plus',
  'Next month','Current month','Current outfit','Polar Regent','Heartspell','Clover Scout','Rainbreaker',
  'Blossom Guard','Honeywitch','Reef Runner','Sunmane','Ink Knight','Pumpkin Hex','Acorn Thief','Yule Stag',
  'Return to shared realm','Join a shared realm','Quick messages','Crew battle','Return to battle',
  'Race live','Play later','Ready','Start round','Duel room','Race live or send a round.','Link copied',
  'Both players joined','Room code','Use the room code','Join','Share room','Waiting for your rival',
  'Live race','Rival','Rival wins','Checking round','Report saved on this device','Connecting…',
 ])check(label)
 for(const lang of languages){
  assert.notEqual(translate(lang,'Replace cloud save'),translate(lang,'Replace this device’s progress'))
  assert.ok(translate(lang,'Sign in through Save your land').includes(translate(lang,'Save your land')))
 }
 assert.equal(translate('sr','Room code'),'Код собе')
 assert.equal(translate('bs','Next month'),'Sljedeći mjesec')
 assert.equal(translate('hr','Cloud'),'Oblak')
})

test('every app-defined connection fault, backup and store error has an exact translation',()=>{
 const source=file=>readFileSync(new URL('../src/'+file+'.ts',import.meta.url),'utf8')
 const service=source('service')
 const labels=service.match(/const labels:Record<string,string>=\{([^}]+)\}/)?.[1]
 assert.ok(labels)
 const faults=[...labels.matchAll(/:\s*'([^']+)'/g)].map(m=>m[1])
 assert.ok(faults.length>=12)
 for(const label of [...faults,'Round unavailable'])check(label)
 for(const body of [service,source('cloud'),source('checkout')]){
  const constants=new Map([...body.matchAll(/^const (\w+)\s*=\s*'([^']+)'/gm)].map(([,id,text])=>[id,text]))
  const errors=[...body.matchAll(/throw (?:new )?(?:Store)?Error\((?:'([^']+)'|(\w+))\)/g)]
  assert.ok(errors.length)
  for(const [,label,key] of errors){
   const message=label??constants.get(key)
   assert.ok(message,'Unresolved error label: '+key)
   check(message)
  }
 }
})

test('room status preserves the join code and localizes only closed state names',()=>{
 const states=['open','ready','live','done']
 for(const lang of languages){
  const localized=states.map(state=>translate(lang,'AB3C29 · '+state))
  assert.equal(new Set(localized).size,4)
  for(const s of localized){
   assert.match(s,lang==='sr'?/^AB3C29 · [а-яђљњћџј ]+$/u:/^AB3C29 · [a-zčćžšđ ]+$/)
   assert.equal(translate(lang,s),s)
  }
  for(const s of ['ABC123','Ana · ready','AB3C29 · invalid','ABC123 · thanks','Ana · Scout']){
   assert.equal(translate(lang,s),s)
  }
 }
 assert.equal(translate('hr','AB3C29 · live'),'AB3C29 · u tijeku')
 assert.equal(translate('sr','1 / 12 members'),'1 / 12 чланова')
 assert.equal(translate('bs','1 / 4 members'),'1 / 4 člana')
 for(const s of ['1v1','5v5','2 / 5 members','1 / 12 members · local practice'])check(s)
 for(const verdict of ['Perfect','Great round','Round complete','The wind changed']){
  const text='2026-12-31   ·   '+verdict
  check(text)
  for(const lang of languages)assert.equal(translate(lang,text),'2026-12-31 · '+translate(lang,verdict))
 }
})

test('no partial substitution inside player text, unknown labels or Atlas values',()=>{
 for(const s of ['','  ','Witlands','WITLANDS','Witlands Plus','Sunken Crown','Petalreach','Cloudbreak',
   'Ana · Thanks','Ana won 3 rounds','Play MY WORD','2 / 3 built   Road · Guest','Size the unknown',
   'Pip in the kitchen','Fridge magnet','30 cm · height','21 / 100 hands','Chubut steamer duck','__proto__',
   'constructor','  New   entry  ','Daily · Untitled','3 unknown values','a@b.example','×2048','42 / 100']){
   for(const locale of ['en',...languages])assert.equal(translate(locale,s),s)
 }
 assert.equal(translate('fr','Play'),'Play')
})
