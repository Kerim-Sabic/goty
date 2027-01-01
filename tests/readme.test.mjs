import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

// Offline check of the root README as GitHub shows it. Every repo-local link
// and image must exist with the exact spelling, and nothing may point at a
// private or machine-specific location. External addresses are never fetched.

const blank=s=>s.replace(/[^\n]/g,' ')
// Hide code and comments but keep every offset, so line numbers stay true.
function prose(text,spans=true){
 let fence
 const lines=text.split('\n').map(line=>{
  const mark=/^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
  if(fence){
   if(mark&&mark[0]===fence[0]&&mark.length>=fence.length&&!line.replace(mark,'').trim())fence=undefined
   return blank(line)
  }
  if(mark){fence=mark;return blank(line)}
  return spans?line.replace(/(`+)(?!`).+?\1(?!`)/g,blank):line
 })
 return lines.join('\n').replace(/<!--[^]*?-->/g,blank)
}
// The bracket that opens the label closing at `end` tells a picture from a link.
function picture(text,end){
 for(let i=end,depth=0;i>=0;i--){
  if(text[i]===']')depth++
  else if(text[i]==='['&&--depth===0)return text[i-1]==='!'
 }
 return false
}
export function destinations(text){
 const body=prose(text),found=[]
 const add=(dest,image,at)=>found.push({dest,image,line:body.slice(0,at).split('\n').length})
 for(const m of body.matchAll(/\]\(\s*(<[^>\n]*>|(?:[^\s()]|\([^\s()]*\))*)/g))add(m[1],picture(body,m.index),m.index)
 for(const m of body.matchAll(/^ {0,3}\[[^\]\n]+\]:\s*(<[^>\n]*>|\S+)/gm))add(m[1],false,m.index)
 for(const tag of body.matchAll(/<[a-zA-Z][^>]*>/g)){
  for(const m of tag[0].matchAll(/\s(href|src|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)){
   add((m[2]??m[3]??m[4]).replace(/&amp;/g,'&'),m[1].toLowerCase()!=='href',tag.index)
  }
 }
 return found.map(f=>({...f,dest:f.dest.replace(/^<|>$/g,'').trim()})).sort((a,b)=>a.line-b.line)
}
// GitHub heading anchors, plus explicit id or name attributes. Words in
// inline code are part of a heading, so only fences and comments are hidden.
export function anchors(text){
 const body=prose(text,false),seen=new Map(),ids=new Set()
 for(const m of body.matchAll(/^ {0,3}#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*$/gm)){
  const label=m[1].replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/[*`]|<[^>]+>/g,'')
  const slug=label.toLowerCase().replace(/[^\p{L}\p{N}\p{M}\p{Pc} -]/gu,'').replace(/ /g,'-')
  const count=seen.get(slug)??0
  seen.set(slug,count+1)
  ids.add(count?slug+'-'+count:slug)
 }
 for(const m of body.matchAll(/\s(?:id|name)\s*=\s*["']([^"']+)["']/gi))ids.add(m[1].toLowerCase())
 return ids
}
const secret=[
 [/^[a-z]:[\\/]/i,'a drive path from one computer'],
 [/^file:/i,'a file: address'],
 [/^(\\\\|~|\/(users|home)\/)/i,'a path from one computer'],
 [/(^|[\\/])\.cache([\\/]|$)/i,'the private .cache folder'],
]
// files: {list(dir) → names or undefined, size(path) → bytes or undefined for
// a folder, read(path) → text}. Paths are repo-relative with forward slashes.
export function problems(text,files,name='README.md'){
 const own=anchors(text),out=[]
 for(const {dest,image,line} of destinations(text)){
  const fail=why=>out.push(`${name}:${line} ${image?'image':'link'} "${dest}": ${why}`)
  const hidden=value=>secret.find(([rule])=>rule.test(value))?.[1]
  if(!dest){fail('the destination is empty');continue}
  if(hidden(dest)){fail('points at '+hidden(dest));continue}
  if(/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(dest))continue
  const [target,...rest]=dest.split('#')
  let path,fragment
  try{
   path=decodeURIComponent(target.split('?')[0])
   fragment=decodeURIComponent(rest.join('#')).toLowerCase()
  }catch{fail('has a broken percent escape');continue}
  if(hidden(path)){fail('points at '+hidden(path));continue}
  if(path.includes('\\')){fail('uses a backslash. Use forward slashes');continue}
  const parts=[]
  let outside=false
  for(const part of path.split('/')){
   if(part==='..'){if(!parts.length)outside=true;parts.pop()}
   else if(part&&part!=='.')parts.push(part)
  }
  if(outside){fail('leaves the repository');continue}
  let folder='',missing
  for(const part of parts){
   const names=files.list(folder)
   if(!names?.includes(part)){
    const near=names?.find(n=>n.toLowerCase()===part.toLowerCase())
    missing=near?`"${part}" is spelled "${near}" in ${folder||'the repository root'}. Paths are case-sensitive on GitHub`:
     `"${part}" does not exist in ${folder||'the repository root'}`
    break
   }
   folder=folder?folder+'/'+part:part
  }
  if(missing){fail(missing);continue}
  const size=parts.length?files.size(folder):undefined
  if(image&&!size){fail(size===0?'the image file is empty':'an image must be a file');continue}
  if(!fragment)continue
  const page=!parts.length?own:/\.(md|markdown)$/i.test(folder)&&size!==undefined?anchors(files.read(folder)):undefined
  if(page&&!page.has(fragment))fail(`no heading or anchor "#${fragment}" in ${parts.length?folder:name}`)
 }
 return out
}

const root=fileURLToPath(new URL('..',import.meta.url))
const lists=new Map()
const disk={
 list(dir){
  if(!lists.has(dir)){
   try{lists.set(dir,readdirSync(root+dir))}catch{lists.set(dir,undefined)}
  }
  return lists.get(dir)
 },
 size(path){const s=statSync(root+path);return s.isFile()?s.size:undefined},
 read:path=>readFileSync(root+path,'utf8'),
}
// An in-memory repository for the cases below. A key ending in / is a folder.
function memory(tree){
 const keys=Object.keys(tree)
 return {
  list(dir){
   const prefix=dir?dir+'/':''
   const inside=keys.filter(k=>k.startsWith(prefix)&&k.length>prefix.length)
   return inside.length||keys.includes(prefix)?[...new Set(inside.map(k=>k.slice(prefix.length).split('/')[0]))]:undefined
  },
  size:path=>typeof tree[path]==='string'?tree[path].length:undefined,
  read:path=>tree[path],
 }
}

test('every local link and image in the README resolves, and none is private',()=>{
 const found=problems(readFileSync(root+'README.md','utf8'),disk)
 assert.equal(found.length,0,'\n'+found.join('\n'))
})

const repo=memory({
 'docs/Guide.md':'# Guide\n\n## Set up\n\n## Set up\n\n<a id="Deep"></a>',
 'docs/my notes.md':'# Notes',
 'art/hero (1).png':'png','art/empty.png':'','src/':'',
})
const here='# Title\n\n## Play: on this computer!\n\n## `npm` & **more**\n\n'
const verdict=body=>problems(here+body,repo)

test('valid links, anchors, escapes, queries and ignored text pass',()=>{
 assert.deepEqual(verdict([
  '[a](docs/Guide.md) [b](./docs/Guide.md#set-up-1) [c](docs/Guide.md?plain=1#deep) [d](docs/my%20notes.md)',
  '[e](<docs/my notes.md>) [f](src/) [g](src) [h](#play-on-this-computer) [i](#npm--more) [j](docs/../docs/Guide.md "Title")',
  '[![alt](art/hero%20(1).png)](docs/Guide.md) <img src="art/hero (1).png" width="10"> <a href="docs/Guide.md#Guide">k</a>',
  '[l](https://example.invalid/x.md) [m](mailto:someone@example.invalid) [n](//example.invalid/y) [ref]: docs/Guide.md',
  'Inline `[x](missing.md)` and `.cache/preview` stay untouched. <!-- [y](missing.md) -->',
  '```sh\n[z](missing.md) ![z](Q:/Example/z.png)\n```',
  '~~~\n<img src=".cache/z.png">\n~~~',
 ].join('\n\n')),[])
})

test('each kind of broken or private destination is reported with its line',()=>{
 const cases=[
  ['[a](docs/missing.md)',/link "docs\/missing\.md": "missing\.md" does not exist in docs/],
  ['[a](docs/guide.md)',/spelled "Guide\.md" in docs.*case-sensitive/],
  ['[a](Docs/Guide.md)',/spelled "docs" in the repository root/],
  ['![a](art/hero.png)',/image "art\/hero\.png": "hero\.png" does not exist/],
  ['![a](art/empty.png)',/image file is empty/],
  ['![a](art/)',/an image must be a file/],
  ['<img src="art/Hero (1).png">',/image .*spelled "hero \(1\)\.png"/],
  ['<a href=\'docs/none.md\'>a</a>',/link "docs\/none\.md"/],
  ['[a](#nowhere)',/no heading or anchor "#nowhere" in README\.md/],
  ['[a](docs/Guide.md#set-up-2)',/no heading or anchor "#set-up-2" in docs\/Guide\.md/],
  ['[a](docs/my%2notes.md)',/broken percent escape/],
  ['[a](docs/my notes.md)',/"my" does not exist in docs/],
  ['[a](docs\\Guide.md)',/backslash/],
  ['[a](../outside.md)',/leaves the repository/],
  ['[a]()',/destination is empty/],
  ['[a](Q:/Example/docs/README.md)',/drive path from one computer/],
  ['![a](q:\\Example\\x.png)',/image .*drive path/],
  ['[a](file:///Q:/Example/x.md)',/file: address/],
  ['![a](.cache/preview/shot.png)',/private \.cache folder/],
  ['[a](docs/../%2Ecache/x.md)',/private \.cache folder/],
  ['<img src="/Users/someone/shot.png">',/path from one computer/],
  ['[ref]: docs/gone.md',/link "docs\/gone\.md"/],
 ]
 for(const [body,expected] of cases){
  const found=verdict('line seven\n\n'+body)
  assert.equal(found.length,1,body+' → '+JSON.stringify(found))
  assert.match(found[0],expected,body)
  assert.match(found[0],/^README\.md:9 /,body)
 }
})
