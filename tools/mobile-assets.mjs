// Compare what ships with what the native source declares, without running a client bundle.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,realpathSync} from 'node:fs'
import {basename,dirname,extname,isAbsolute,join,relative,resolve,sep} from 'node:path'
import {createHash} from 'node:crypto'
import ts from 'typescript'

const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const hermes=Buffer.from('c61fbc03c103191f','hex')
const platforms=['ios','android']

function bounded(root,name){
  assert.equal(typeof name,'string')
  const portable=name.replaceAll('\\','/')
  assert.ok(portable.length&&!isAbsolute(portable)&&!portable.split('/').includes('..')&&!portable.includes(':'),'invalid export path')
  const actual=realpathSync(join(root,portable)),rel=relative(root,actual)
  assert.ok(rel&&rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel),'path outside export')
  return readFileSync(actual)
}

export function declaredMedia(root,platform){
  assert.ok(platforms.includes(platform))
  const assets=realpathSync(join(root,'assets')),files=new Map()
  const sources=['App.tsx','index.ts',...readdirSync(join(root,'src'),{recursive:true})
    .filter(f=>/\.tsx?$/.test(f)&&!f.endsWith('.d.ts')).map(f=>join('src',f))]
  for(const name of sources){
    const variant=name.match(/\.(web|ios|android)\.tsx?$/)?.[1]
    if(variant&&variant!==platform)continue
    const file=join(root,name)
    const source=ts.createSourceFile(name,readFileSync(file,'utf8'),ts.ScriptTarget.Latest)
    const visit=node=>{
      const arg=ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='require'
        ?node.arguments[0]:ts.isImportDeclaration(node)?node.moduleSpecifier:undefined
      if(arg&&ts.isStringLiteralLike(arg)&&/^\.{1,2}\/(?:\.\.\/)*assets\//.test(arg.text)&&!arg.text.endsWith('.json')){
        const key=relative(assets,resolve(dirname(file),arg.text)).split(sep).join('/')
        if(!files.has(key))files.set(key,bounded(assets,key))
      }
      ts.forEachChild(node,visit)
    }
    visit(source)
  }
  assert.ok(files.size,'no native media declared')
  return files
}

export function inspectMobile(platform,metadata,files,read){
  const entry=metadata.fileMetadata?.[platform]
  assert.ok(entry&&Array.isArray(entry.assets),'missing '+platform+' manifest')
  assert.ok(entry.bundle.replaceAll('\\','/').startsWith('_expo/static/js/'+platform+'/')&&entry.bundle.endsWith('.hbc'),'incorrect platform bundle')
  const bundle=read(entry.bundle)
  assert.ok(bundle.length>hermes.length&&bundle.subarray(0,hermes.length).equals(hermes),'unexpected Hermes header')
  const shipped=new Map(),seen=new Set()
  let bytes=0
  for(const {path,ext} of entry.assets){
    const key=path.replaceAll('\\','/')
    assert.match(key,/^assets\/[A-Za-z0-9_.-]+$/)
    assert.ok(!seen.has(key),'duplicate export entry '+key)
    seen.add(key)
    const data=read(key)
    assert.ok(data.length,'empty export entry '+key)
    bytes+=data.length
    shipped.set(ext+'/'+digest(data),key)
  }
  const expected=new Set(),byType={},missing=[]
  for(const [name,data] of files){
    const ext=extname(name).slice(1),key=ext+'/'+digest(data)
    expected.add(key)
    byType[ext]=(byType[ext]??0)+1
    if(!shipped.has(key))missing.push(name)
  }
  assert.deepEqual(missing,[],platform+' missing or changed media '+missing.slice(0,6).join(', '))
  return {bundle:basename(entry.bundle.replaceAll('\\','/')),bundleBytes:bundle.length,
    bundleSHA256:digest(bundle),mediaBytes:bytes,sourceFiles:files.size,byType,
    shippedFiles:seen.size,additionalContent:[...shipped.keys()].filter(k=>!expected.has(k)).length}
}

export function verifyMobileExports(root,directory){
  const dir=realpathSync(directory),read=name=>bounded(dir,name)
  const metadata=JSON.parse(read('metadata.json').toString('utf8'))
  return Object.fromEntries(platforms.map(p=>[p,inspectMobile(p,metadata,declaredMedia(root,p),read)]))
}
