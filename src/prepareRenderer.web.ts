import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web'

// Skia caches its first initialization promise. A failed Wasm download needs a
// fresh boot. This path cannot import the Skia-backed React tree or its fonts.
function retryScreen(){
  const locale = navigator.language.split('-')[0]
  const [reason, retry] = ({
    bs: ['Nije moguće učitati svijet. Provjeri vezu.', 'Pokušaj ponovo'],
    hr: ['Nije moguće učitati svijet. Provjeri vezu.', 'Pokušaj ponovno'],
    sr: ['Свет не може да се учита. Провери везу.', 'Покушај поново'],
  } as Record<string,string[]>)[locale] ?? ['The world couldn’t load. Check your connection.', 'Try again']
  const screen = document.createElement('main')
  screen.id = 'witlands-recovery'
  screen.style.cssText = 'position:fixed;inset:0;display:grid;align-content:center;justify-items:center;background:#101A2B;color:white;padding:24px;text-align:center;font:600 18px/1.4 system-ui,sans-serif'
  const title = document.createElement('h1')
  title.textContent = 'Witlands'
  title.style.cssText = 'margin:0;font-weight:900'
  const status = document.createElement('p')
  status.textContent = reason
  status.setAttribute('role','alert')
  const button = document.createElement('button')
  button.style.cssText = 'cursor:pointer;font:800 18px system-ui,sans-serif;border:none;border-bottom:5px solid #D99400;background:#FFC21A;color:#101A2B;border-radius:16px;padding:15px 30px'
  button.textContent = retry
  button.onclick = () => window.location.reload()
  screen.append(title, status, button)
  document.body.append(screen)
}

async function bootGraphics(){
  // Fetch first so an interrupted request is handled before the Wasm runtime
  // starts. Otherwise a failed download inside the runtime also aborts JS.
  const response=await fetch('/canvaskit.wasm')
  if(!response.ok)throw Error('Graphics unavailable')
  const source=await response.blob()
  const bytes=new Uint8Array(await source.slice(0,4).arrayBuffer())
  if(bytes[0]!==0||bytes[1]!==97||bytes[2]!==115||bytes[3]!==109)throw Error('Invalid graphics response')
  const url=URL.createObjectURL(source.type==='application/wasm'?source:new Blob([source],{type:'application/wasm'}))
  try{await LoadSkiaWeb({locateFile:()=>url})}finally{URL.revokeObjectURL(url)}
}
export function prepareRenderer(ready: () => void) {
  // RN Web renders both native buttons and role-based pressables. Give custom
  // game controls and the common button the same high-contrast keyboard cue.
  if(!document.getElementById('witlands-controls')){
    const css=document.createElement('style')
    css.id='witlands-controls'
    css.textContent=`
      :is(button,[role=button],[role=switch],[role=slider],[role=tab],[role=link],input){touch-action:manipulation;scroll-margin:5px}
      :is(button,[role=button],[role=switch],[role=slider],[role=tab],[role=link],input,[tabindex]):focus-visible{
        outline:3px solid #FFF5B3!important;outline-offset:-2px;box-shadow:0 0 0 3px #102541,0 0 0 5px #FFF5B3!important;z-index:2}
      @media (hover:hover) and (pointer:fine){
        :is(button,[role=button],[role=tab],[role=link]):not(:disabled,[aria-disabled=true]):hover{filter:brightness(1.09);cursor:pointer}
      }
      @media (forced-colors:active){:focus-visible{outline:3px solid Highlight!important}}
    `
    document.head.append(css)
  }
  let shown=false
  const failed=()=>{if(!shown){shown=true;retryScreen()}}
  const timeout=setTimeout(failed,18000)
  void bootGraphics().then(()=>{
    clearTimeout(timeout)
    if(shown)document.getElementById('witlands-recovery')?.remove()
    ready()
  },()=>{
    clearTimeout(timeout)
    failed()
  })
}
