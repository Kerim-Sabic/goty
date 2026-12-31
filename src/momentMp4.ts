// Chromium's streamed MP4 leaves the movie duration at zero. Some players show
// 0:00 even after decoding the whole clip. Finalize only our single-video-track
// recorder layout. Unknown layouts and files with a duration pass through intact.
type Box = {type:string, start:number, end:number}

function expect(condition: boolean): asserts condition {
  if (!condition) throw new Error('Different MP4 layout')
}

function durations(view: DataView) {
  const read = (offset: number) => view.getUint32(offset)
  const tag = (offset: number) => String.fromCharCode(view.getUint8(offset),view.getUint8(offset+1),
    view.getUint8(offset+2),view.getUint8(offset+3))
  function boxes(start: number, end: number) {
    const result: Box[] = []
    while (start < end) {
      expect(start+8 <= end && result.length < 64)
      const next = start+read(start)
      expect(next >= start+8 && next <= end)
      result.push({start,end:next,type:tag(start+4)})
      start = next
    }
    return result
  }
  function child(parent: Box, type: string, min = 8) {
    const matches = boxes(parent.start+8,parent.end).filter(b=>b.type===type)
    expect(matches.length===1 && matches[0].end-matches[0].start >= min)
    return matches[0]
  }
  const top = boxes(0,view.byteLength)
  expect(top.length>=4 && top.length%2===0 && top[0].type==='ftyp' && top[1].type==='moov')
  const movie = top[1]
  const mvhd = child(movie,'mvhd',120).start
  const track = child(movie,'trak')
  const tkhd = child(track,'tkhd',104).start
  const media = child(track,'mdia')
  const mdhd = child(media,'mdhd',44).start
  expect(tag(child(media,'hdlr',20).start+16)==='vide')
  expect([mvhd,tkhd,mdhd].every(offset=>view.getUint8(offset+8)===1))
  expect(read(mvhd+32)===0 && read(mvhd+36)===0)
  expect(read(tkhd+36)===0 && read(mdhd+32)===0)
  const id = read(tkhd+28)
  expect(id>0 && read(child(child(movie,'mvex'),'trex',32).start+12)===id)
  const movieScale = read(mvhd+28), mediaScale = read(mdhd+28)
  expect(movieScale===1000 && mediaScale===30000)

  let endTicks = 0
  for(let i=2;i<top.length;i+=2){
    const fragment = top[i], data = top[i+1]
    expect(fragment.type==='moof' && data.type==='mdat')
    const traf = child(fragment,'traf')
    const head = child(traf,'tfhd',20).start
    const clock = child(traf,'tfdt',20).start
    const run = child(traf,'trun',24)
    // Default base is the fragment. Run entries are duration and byte size only.
    expect(read(head+8)===0x00020020 && read(head+12)===id)
    expect(read(clock+8)===0x01000000 && read(clock+12)===0)
    expect(read(run.start+8)===0x01000305 && read(run.start+16)===data.start+8-fragment.start)
    const count = read(run.start+12)
    expect(count>0 && count<=300 && run.start+24+count*8===run.end)
    const base = read(clock+16)
    // Each fragment has its own decode time. Sample rounding accumulates
    // within a fragment, so adding every duration across boundaries drifts.
    expect(i===2 ? base===0 : Math.abs(base-endTicks)<mediaScale/30)
    let bytes = 0, ticks = 0
    for(let pos=run.start+24;pos<run.end;pos+=8){
      ticks += read(pos)
      bytes += read(pos+4)
    }
    expect(bytes===data.end-data.start-8 && ticks>0 && base+ticks>endTicks)
    endTicks = base+ticks
  }
  const ms = Math.round(endTicks*movieScale/mediaScale)
  expect(ms>=4000 && ms<=6000)
  return {changes:[[mvhd+36,ms],[tkhd+40,ms],[mdhd+36,endTicks]], headerEnd:movie.end, ms}
}

export async function finalizeMoment(blob: Blob): Promise<{blob: Blob, ms?: number}> {
  if (!/^video\/mp4(?:;|$)/i.test(blob.type) || !blob.size || blob.size>16*1024*1024) return {blob}
  try {
    const buffer = await blob.arrayBuffer()
    const view = new DataView(buffer)
    const {changes,headerEnd,ms} = durations(view)
    for (const [offset,value] of changes) view.setUint32(offset,value)
    // Share the entire original sequence of movie fragments without a second encode.
    return {blob:new Blob([new Uint8Array(buffer,0,headerEnd),blob.slice(headerEnd)],{type:blob.type}),ms}
  } catch {
    return {blob}
  }
}
