// Fabricate only the fields read by the duration pass. Full encoded files
// go through moment-export-play and moment-playback.
import test from 'node:test'
import assert from 'node:assert/strict'
import {finalizeMoment} from '../src/momentMp4.ts'

const words=(...ns)=>{
 const b=Buffer.alloc(ns.length*4)
 ns.forEach((n,i)=>b.writeUInt32BE(n,i*4))
 return b
}
function box(type,...parts){
 const payload=Buffer.concat(parts)
 return Buffer.concat([words(payload.length+8),Buffer.from(type),payload])
}
function field(type,len,fields){
 const payload=Buffer.alloc(len-8)
 for (const [offset,value] of Object.entries(fields))payload.writeUInt32BE(value,Number(offset)-8)
 return box(type,payload)
}
function fragment(base){
 const tfhd=box('tfhd',words(0x20020,1,0))
 const tfdt=box('tfdt',words(0x01000000,0,base))
 const data=Buffer.from('fictional packet')
 const trun=box('trun',words(0x01000305,2,0,0,37500,4,37500,data.length-4))
 const moof=box('moof',box('traf',tfhd,tfdt,trun))
 moof.writeUInt32BE(moof.length+8,moof.indexOf('trun')+12)
 return Buffer.concat([moof,box('mdat',data)])
}
function stream(addTrack=false){
 const mvhd=field('mvhd',120,{8:1<<24,28:1000})
 const tkhd=field('tkhd',104,{8:1<<24,28:1,40:3201})
 const mdhd=field('mdhd',44,{8:1<<24,28:30000,36:3201})
 const mdia=box('mdia',mdhd,field('hdlr',20,{16:0x76696465}))
 const track=box('trak',tkhd,mdia)
 const ext=box('mvex',field('trex',32,{12:1}))
 const header=box('moov',mvhd,track,...(addTrack?[track]:[]),ext)
 return Buffer.concat([box('ftyp',Buffer.from('isom')),header,fragment(0),fragment(74951)])
}
const video=(b,type='video/mp4;codecs=avc1.42001e')=>new Blob([b],{type})
async function untouched(blob){
 const result=await finalizeMoment(blob)
 assert.equal(result.blob,blob)
 assert.equal(result.ms,undefined)
}
test('movie, track and media clocks use the last fragment decode time without touching any other bytes', async()=>{
 const raw=stream(), source=video(raw)
 const {blob,ms}=await finalizeMoment(source)
 assert.equal(ms,4998)
 assert.equal(blob.type,source.type)
 assert.equal(blob.size,source.size)
 assert.deepEqual(Buffer.from(await source.arrayBuffer()),raw)
 const expected=Buffer.from(raw)
 for (const [type,offset,value] of [['mvhd',36,ms],['tkhd',40,ms],['mdhd',36,149951]])
   expected.writeUInt32BE(value,expected.indexOf(type)-4+offset)
 assert.deepEqual(Buffer.from(await blob.arrayBuffer()),expected)
 await untouched(blob)
})
test('finalized, multi-track, differently clocked and unfamiliar recorder formats pass through', async()=>{
 for(const mime of ['','video/webm','image/png','video/mp4-extra'])await untouched(video(stream(),mime))
 await untouched(video(stream(true)))
 for(const [type,off,value] of [['mvhd',36,5000],['mvhd',32,1],['tkhd',8,0],['mdhd',28,48000],
   ['mvhd',28,30000],['hdlr',16,0x736f756e],['trex',12,2],['trun',8,0x01000705],['tfhd',12,4]]){
   const f=stream()
   f.writeUInt32BE(value,f.indexOf(type)-4+off)
   await untouched(video(f))
 }
})
test('inconsistent fragment sizes, offsets, gaps and truncated boxes never trigger partial changes',async()=>{
 const raw=stream()
 for (let len=0;len<raw.length;len+=3)await untouched(video(raw.subarray(0,len)))
 for(const [type,off,value] of [['mdat',0,1],['moov',0,0xffffffff],['tfdt',16,83000],['tfdt',12,1],
   ['trun',0,0],['trun',28,6],['trun',16,0],['trun',12,0xffffffff],['trun',24,90000]]){
   const f=Buffer.from(raw)
   f.writeUInt32BE(value,f.lastIndexOf(type)-4+off)
   await untouched(video(f))
 }
 await untouched(video(Buffer.concat([raw,box('free')])))
})
