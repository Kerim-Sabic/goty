import test from 'node:test'
import assert from 'node:assert/strict'
import {bankOf,canalHelp,canalRound} from '../packages/game-core/canalRoutes.ts'
import {canal,validCanal} from '../packages/game-core/garden.ts'
import {clearPath,extendPathToCell,hasWall,isPathComplete,stepDirection,undoStep} from '../packages/game-core/line.ts'
import {addSection,keepersEarned,newBook,routeRound,validBook} from '../packages/game-core/expedition.ts'
import {estimate} from '../packages/game-core/crossing.ts'
import {init} from '../packages/game-core/progress.ts'
import {shapeOfBackup} from '../packages/game-core/backup.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'

const banks=[undefined,'north','east']
const key=path=>path.join(',')
// Follow only native, one-cell advances. Undo and backtracking lead to
// prefixes already in this tree. No solution data from the helper.
function enumerate(round){
 const paths=new Map(),wins=[]
 function visit(path){
  paths.set(key(path),path)
  if(isPathComplete(round,path))wins.push(path)
  for(const [dr,dc] of [[-1,0],[0,1],[1,0],[0,-1]]){
   const move=stepDirection(round,path,dr,dc)
   if(move.action==='advance')visit(move.path)
  }
 }
 visit(clearPath(round))
 const viable=new Set()
 for(const win of wins)for(let i=1;i<=win.length;i++)viable.add(key(win.slice(0,i)))
 return {paths,wins,viable}
}
const boards=banks.map(bank=>enumerate(canalRound(bank)))

test('only the opposite edge closes, preserving the two v1 finishes',()=>{
 assert.equal(canalRound(),canal)
 assert.deepEqual(canalRound('north'),{...canal,walls:[...canal.walls,[10,11]]})
 assert.deepEqual(canalRound('east'),{...canal,walls:[...canal.walls,[5,10]]})
 assert.equal(canal.walls.length,5)
 assert.deepEqual(boards.map(b=>b.wins.length),[2,1,1])
 assert.deepEqual(boards[0].wins,[...boards[1].wins,...boards[2].wins])
 for(const [i,blocked] of [[1,11],[2,5]]){
  const round=canalRound(banks[i])
  assert.ok(hasWall(round,blocked,10))
  assert.equal(extendPathToCell(round,[10],blocked).blockedReason,'wall')
  assert.ok(!isPathComplete(round,boards[3-i].wins[0]))
 }
})

for(const [i,bank] of banks.entries())test((bank??'open')+' every legal trace and gesture keeps the longest viable prefix',()=>{
 const round=canalRound(bank)
 const {paths,wins,viable}=boards[i]
 assert.equal(paths.size,[471,309,163][i])
 let advances=0,rewinds=0
 for(const path of paths.values()){
  Object.freeze(path)
  const selected=path.length===1?undefined:path[1]===5?'north':'east'
  assert.equal(bankOf(path),selected)
  if(selected)assert.equal(canalHelp(path,selected==='north'?'east':'north'),undefined)
  const help=canalHelp(path,bank)
  if(wins.includes(path)){
   assert.equal(help,undefined)
   assert.ok(validCanal(path))
  }else if(viable.has(key(path))){
   const next=help.next
   assert.deepEqual(help,bank||selected?{bank:bank??selected,next}:{next:5})
   const moved=extendPathToCell(round,path,next)
   assert.equal(moved.action,'advance')
   assert.deepEqual(moved.added,[next])
   assert.ok(viable.has(key(moved.path)))
   advances++
  }else{
   let best=path
   while(!viable.has(key(best)))best=undoStep(round,best)
   assert.deepEqual(help,{bank:selected,rewind:best})
   assert.equal(bankOf(best),selected)
   assert.ok(Number.isInteger(canalHelp(best,bank).next))
   help.rewind.pop()
   assert.deepEqual(canalHelp(path,bank).rewind,best)
   rewinds++
  }
  // All same-cell, tap, skipped-cell, diagonal and backward targets must
  // land on a trace already checked above, even if the move was blocked.
  for(let cell=0;cell<25;cell++){
   const move=extendPathToCell(round,path,cell)
   assert.ok(paths.has(key(move.path)))
  }
 }
 assert.equal(advances,[47,24,24][i])
 assert.equal(rewinds,paths.size-advances-wins.length)
})

test('gesture expansion, reset and a change of bank never reuse stale hints',()=>{
 const east=canalRound('east'),north=canalRound('north')
 assert.deepEqual(canalHelp([10,11]),{bank:'east',next:6})
 assert.deepEqual(canalHelp([10,5]),{bank:'north',next:0})
 const diagonal=round=>extendPathToCell(round,clearPath(round),6).path
 assert.deepEqual(diagonal(east),[10,11,6])
 assert.deepEqual(canalHelp(diagonal(east),'east'),{bank:'east',next:5})
 assert.deepEqual(canalHelp(diagonal(north),'north'),{bank:'north',rewind:[10,5]})
 const drag=extendPathToCell(east,[10],0).path
 assert.deepEqual(drag,[10,11,6,1,0])
 assert.deepEqual(canalHelp(drag,'east'),{bank:'east',rewind:[10,11,6]})
 assert.equal(canalHelp(drag,'north'),undefined)
 assert.deepEqual(extendPathToCell(east,drag,10).path,clearPath(north))
 assert.deepEqual(canalHelp(clearPath(north),'north'),{bank:'north',next:5})
 assert.deepEqual(canalHelp(clearPath(east),'east'),{bank:'east',next:11})
})

test('reject malformed, disconnected, repeated, out-of-order and wall-crossing traces',()=>{
 for(const bad of [undefined,null,{},[],[0],[10,0],[10,6],[10,5,10],[10,11,16],
  [10,11,12,13],[10,5,0,1,6,7],[10,11,NaN],[10,5,5.1],[10,11,'12'],
  [10,5,,0],[10,11,25],[...boards[0].wins[0],23]]){
  assert.equal(bankOf(bad),undefined)
  for(const bank of banks)assert.equal(canalHelp(bad,bank),undefined)
 }
 assert.equal(canalHelp([10],'west'),undefined)
})

test('both old paths and redraws round-trip through the backup guard without new fields',()=>{
 const solo=joinCrew(createWorld(42,true,0),'traveller',0,0)
 const {guess,score}=estimate(0,3)
 const last={seed:0,guess,score}
 let book={...newBook('en'),last,best:last}
 for(let steps=0;steps<=3;steps++){
  if(steps)book=addSection(book,steps-1,routeRound(steps-1).start,false)
  assert.ok(validBook(book))
  assert.equal(keepersEarned(book),steps===3)
  for(const water of boards[0].wins){
   const save={...init(),bridge:{...book,water,flower:'koi'}}
   const copy=JSON.parse(JSON.stringify({save,solo,preview:{}}))
   assert.ok(shapeOfBackup(copy))
   assert.deepEqual(copy.save,save)
   const {bridge}=copy.save
   assert.equal(keepersEarned(bridge),true)
   const bank=bankOf(bridge.water)
   const other=bank==='north'?'east':'north'
   assert.equal(canalHelp(bridge.water,bank),undefined)
   const path=clearPath(canalRound(other))
   while(path.length<25){
    const next=canalHelp(path,other).next
    assert.ok(Number.isInteger(next))
    path.push(next)
   }
   assert.deepEqual(copy.save,save)
   bridge.water=path
   assert.equal(bankOf(path),other)
   assert.ok(shapeOfBackup(copy))
   assert.deepEqual(copy.save,{...save,bridge:{...save.bridge,water:path}})
   bridge.water=path.slice(0,12)
   assert.equal(shapeOfBackup(copy),false)
  }
 }
})
