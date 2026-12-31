// Playwright init script. Observe real playback without replacing any decoder.
// Optional Chromium capture taps the destination before the device mixer.
export function probe({record=false}={}){
 const events=window.played=[]
 const clips=new WeakMap()
 const stamp=(src,rate,kind,level,pan)=>events.push({name:(src||'?').split('/').pop().split('.')[0],rate,kind,level,pan,at:performance.now()})
 const html=HTMLMediaElement.prototype.play
 let capture,context,begin
 const linked=new WeakSet(),data=[]
 if(typeof AudioContext!=='undefined'){
   const bytes=Response.prototype.arrayBuffer
   Response.prototype.arrayBuffer=async function(...args){
     const b=await bytes.apply(this,args)
     clips.set(b,this.url)
     return b
   }
   const decode=AudioContext.prototype.decodeAudioData
   AudioContext.prototype.decodeAudioData=async function(b,...args){
     const name=clips.get(b)
     const pcm=await decode.call(this,b,...args)
     clips.set(pcm,name)
     return pcm
   }
   const output=new WeakMap()
   const wire=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(dest,...args){
     const r=wire.call(this,dest,...args)
     if(this instanceof AudioBufferSourceNode||this instanceof GainNode)output.set(this,dest)
     return r
   }
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
     const result=start.apply(this,args)
     const gain=output.get(this)
     stamp(clips.get(this.buffer),this.playbackRate.value,'buffer',gain?.gain?.value,output.get(gain)?.pan?.value)
     return result
   }
   if(record){
     const connect=AudioNode.prototype.connect
     let bus
     AudioNode.prototype.connect=function(dest,...args){
       const result=connect.call(this,dest,...args)
       if(dest===this.context.destination){
         if(!bus){
           context=this.context
           bus=context.createMediaStreamDestination()
           capture=new MediaRecorder(bus.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000})
           capture.ondataavailable=e=>data.push(e.data)
           capture.start()
           begin=performance.now()
           const clock=context.currentTime
           window.mixSeconds=()=>context.currentTime-clock
         }
         if(this.context===context)connect.call(this,bus)
       }
       return result
     }
     window.stopMix=async()=>{
       const stopped=new Promise(done=>{capture.onstop=()=>done()})
       capture.stop()
       await stopped
       const bytes=new Uint8Array(await new Blob(data).arrayBuffer())
       let b64=''
       for(let i=0;i<bytes.length;i+=30000)b64+=btoa(String.fromCharCode(...bytes.subarray(i,i+30000)))
       return {b64,begin,end:performance.now()}
     }
   }
 }
 HTMLMediaElement.prototype.play=function(...args){
   const url=this.src
   if(record&&context&&!linked.has(this)){
     const node=context.createMediaElementSource(this)
     node.connect(context.destination)
     linked.add(this)
   }
   return html.apply(this,args).then(v=>{stamp(url,this.playbackRate,'media',this.volume);return v})
 }
}
