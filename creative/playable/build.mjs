// One offline document per real game. This is an internal preview, with no
// network transport, storage, store links, external libraries or save imports.
import {readFileSync, mkdirSync, writeFileSync, realpathSync} from 'node:fs'
import {dirname, relative, resolve, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import ts from 'typescript'

const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)))
const at = (...parts)=>resolve(root,...parts)
const assetRoot = at('assets')
const titles = new Map(Object.entries({
  line:'One Line', scale:'To Scale', touchdown:'Touchdown',
  top:'Top That', nobody:'Nobody Said That', perfect:'Perfect',
  angle:'Instinct · Angle', landing:'Instinct · Landing', discovery:'Nobody Said That'
}))
const mime={webp:'image/webp',png:'image/png',ttf:'font/ttf',jpg:'image/jpeg'}
const sha = bytes=>createHash('sha256').update(bytes).digest('hex')
const clean = name=>name.split(sep).join('/')
function uri(name) {
  const path=realpathSync(resolve(assetRoot,name))
  const type=mime[name.split('.').at(-1)]
  if(!path.startsWith(assetRoot+sep)||!type) throw Error('Unsupported asset '+name)
  return 'data:'+type+';base64,'+readFileSync(path).toString('base64')
}
const fonts=[['Onest','onest'],['Bricolage','bricolagegrotesque']]
const style=fonts.map(([name])=>'@font-face{font-family:'+name+';src:url("'+uri('fonts/'+name+'.ttf')+'") format("truetype");font-display:swap}').join('\n')+
  '\n'+readFileSync(at('creative/playable/shell.css'),'utf8')
const credits=fonts.map(([,name])=>readFileSync(at('licenses/'+name+'-OFL.txt'),'utf8')).join('\n')
const quote=s=>JSON.stringify(s).replaceAll('<','\\u003c')

function bundle(id) {
  const modules=new Map(), assets={}, inputs={}
  function visit(path) {
    const absolute=realpathSync(path)
    const key=clean(relative(root,absolute))
    if(modules.has(key))return key
    const js=key==='creative/playable/'+id+'.ts'||/^packages\/game-core\/[\w/-]+\.ts$/.test(key)
    const json=key==='assets/crowd/crowd.json'||/^(content|art)\/[\w/-]+\.json$/.test(key)
    if(!js&&!json)throw Error('Unexpected game dependency '+key)
    const source=readFileSync(absolute,'utf8')
    inputs[key]=sha(source)
    modules.set(key,'')
    if(json){
      modules.set(key,'module.exports = JSON.parse('+quote(JSON.stringify(JSON.parse(source)))+');')
      return key
    }
    // Use literal references only. Resolve the imports that remain after
    // stripping type-only dependencies. Keep each file in its own closure.
    const result=ts.transpileModule(source,{fileName:key,reportDiagnostics:true,
      compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,
        esModuleInterop:true,removeComments:true,isolatedModules:true}})
    for(const diagnostic of result.diagnostics??[]){
      if(diagnostic.category===ts.DiagnosticCategory.Error)throw Error(key+' '+ts.flattenDiagnosticMessageText(diagnostic.messageText,'\n'))
    }
    const body=result.outputText.replace(/\brequire\((['"])([^'"]+)\1\)/g,(_,q,name)=>{
      if(!name.startsWith('.'))throw Error('External module '+name)
      return 'use('+quote(visit(resolve(dirname(absolute),name)))+')'
    })
    for(const [, ,name] of body.matchAll(/\basset\(\s*(['"])([\w./-]+)\1\s*\)/g)){
      if(!Object.hasOwn(assets,name))assets[name]=uri(name)
    }
    if(/\brequire\(|\bimport\(|\beval\(|\bnew Function\(/.test(body))throw Error('Dynamic code in '+key)
    modules.set(key,body)
    return key
  }
  const entry=visit(at('creative/playable/'+id+'.ts'))
  const parts=[...modules].map(([key,body])=>quote(key)+':function(module,exports,use){\n'+body+'\n}').join(',\n')
  const script=[
    '(function(){"use strict";',
    'const files='+quote(assets)+';',
    'function asset(key){if(!Object.hasOwn(files,key))throw Error("Missing media "+key);return files[key]}',
    'const registry={'+parts+'},cache=Object.create(null);',
    'function use(key){if(!cache[key]){const item=cache[key]={exports:{}};registry[key](item,item.exports,use)}return cache[key].exports}',
    'use('+quote(entry)+');})();'
  ].join('\n').replace(/<\/script/gi,'<\\/script')
  const hash=createHash('sha256').update(script.replaceAll('\r\n','\n')).digest('base64')
  const policy="default-src 'none'; connect-src 'none'; script-src 'sha256-"+hash+"'; img-src data:; font-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'"
  const html=['<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta name="ad.orientation" content="portrait,landscape">',
    '<meta http-equiv="Content-Security-Policy" content="'+policy+'">',
    '<meta name="referrer" content="no-referrer"><title>'+titles.get(id)+' · Witlands</title>',
    '<style>'+style+'</style></head><body><main>',
    '<header class="brand"><b>WITLANDS</b><span>'+titles.get(id)+'</span></header>',
    '<div id="game"></div><noscript>This puzzle needs JavaScript to play.</noscript></main>',
    '<script>'+script+'</script>',
    '<template id="font-licenses">'+credits.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template>',
    '</body></html>\n'].join('\n').replaceAll('\r\n','\n')
  return {html,info:{id,bytes:Buffer.byteLength(html),sha256:sha(html),inputs,media:Object.keys(assets)}}
}

const [folder,...names]=process.argv.slice(2)
// Retain the six original default exports for the archived campaign.
const targets=names.length?names:['line','scale','touchdown','top','nobody','perfect']
if(!folder||targets.some(id=>!titles.has(id))||new Set(targets).size!==targets.length){
  throw Error('Pass a fresh output directory followed by optional game IDs')
}
const output=resolve(folder)
mkdirSync(dirname(output),{recursive:true})
mkdirSync(output)
const info=[]
for(const id of targets){
  const built=bundle(id)
  writeFileSync(resolve(output,id+'.html'),built.html,{flag:'wx'})
  info.push(built.info)
  console.log(id,built.info.bytes,built.info.media.length,'images')
}
writeFileSync(resolve(output,'inventory.json'),JSON.stringify(info,null,2)+'\n',{flag:'wx'})
