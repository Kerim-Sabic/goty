// This script and the verified inventory are embedded into the local review page.
const $=id=>document.getElementById(id)
const video=document.querySelector('video'),format=$('format'),language=$('lang'),lengthChoice=$('length')
let captionsURL='',current,request=0
format.value=matchMedia('(max-width: 735px) and (orientation: portrait)').matches?'V':'W'
const labels={en:'English',bs:'Bosanski',hr:'Hrvatski',sr:'Српски'}
const shape={W:'1920 × 1080',V:'1080 × 1920',S:'1080 × 1080',F:'1080 × 1350'}

function showCaption(){
 const lang=language.value
 video.querySelectorAll('track').forEach(t=>t.remove())
 if(captionsURL)URL.revokeObjectURL(captionsURL)
 const caption=tracks[current.cut][lang||'en']
 captionsURL=URL.createObjectURL(new Blob([caption],{type:'text/vtt;charset=utf-8'}))
 $('captions').href=captionsURL
 $('captions').download=current.cut+'.'+(lang||'en')+'.vtt'
 $('captions').textContent='Save '+(lang?labels[lang]:'English')+' VTT'
 if(!lang)return
 const track=document.createElement('track')
 track.kind='captions'
 track.label=labels[lang]
 track.srclang=lang
 track.src=captionsURL
 track.default=true
 video.append(track)
 track.track.mode='showing'
}

function choose(id,changeShape=false){
 const ticket=++request
 const [,title,description]=stories.find(s=>s[0]===id)
 const seconds=video.currentTime||0,rate=video.playbackRate
 const playing=!video.paused&&!video.ended
 video.pause()
 if(current?.id!==id){
   lengthChoice.replaceChildren(...films.filter(f=>f.id===id&&f.gate==='V').map(f=>new Option(f.seconds+' seconds',f.seconds)))
   lengthChoice.disabled=lengthChoice.options.length===1
 }
 current=films.find(f=>f.id===id&&f.gate===format.value&&String(f.seconds)===lengthChoice.value)
 $('shot').textContent=id+'    /    Private screening'
 $('name').textContent=title
 $('copy').textContent=description
 $('detail').textContent=shape[format.value]+'  ·  24 fps  ·  '+(current.bytes/1e6).toFixed(1)+' MB'
 $('save').href='../'+current.file
 video.setAttribute('aria-label',title)
 video.dataset.gate=current.gate
 video.poster=current.cut+'-'+format.value+'.jpg'
 video.preload=changeShape&&seconds>0?'metadata':'none'
 video.onloadedmetadata=null
 video.src='../'+current.file
 video.playbackRate=rate
 showCaption()
 if(changeShape&&seconds>0){
   video.onloadedmetadata=()=>{
     if(request!==ticket)return
     video.currentTime=Math.min(video.duration,seconds)
     if(playing)video.play().catch(()=>{})
   }
   video.load()
 }
 document.querySelectorAll('.story').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===id?'true':'false'))
 $('stems').replaceChildren(...['master','game','character','foley','effects','music','location','cue-sheet'].map(stem=>{
   const a=document.createElement('a')
   a.textContent=stem==='cue-sheet'?'Cue sheet':stem[0].toUpperCase()+stem.slice(1)
   a.href='../'+current.sound+stem+(stem==='cue-sheet'?'.csv':'.wav')
   a.download=current.cut+'-'+a.href.split('/').pop()
   return a
 }))
}
for(const button of document.querySelectorAll('.story'))button.addEventListener('click',()=>{
 choose(button.dataset.id)
 $('cinema').scrollIntoView({block:'start'})
})
format.addEventListener('change',()=>choose(current.id,true))
lengthChoice.addEventListener('change',()=>choose(current.id))
language.addEventListener('change',showCaption)
choose('B01')
