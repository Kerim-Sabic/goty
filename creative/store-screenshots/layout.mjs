// Offline art direction for the store review. No network, writes or browser launch.
import {existsSync, readFileSync, openSync, readSync, closeSync} from 'node:fs'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {join, resolve, relative} from 'node:path'

const root = fileURLToPath(new URL('../../', import.meta.url))
const outputs = resolve(root, '../../outputs')
const art = (...parts) => join(root, 'assets', ...parts)
const local = path => pathToFileURL(path).href
const copy = JSON.parse(readFileSync(new URL('copy.json', import.meta.url), 'utf8'))
const font = readFileSync(art('fonts/Black.ttf')).toString('base64')
export const sizes = {tall:{width:1320,height:2868}, compact:{width:1080,height:1920}}
export const locales = ['en','bs','hr','sr']
export const pages = [1,2,3,4,5,6,7,8,9,10,'world','character']

// A negative offset puts the miniature to the left of the type.
// Composition and prop stay outside the captured rectangle.
const scenes = {
  1: ['survey','02-survey','petalreach','realm/flight/petalreach',-33,-9,'#76fae9'],
  2: ['globe','05-globe','cloudbreak','games/parachute',29,13,'#ffcf64'],
  3: ['bloom','01-bloom','petalreach','icons/banner',-26,-11,'#ffd277',true],
  4: ['siege','03-siege','emberfall','siege/heavy',28,22,'#ffba64'],
  5: ['arena','04-arena','meridian','icons/hand',-24,-14,'#82ffdd'],
  6: ['fridge','02-fridge','meadow','scale/fridge',27,9,'#ffda66',true],
  7: ['lock','08-lock','meridian','games/display-vault',-25,-9,'#ffda73'],
  8: ['treasure','06-treasure','glacier','treasure/closed',33,7,'#ffcb5c'],
  9: ['meridian','05-meridian','meridian','meridian-wear/1-pet',-27,-6,'#79ffef',true],
  10:['crossing','03-crossing','petalreach','games/paw-rest',32,0,'#ffda73'],
  world:['world','04-island','petalreach','realm/flight/petalreach',-37,6,'#ffcd65',true],
  character:['character','01-pip','petalreach','games/paw-rest',34,0,'#83ffe0']
}
const journey = new Set(['survey','world','meridian','crossing','character'])
const extras = join(root,'.cache/quality/claude/campaign01')
const urlArt = name => local(art(name+'.webp'))

function checkPNG(path,width,height) {
  const fd = openSync(path,'r')
  try {
    const h = Buffer.alloc(24)
    readSync(fd,h,0,24,0)
    if (h.toString('hex',0,8)!=='89504e470d0a1a0a' ||
        h.readUInt32BE(16)!==width || h.readUInt32BE(20)!==height)
      throw new Error('Invalid capture dimensions or format '+path)
  } finally { closeSync(fd) }
}

export function describe({page=1,locale='en',size='tall',extraRoot=extras,journeyRoot}={}) {
  if (!pages.some(p => String(p)===String(page)) || !locales.includes(locale) ||
      !Object.hasOwn(sizes,size)) throw new RangeError('Unknown page, locale or size')
  const [key,scene] = scenes[page]
  const {width,height}=sizes[size]
  const profile = size==='tall' ? 'iphone-69' : 'android'
  const filename = scene+'.png'
  const custom = resolve(extraRoot,size,locale,key==='character'?'07-pip.png':filename)
  const archive = journey.has(key)
    ? join(outputs,'Witlands-layout-90ac1fe',profile,locale,filename)
    : locale==='en' ? join(outputs,'Witlands-store-previews',size,filename) : null
  const file = journeyRoot && journey.has(key) && key!=='character'
    ? resolve(journeyRoot,profile,locale,filename)
    : journeyRoot ? custom : existsSync(custom) ? custom : archive
  if (!file || !existsSync(file)) throw new Error('Missing '+locale+' capture '+custom)
  checkPNG(file,width,height)
  return {page,locale,size,key,width,height,src:local(file),
    source:relative(root,file).replaceAll('\\','/'),lines:copy[key][locale].split('|')}
}

export function render(options={}) {
  const {page,locale,width,height,src,key,lines}=describe(options)
  const [,,sky,prop,offset,tilt,accent,below=false]=scenes[page]
  const left=offset<0
  const span=Math.abs(offset)
  const full=width/height<.5
  const band=full?19.8:21.4
  const screen=Math.round(width*(1-(band+3.7)/100))
  const inset=Math.round((width-screen)/2)
  const align=left?'left':'right'
  return `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8">
<meta name="viewport" content="width=${width}, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src file:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Witlands · ${key} · ${locale}</title>
<style>
@font-face{font-family:Carved;src:url(data:font/ttf;base64,${font}) format("truetype")}
*{box-sizing:border-box}
body{margin:0;background:#081c35}
main{position:relative;overflow:hidden;width:${width}px;height:${height}px;isolation:isolate;
 --accent:${accent};--s:${width/100}px;font-family:Carved,sans-serif;
 background:linear-gradient(${below?0:180}deg,#07132dec 0%,#10264683 20%,transparent 43%,#04122447),
 url("${urlArt('horizon/'+sky)}") center/cover}
header{position:absolute;inset-inline:0;${below?'bottom':'top'}:0;height:${band}%;display:flex;align-items:center;
 padding-${below?'bottom':'top'}:calc(2.4 * var(--s))}
.copy{position:absolute;${left?'right':'left'}:6%;width:${86-span}%;text-align:${align};color:#fff8de}
.brand{display:flex;align-items:center;justify-content:${left?'start':'end'};gap:.55em;font-size:calc(2.9 * var(--s));
 line-height:1.12;letter-spacing:.14em;color:#ffe4a0;text-shadow:0 .1em #613526,0 .2em .3em #081023;margin-bottom:.85em}
.brand:before,.brand:after{content:"";width:1.9em;height:.08em;background:linear-gradient(90deg,transparent,#ffc96a)}
.brand:after{transform:scaleX(-1)}
h1{margin:0;font-weight:400;letter-spacing:-.036em;line-height:1.04}
h1 span{display:inline-block;white-space:nowrap;
 text-shadow:0 .026em #ad906f,0 .052em #764a45,0 .09em #122039,0 .14em .12em #081127}
h1 span:last-child{color:var(--accent);text-shadow:0 .035em color-mix(in srgb,var(--accent),#422556 44%),
 0 .068em #322440,0 .12em .13em #080f27}
.figure{position:absolute;${align}:4.5%;width:${span}%;height:72%;display:grid;place-items:center}
.figure:before{content:"";position:absolute;width:127%;aspect-ratio:1;border-radius:50%;
 background:radial-gradient(circle,color-mix(in srgb,var(--accent) 32%,transparent),transparent 69%)}
.figure img{position:absolute;width:100%;height:100%;object-fit:contain;transform:rotate(${tilt}deg);
 filter:drop-shadow(0 calc(.9 * var(--s)) calc(.64 * var(--s)) #05112999)}
.ring{position:absolute;width:96%;aspect-ratio:1;border-radius:50%;border:calc(.15 * var(--s)) solid #ffdb874a;
 outline:calc(.12 * var(--s)) solid #ffdc8940;outline-offset:calc(1.3 * var(--s))}
.ring:before,.ring:after{content:"";position:absolute;width:6%;aspect-ratio:1;background:#ffe39d;
 clip-path:polygon(50% 0,62% 37%,100% 50%,62% 63%,50% 100%,38% 63%,0 50%,38% 37%)}
.ring:before{left:12%;top:11%}.ring:after{right:5%;bottom:20%}
/* Use the sight-line, orbit and enamel diamond from the real puzzles. */
[data-page="1"] .ring,[data-page="6"] .ring{
 background:repeating-conic-gradient(#ffdfa6aa 0deg 1deg,transparent 1deg 10deg);
 mask:radial-gradient(closest-side,transparent 88%,black 89%);transform:rotate(-15deg)}
[data-page="2"] .ring{transform:rotate(-30deg) scaleX(1.38) scaleY(.72)}
[data-page="7"] .ring,[data-page="8"] .ring{border-radius:12%;transform:rotate(45deg) scale(.84)}
[data-page="world"] .ring{background:radial-gradient(circle at 42% 28%,#fffbe7,#ffcc79 78%);
 width:75%;box-shadow:0 0 calc(6 * var(--s)) #fc976390}
[data-page="character"] .ring,[data-page="10"] .ring{width:70%;border:none;
 background:linear-gradient(#ffe6a8,#ff9672);outline:none}
.mount{position:absolute;left:${inset}px;${below?'top':'bottom'}:${Math.round(height*.037)}px;width:${screen}px;
 box-shadow:0 0 0 calc(.6 * var(--s)) #091627,0 calc(1.5 * var(--s)) calc(4 * var(--s)) #040c23bd}
.mount:before{position:absolute;content:"";inset:calc(-1.36 * var(--s));z-index:-1;border-radius:calc(1.28 * var(--s));
 background:linear-gradient(122deg,#ffefb8 3%,#c47a2b 19%,#ffe39a 31%,#955123 54%,#ffdd81 78%,#fee3a0);
 box-shadow:0 0 0 calc(.28 * var(--s)) #4f2a24,0 calc(.62 * var(--s)) 0 #301c2d}
#screen{display:block;width:100%;height:auto}
</style></head>
<body><main id="slide" data-page="${page}">
<header><div class="figure" aria-hidden="true"><div class="ring"></div><img src="${urlArt(prop)}" alt=""></div>
<div class="copy"><div class="brand">WITLANDS</div>
<h1><span>${lines[0]}</span><br><span>${lines[1]}</span></h1></div></header>
<div class="mount"><img id="screen" src="${src}" alt="${key}" width="${width}" height="${height}"></div>
</main>
<script>
window.ready=(async()=>{
 const one=s=>document.querySelector(s), box=s=>one(s).getBoundingClientRect()
 const sky=new Image()
 sky.src="${urlArt('horizon/'+sky)}"
 const [faces]=await Promise.all([document.fonts.load('100px Carved'), sky.decode(),...Array.from(document.images,i=>i.decode())])
 if (!faces.length) throw new Error('Missing local typeface')
 await document.fonts.ready
 const title=one('h1'), lines=[...title.querySelectorAll('span')]
 title.style.fontSize='100px'
 const longest=Math.max(...lines.map(l=>l.getBoundingClientRect().width))
 title.style.fontSize=Math.floor(Math.min(${width*.12},box('.copy').width*98/longest,
   (box('header').height-${width*.137})/2.08))+'px'
 const screen=box('#screen'), copy=box('.copy')
 if(Math.abs(screen.width-${screen})>1 || Math.abs(screen.height-${screen*height/width})>1) throw new Error('Unexpected screen size')
 if (copy.top<${height*.025} || copy.bottom>${height*.975} ||
    lines.some(l=>l.getBoundingClientRect().width>copy.width+1) ||
    Math.max(screen.top-copy.bottom,copy.top-screen.bottom)<${width*.023})
   throw new Error('Unsafe type or screen spacing')
 return {screen:screen.toJSON(),heading:copy.toJSON(),fontSize:parseInt(title.style.fontSize)}
})()
</script></body></html>`
}
