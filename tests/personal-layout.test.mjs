import {test} from 'node:test'
import assert from 'node:assert/strict'
import {personalLayout} from '../src/personalLayout.ts'

test('The personal atlas uses the space left after the action rail, margins and dock',()=>{
 const small=personalLayout(640,280,false)
 assert.equal(small.mapWidth,316)
 assert.equal(small.terrainHeight,232)
 assert(small.side<72)
 assert(personalLayout(640,306,false).side<72)
 assert(personalLayout(640,307,false).side>=72)
 assert(personalLayout(568,320,false).side>=72)
 assert(personalLayout(320,568,true).side<72)
 assert(personalLayout(320,568,false).side>=72)
 assert(!personalLayout(550,530,true).split)
})

test('Captures preserve geometry at compact and tablet sizes',()=>{
 for(let w=320;w<=990;w+=10)for(let h=234;h<=1060;h+=7)for(const large of [false,true]){
   const g=personalLayout(w,h,large)
   assert(Number.isFinite(g.side)&&g.side>0)
   if(g.split){
     assert(w-g.mapWidth>=324)
     assert(g.side*3.38+15<=g.terrainHeight+.01)
     assert(g.side<=g.mapWidth*.34)
   }else{
     assert.equal(g.terrainHeight,h)
     assert.equal(g.mapWidth,w)
     assert(g.side>=56&&g.side<=w*.343)
   }
 }
})
