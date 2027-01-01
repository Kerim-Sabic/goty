// Only a requested, sustained voice may recover. A missed effect stays missed.
// Wait for a real connectivity or interaction edge. Never poll a missing file.
export function onAudioRetry(attempt:()=>void){
  let waiting=false
  const events=['online','pointerdown','keydown'] as const
  function cancel(){
    if(!waiting)return
    waiting=false
    for(const name of events)window.removeEventListener(name,retry)
  }
  function retry(e:Event){
    if(!waiting||document.hidden||e.type==='keydown'&&(e as KeyboardEvent).repeat)return
    if(e.type!=='online'&&navigator.onLine===false)return
    cancel()
    attempt()
  }
  return {
    arm(){
      if(waiting)return
      waiting=true
      for(const name of events)window.addEventListener(name,retry)
    },
    cancel
  }
}

// The existing media source remains unusable after a network error until load().
// Autoplay denial, in contrast, only needs a gesture. Keep its buffered data.
export function sustain(player:HTMLAudioElement,current:()=>boolean){
  let stopped=false,pending=false
  const events=onAudioRetry(start)
  const failed=()=>{if(!stopped&&current())events.arm()}
  function start(){
    if(stopped||pending||!current())return
    events.cancel()
    pending=true
    if(player.error)player.load()
    void player.play().then(()=>{pending=false},()=>{pending=false;failed()})
  }
  player.onerror=failed
  if(player.loop){
    // Some media backends rewind a loop but leave it paused. Require proof
    // that this very player reached the end before resuming at zero.
    let nearEnd=false
    player.ontimeupdate=()=>{
      if(player.duration>0&&player.currentTime>player.duration-1.5)nearEnd=true
      else if(player.currentTime>.25)nearEnd=false
    }
    player.onpause=()=>{
      if(!nearEnd||!player.loop||!player.paused||player.error||document.hidden)return
      if(player.currentTime>.25&&!player.ended)return
      nearEnd=false
      if(player.ended)player.currentTime=0
      start()
    }
  }
  function disarm(){
    stopped=true
    events.cancel()
    player.onpause=player.ontimeupdate=player.onerror=null
  }
  return {
    start,
    disarm,
    stop(){
      disarm()
      player.pause()
    }
  }
}
