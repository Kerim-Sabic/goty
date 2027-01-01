import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web'
import { Asset } from 'expo-asset'
import { bank } from './bank'
import { contact } from './contact'
import { pageContacts } from './actionFeedback'
import { prepareOpening } from './openingPlayer'

// Start the first puzzle while CanvasKit downloads. A tap can now arrive
// before warm() gets through the rest of the effects bank. Use the same
// fetch mode as sound.ts so it can reuse these requests without decoding twice.
function prepareFirstComparison(){
  function hint(id:number,as:'image'|'fetch'){
    const link=document.createElement('link')
    link.rel='preload'
    link.as=as
    if(as==='fetch')link.crossOrigin='anonymous'
    link.href=Asset.fromModule(id).uri
    document.head.append(link)
  }
  try{
    const params=new URLSearchParams(location.search)
    if([...params.keys()].some(k=>k!=='locale'&&k!=='large') || localStorage.length) return
    // The visible images still own readiness and retry in ScaleArt.
    hint(require('../assets/scale/ball.webp'),'image')
    hint(require('../assets/scale/cat.webp'),'image')
    hint(require('../assets/icons/dais.webp'),'image')
    if(typeof AudioContext!=='undefined'){
      for(const key of pageContacts('Round'))for(const id of contact[key])hint(id,'fetch')
      for(const key of ['stretching','object-lands'])for(const id of bank[key])hint(id,'fetch')
    }
    prepareOpening(Asset.fromModule(require('../assets/music/gate.mp3')).uri)
  }catch{
    // Storage may be disabled. Normal loading needs no preload hint.
  }
}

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
  button.style.cssText = 'cursor:pointer;font:800 18px system-ui,sans-serif;border:none;border-bottom:3px solid #EE9E32;background:#FFD46B;color:#101A2B;border-radius:16px;padding:15px 30px'
  button.textContent = retry
  button.onclick = () => window.location.reload()
  screen.append(title, status, button)
  document.body.append(screen)
}

type Boot = {graphics:Promise<Response|null>,fail:()=>void,remember?:(source:Blob)=>Promise<void>}
const boot=()=>(window as Window&{witlandsBoot?:Boot}).witlandsBoot
async function bootGraphics(){
  // Fetch first so an interrupted request is handled before the Wasm runtime
  // starts. Otherwise a failed download inside the runtime also aborts JS.
  const response=await (boot()?.graphics??fetch('/canvaskit.wasm'))
  if(!response?.ok)throw Error('Graphics unavailable')
  const source=await response.blob()
  const bytes=new Uint8Array(await source.slice(0,4).arrayBuffer())
  if(bytes[0]!==0||bytes[1]!==97||bytes[2]!==115||bytes[3]!==109)throw Error('Invalid graphics response')
  const url=URL.createObjectURL(source.type==='application/wasm'?source:new Blob([source],{type:'application/wasm'}))
  try{await LoadSkiaWeb({locateFile:()=>url})}finally{URL.revokeObjectURL(url)}
  void boot()?.remember?.(source)
}
// Keep icon-only actions identifiable even during a slow or interrupted
// download. The browser drops these small local silhouettes on image load.
function initialIcons(){
  const symbols:Record<string,string>={
    'icons/map':'<path d="M3 7 11 3l10 4 8-4v22l-8 4-10-4-8 4Z" fill="#6DE9C5"/><path d="M11 4v20m10-16v20" fill="none"/><circle cx="18" cy="14" r="4" fill="#FF7060"/>',
    'games/locked':'<path d="M9 15v-5a7 7 0 0 1 14 0v5" fill="none" stroke="white" stroke-width="4"/><rect x="5" y="13" width="22" height="16" rx="4"/><path d="M16 18v6" stroke-width="4"/>',
  }
  return Object.entries(symbols).map(([name,shape])=>{
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="#FFD057" stroke="#10203C" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">'+shape+'</svg>'
    return '[data-witlands-pending="'+name+'"]{background:center/contain no-repeat url("data:image/svg+xml,'+encodeURIComponent(svg)+'")}[data-witlands-pending="'+name+'"]>img{visibility:hidden}'
  }).join('\n')
}

export function prepareRenderer(ready: () => void) {
  // RN Web renders both native buttons and role-based pressables. Give custom
  // game controls and the common button the same high-contrast keyboard cue.
  if(!document.getElementById('witlands-controls')){
    const css=document.createElement('style')
    css.id='witlands-controls'
    css.textContent=`
      ${initialIcons()}
      :is(button,[role=button],[role=switch],[role=slider],[role=tab],[role=link],input){touch-action:manipulation;scroll-margin:5px}
      :is(button,[role=button],[role=switch],[role=slider],[role=tab],[role=link],input,[tabindex]):focus-visible{
        outline:3px solid #FFF5B3!important;outline-offset:-2px;box-shadow:0 0 0 3px #102541,0 0 0 5px #FFF5B3!important;z-index:2}
      @media (hover:hover) and (pointer:fine){
        :is(button,[role=button],[role=tab],[role=link]):not(:disabled,[aria-disabled=true]):hover{filter:brightness(1.09);cursor:pointer}
      }
      @supports selector(:has(input:focus-visible)){
        [data-testid="odd-entry"]:has(input:focus-visible){
          outline:3px solid #FFF5B3;outline-offset:3px}
        [data-testid="odd-entry"] input:focus-visible{
          outline:0!important;box-shadow:none!important}
      }
      @media (forced-colors:active){:focus-visible{outline:3px solid Highlight!important}}
    `
    document.head.append(css)
  }
  // The full export owns its loading and retry controls before the game JS runs.
  // Story and development entries can also mount outside the exported HTML.
  const shell=boot()
  if(shell){
    prepareFirstComparison()
    void bootGraphics().then(ready,shell.fail)
    return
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
