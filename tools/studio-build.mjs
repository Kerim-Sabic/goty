// Studio V2 generator parts: the ruler study on the real scoring module, the
// same module packed for the offline page, and the review register read from git.
// Nothing here writes a file or changes the repository.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {rng,seedFor} from '../packages/game-core/common.ts'
import {chain,generate,scale,scaleScore} from '../packages/game-core/scale.ts'
import {STUDY,bestPosition,formatId,prepare,sweep} from './studio-core.mjs'

export const ROOT=fileURLToPath(new URL('..',import.meta.url))
export const BASE='e0da634'
export const liveGame={chain,generate,scale,scaleScore,rng,seedFor}
const gitAt=root=>(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:256<<20,stdio:['ignore','pipe','pipe']})

// ── Ruler study ─────────────────────────────────────────────────────────────
// Pick the best of 101 fixed positions on seeds 1 to 10,000, then keep it
// frozen for seeds 10,001 to 20,000. Totals are whole numbers so that two runs
// can be compared exactly.
export function runStudy(game=liveGame){
 const train=sweep(game,prepare(game,STUDY.train)),held=sweep(game,prepare(game,STUDY.held))
 return {rounds:STUDY.train[1]-STUDY.train[0]+1,train,held,frozen:[bestPosition(train,0),bestPosition(train,1)]}
}

// ── The scoring module, packed for the page ─────────────────────────────────
// The page runs the study again with this text. It is common.ts and scale.ts as
// Node itself runs them (types blanked out), with the two imports of scale.ts
// replaced by what they import. No rule is rewritten.
export const SOURCES=['packages/game-core/common.ts','packages/game-core/scale.ts','art/benchmarks/sizes.json']
export function bundleGame(root=ROOT){
 const [commonTs,scaleTs,sizes]=SOURCES.map(path=>readFileSync(join(root,path),'utf8'))
 const plain=source=>stripTypeScriptTypes(source).replace(/^export\s+(?=const\b|function\b)/gm,'')
 const imports=[]
 const commonJs=plain(commonTs),scaleJs=plain(scaleTs).replace(/^import\b[^\n]*$/gm,line=>{imports.push(line);return ''})
 if(imports.length!==2||!imports[0].includes("'./common.ts'")||!imports[1].includes('sizes.json')||/^\s*(import|export)\b/m.test(commonJs+'\n'+scaleJs))
  throw Error('common.ts or scale.ts changed shape (imports or exports). Update bundleGame() in tools/studio-build.mjs.')
 return '(function(){"use strict";\n'+commonJs+'\nconst benchmarks='+JSON.stringify(JSON.parse(sizes))+'\n'+scaleJs+'\nreturn {chain,generate,scale,scaleScore,rng,seedFor}})()'
}
export const loadBundle=code=>new Function('return '+code)()
// Git's own content IDs say whether the files studied are the committed ones.
export function provenance(root=ROOT,base=BASE){
 const git=gitAt(root),at=spec=>{try{return git('rev-parse','--verify','--quiet',spec).trim()}catch{return ''}}
 return SOURCES.map(path=>{
  const blob=git('hash-object','--',path).trim()
  return {path,blob,sameAsBase:blob===at(base+':'+path),sameAsHead:blob===at('HEAD:'+path)}
 })
}

// ── Review register ─────────────────────────────────────────────────────────
// 001–211 controls, 212–526 art keys, 527–664 sound takes, 665–712 looks,
// 713–742 phase and music briefs. The order never changes, so neither do the IDs.
const CONTROL=/<(Tap|CTA|Option|TextInput|Pressable|Back|GestureDetector|Action|Control|Switch|Button)\b/g
// Twelve sets of four looks, in the order of docs/studio/v2-input.json, and six
// islands with five briefs each. Both lists are the lead's instruction for t79.
export const LOOK_SETS=['Canal Keepers','Festival of Lights','Ridge Post','Stratosphere','Clock Guild','Opera of Hours','Kiln Workshop','Glass Eclipse','Winter Survey','Northern Theatre','Harbour Hands','Midnight Reef']
export const ISLANDS=['Cloudbreak','Petalreach','Meridian','Emberfall','Frostveil','Sunken Crown']
export const BRIEFS=['Dawn','Noon','Golden','Night','Score (Music)']
export const COUNTS={Control:211,Art:315,Sound:138,Look:48,Brief:30}

const clip=(text,length)=>text.length>length?text.slice(0,length-1).trimEnd()+'…':text
const lines=text=>text.replace(/\r\n?/g,'\n').split('\n')
// Index just past the brace that closes the one at `start`.
function balanced(text,start){
 let depth=0,quote=''
 for(let i=start;i<text.length;i++){
  const ch=text[i]
  if(quote){if(ch==='\\')i++;else if(ch===quote)quote='';continue}
  if(ch==='"'||ch==="'"||ch==='`')quote=ch
  else if(ch==='{')depth++
  else if(ch==='}'&&--depth===0)return i+1
 }
 return text.length
}
// The attributes of a JSX element, from just after its name to its closing '>'.
function openingTag(source,row,from){
 const text=source.slice(row,row+60).join('\n').slice(from)
 let quote=''
 for(let i=0;i<text.length;i++){
  const ch=text[i]
  if(quote){if(ch===quote)quote='';continue}
  if(ch==='"'||ch==="'")quote=ch
  else if(ch==='{')i=balanced(text,i)-1
  else if(ch==='>')return text.slice(0,i)
 }
 return text
}
function attributes(tag){
 const found={},word=/[A-Za-z_][\w-]*/y
 for(let i=0;i<tag.length;){
  if(tag[i]==='{'){i=balanced(tag,i);continue}
  word.lastIndex=i
  const name=word.exec(tag)?.[0]
  if(!name){i++;continue}
  i+=name.length
  if(tag[i]!=='='){found[name]='';continue}
  i++
  if(tag[i]==='{'){const end=balanced(tag,i);found[name]=tag.slice(i+1,end-1).replace(/\s+/g,' ').trim();i=end}
  else if(tag[i]==='"'||tag[i]==="'"){
   const end=tag.indexOf(tag[i],i+1),stop=end<0?tag.length:end
   found[name]=JSON.stringify(tag.slice(i+1,stop));i=stop+1
  }
 }
 return found
}
// The words a player could see, read off an expression: its string literals in
// order. Alternatives are split with a slash, code spliced in between shows as
// an ellipsis, and a literal that is only compared with is left out.
function wording(expression){
 let out='',last=0,any=false
 const gap=code=>/[?:]|\|\||\?\?/.test(code)?' / ':/\+/.test(code)&&/[\w$]/.test(code)?'…':''
 for(const m of expression.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)){
  const before=expression.slice(0,m.index).trimEnd(),after=expression.slice(m.index+m[0].length).trimStart()
  if(/[=!]=$/.test(before)||/^[=!]=/.test(after))continue
  const text=m[2].replace(/\\(.)/g,'$1').replace(/\$\{[^}]*\}/g,'…')
  if(!/[\p{L}\p{N}]/u.test(text))continue
  const code=expression.slice(last,m.index)
  out+=(any?gap(code):/\+\s*$/.test(code)?'…':'')+text
  last=m.index+m[0].length
  any=true
 }
 if(!any)return ''
 if(/^\s*\)*\s*\+\s*[\w$(]/.test(expression.slice(last)))out+='…'
 return out.replace(/\s+/g,' ').replace(/ ?\/ ?/g,' / ').trim()
}
const isLiteral=expression=>/^(["'])(?:\\.|(?!\1)[^\\])*\1$/.test(expression)
const SPOKEN=['label','accessibilityLabel','placeholder','text'],HOOKS=['testID','tid','id']
function describeControl(control){
 const {kind,parts,inside}=control
 const spoken=SPOKEN.find(key=>parts[key]),hook=HOOKS.find(key=>parts[key])
 const said=spoken?wording(parts[spoken]):'',hooked=hook?wording(parts[hook]):''
 // With no fixed words to show, the entry is named by where it sits and what it is given.
 const name=said||hooked||(inside?inside+'() · ':'')+(spoken?parts[spoken]:kind)
 const detail=[kind]
 if(hook)detail.push(hook+' '+(isLiteral(parts[hook])?hooked:parts[hook]))
 if(spoken&&!isLiteral(parts[spoken]))detail.push(spoken+' '+parts[spoken])
 if(inside)detail.push('in '+inside+'()')
 return {name:clip(name,72),detail:clip(detail.join(' · '),160)}
}
// Every control element in a file, in reading order.
function scanControls(source){
 const found=[]
 let inside=''
 source.forEach((text,row)=>{
  // The file-level function or constant the line belongs to.
  inside=/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const)\s+([A-Za-z_$][\w$]*)/.exec(text)?.[1]??inside
  for(const m of text.matchAll(CONTROL)){
   const tag=openingTag(source,row,m.index+m[0].length),parts=attributes(tag)
   found.push({row,kind:m[1],parts,inside,signature:m[1]+' '+tag.replace(/\s+/g,' ').trim(),code:clip(text.trim(),220)})
  }
 })
 return found
}
function controlToday(file,was,today){
 if(!today)return {state:'missing',lines:['src/'+file+' is not in the working tree.']}
 const same=today.filter(now=>now.signature===was.signature)
 if(same.some(now=>now.row===was.row))return {state:'same',lines:['Unchanged: still at '+file+':'+(was.row+1)+'.']}
 if(same.length){
  const near=same.reduce((a,b)=>Math.abs(b.row-was.row)<Math.abs(a.row-was.row)?b:a)
  return {state:'moved',lines:['Same code, now at '+file+':'+(near.row+1)+'.']}
 }
 for(const key of [...HOOKS,...SPOKEN]){
  if(!was.parts[key])continue
  const kin=today.filter(now=>now.kind===was.kind&&now.parts[key]===was.parts[key])
  if(kin.length===1)return {state:'changed',lines:['Edited after '+BASE+'. A '+was.kind+' with the same '+key+' is now at '+file+':'+(kin[0].row+1)+'.']}
 }
 return {state:'changed',lines:['Edited or removed after '+BASE+'. No '+was.kind+' with the same code is in '+file+' today.']}
}
const blobId=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
function webpSize(bytes){
 if(bytes.length<30||bytes.toString('latin1',0,4)!=='RIFF'||bytes.toString('latin1',8,12)!=='WEBP')return null
 const kind=bytes.toString('latin1',12,16)
 if(kind==='VP8X')return [1+bytes.readUIntLE(24,3),1+bytes.readUIntLE(27,3)]
 if(kind==='VP8L'){const bits=bytes.readUInt32LE(21);return [1+(bits&0x3FFF),1+(bits>>>14&0x3FFF)]}
 if(kind==='VP8 ')return [bytes.readUInt16LE(26)&0x3FFF,bytes.readUInt16LE(28)&0x3FFF]
 return null
}
const count=n=>n.toLocaleString('en-US')
function fileToday(root,path,baseBlobs){
 if(!existsSync(join(root,path)))return {state:'missing',text:path+' is not in the working tree.'}
 const bytes=readFileSync(join(root,path)),size=webpSize(bytes),was=baseBlobs.get(path)
 const state=!was?'changed':was===blobId(bytes)?'same':'changed'
 const note=!was?'not in '+BASE:state==='same'?'unchanged since '+BASE:'changed since '+BASE
 return {state,text:[path,size&&size.join(' × ')+' px',count(bytes.length)+' bytes',note].filter(Boolean).join(' · ')}
}
async function looksToday(root){
 try{return (await import(pathToFileURL(join(root,'packages/game-core/petalLooks.ts')).href)).petalLooks}catch{return null}
}

export async function buildRegister({root=ROOT,base=BASE,input,currentText}={}){
 const git=gitAt(root)
 let commit
 try{commit=git('show','-s','--format=%H%n%cI%n%s',base+'^{commit}').trim().split('\n')}
 catch{throw Error('The review register is based on commit '+base+', which this checkout does not have. Run it in the full repository.')}
 input??=JSON.parse(readFileSync(join(root,'docs/studio/v2-input.json'),'utf8'))
 const atBase=path=>git('show',base+':'+path)
 const baseBlobs=new Map(git('ls-tree','-r',base,'--','assets').trim().split('\n').map(line=>{const [meta,path]=line.split('\t');return [path,meta.split(' ')[2]]}))
 const current=path=>{
  const text=currentText?currentText(path):existsSync(join(root,path))?readFileSync(join(root,path),'utf8'):undefined
  return text===undefined?null:lines(text)
 }
 const items=[],add=item=>items.push({id:formatId(items.length+1),...item})

 // Controls: the supplied places, each matched to the element on that line.
 const files=git('ls-tree','--name-only',base,'src/').trim().split('\n').filter(path=>/^src\/[^/]+\.tsx$/.test(path)).sort()
 const scanned=[],was=new Map(),today=new Map()
 for(const path of files){
  const file=path.slice(4),found=scanControls(lines(atBase(path)))
  was.set(file,found)
  for(const control of found)scanned.push(file+':'+(control.row+1))
 }
 const scanAgrees=JSON.stringify(scanned)===JSON.stringify(input.controls)
 const taken=new Map()
 for(const place of input.controls){
  const [file,line]=place.split(':'),nth=taken.get(place)??0
  taken.set(place,nth+1)
  const control=was.get(file)?.filter(c=>c.row===line-1)[nth]
  if(!control)throw Error('docs/studio/v2-input.json lists '+place+', but '+base+' has no control element there.')
  if(!today.has(file)){const now=current('src/'+file);today.set(file,now&&scanControls(now))}
  add({type:'Control',...describeControl(control),group:file,source:'src/'+place,code:control.code,diag:controlToday(file,control,today.get(file))})
 }

 // Art keys and sound takes, exactly as the two generated indexes list them.
 const keysOf=text=>[...text.matchAll(/^\s*'([^']+)':\s*require\('\.\.\/([^']+)'\)/gm)].map(m=>[m[1],m[2]])
 const artToday=new Map(keysOf((current('src/art.ts')??[]).join('\n')))
 for(const [key,path] of keysOf(atBase('src/art.ts'))){
  const file=fileToday(root,path,baseBlobs),listed=artToday.get(key)===path
  add({type:'Art',name:key,group:key.split('/')[0],source:path,detail:'',file:file.state==='missing'?'':path,media:'image',
   diag:{state:listed?file.state:'missing',lines:[listed?'The key is in today’s src/art.ts.':'The key is not in today’s src/art.ts, or points elsewhere.',file.text]}})
 }
 const takesOf=text=>{
  const takes=[];let sound=''
  for(const line of lines(text)){
   sound=/^\s*'([^']+)':\s*\[/.exec(line)?.[1]??sound
   const path=/require\('\.\.\/([^']+)'\)/.exec(line)?.[1]
   if(path)takes.push([sound,path])
  }
  return takes
 }
 const manifestOf=text=>{
  const prompts=new Map(),metrics=new Map()
  try{for(const entry of JSON.parse(text).entries){
   prompts.set(entry.id,entry.prompt)
   for(const take of entry.selected??[])metrics.set(take.file,take.metrics)
  }}catch{}
  return {prompts,metrics}
 }
 const briefed=manifestOf(atBase('audio/manifest.json')).prompts
 const measured=manifestOf((current('audio/manifest.json')??[]).join('\n')).metrics
 const bankToday=new Set(takesOf((current('src/bank.ts')??[]).join('\n')).map(([,path])=>path))
 const baseTakes=takesOf(atBase('src/bank.ts')),perSound=new Map()
 for(const [sound] of baseTakes)perSound.set(sound,(perSound.get(sound)??0)+1)
 const heard=new Map()
 for(const [sound,path] of baseTakes){
  const nth=(heard.get(sound)??0)+1,name=path.split('/').pop(),file=fileToday(root,path,baseBlobs),listed=bankToday.has(path),m=measured.get(name)
  heard.set(sound,nth)
  const info=[listed?'The take is in today’s src/bank.ts.':'The take is not in today’s src/bank.ts.',file.text]
  if(m&&Number.isFinite(m.duration_s)&&Number.isFinite(m.true_peak_dbtp))info.push('Today’s audio manifest: '+m.duration_s.toFixed(2)+' s, true peak '+m.true_peak_dbtp.toFixed(1)+' dBTP.')
  add({type:'Sound',name:name.replace(/\.\w+$/,''),group:sound,source:path,detail:'Take '+nth+' of '+perSound.get(sound)+(briefed.get(sound)?' · '+briefed.get(sound):''),
   file:file.state==='missing'?'':path,media:'audio',diag:{state:listed?file.state:'missing',lines:info}})
 }

 // Looks and briefs come from the lead's list. Nothing about them is in e0da634.
 const catalogue=await looksToday(root)
 input.looks.forEach((entry,i)=>{
  const bar=entry.indexOf('|'),name=(bar<0?entry:entry.slice(0,bar)).trim(),[role,title]=name.split(' · ')
  const known=catalogue?.find(look=>look.name?.en===title&&look.role===role?.toLowerCase())
  const art=known&&[known.art,known.cheer,known.pet].map(key=>'assets/'+key+'.webp'),gone=art?.filter(path=>!existsSync(join(root,path)))
  const diag=!catalogue?{state:'none',lines:['The look catalogue (packages/game-core/petalLooks.ts) could not be read.']}
   :!known?{state:'none',lines:['Not in today’s look catalogue (packages/game-core/petalLooks.ts lists '+catalogue.length+' looks).']}
   :{state:gone.length?'missing':'present',lines:['In today’s look catalogue as '+known.id+'.',gone.length?'Missing art: '+gone.join(', ')+'.':'Still, cheer and companion art are present ('+art.join(', ')+').']}
  add({type:'Look',name,group:LOOK_SETS[Math.floor(i/4)]??'',source:'docs/studio/v2-input.json',detail:bar<0?'':entry.slice(bar+1).trim(),
   file:known&&!gone.includes(art[0])?art[0]:'',media:'image',diag})
 })
 for(const island of ISLANDS)for(const brief of BRIEFS){
  const music=brief===BRIEFS[4],path='assets/music/'+island.toLowerCase().replaceAll(' ','-')+'.mp3',there=music&&existsSync(join(root,path))
  add({type:'Brief',name:island+' · '+brief,group:island,source:music?'Music brief':'Phase brief',detail:'',file:there?path:'',media:'audio',
   diag:music?{state:there?'present':'none',lines:[there?path+' · '+count(readFileSync(join(root,path)).length)+' bytes.':'No file at '+path+' today.']}
    :{state:'none',lines:['No automatic check exists for a phase brief.']}})
 }

 const counts={}
 for(const item of items)counts[item.type]=(counts[item.type]??0)+1
 for(const [type,n] of Object.entries(COUNTS))if(counts[type]!==n)throw Error('Expected '+n+' '+type+' entries from '+base+' and the input, found '+(counts[type]??0)+'.')
 let head='',dirty=0
 try{head=git('rev-parse','--short','HEAD').trim();dirty=git('status','--porcelain').split('\n').filter(Boolean).length}catch{}
 return {items,counts,scanAgrees,base:{rev:base,commit:commit[0],date:commit[1],subject:commit.slice(2).join(' ')},tree:{head,dirty}}
}
