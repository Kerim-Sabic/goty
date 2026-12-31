// Capture exactly the JSON sent to the native bridge. This runs on the same
// machine as the Android renderer so the local art URIs refer to real assets.
import assert from 'node:assert/strict'
import {mkdirSync, statSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
// Some distributions build Node without its optional type stripper.
if (!process.features.typescript) {
  const {registerHooks} = await import('node:module')
  const {readFileSync} = await import('node:fs')
  const {default:ts} = await import('typescript')
  registerHooks({
    load(url, context, next) {
      if (!url.startsWith('file:') || !url.endsWith('.ts')) return next(url, context)
      const source = readFileSync(new URL(url), 'utf8')
      const compilerOptions = {target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.ESNext}
      return {format:'module', source:ts.transpileModule(source, {compilerOptions}).outputText, shortCircuit:true}
    },
  })
}
const {collections} = await import('../../packages/game-core/realmWardrobe.ts')
const {GAME_ORDER, resolveHeroSprite} = await import('../../src/clip.ts')
const {encodeMoment} = await import('../../src/nativeMoment.ts')

const out = process.argv[2]
assert.ok(out, 'Pass a fresh output directory')
mkdirSync(out, {recursive:true})
const url = async key => {
  const path = resolve('assets', key + '.webp')
  assert.ok(statSync(path).size > 0)
  return pathToFileURL(path).href
}
async function capture(input) {
  let serialized
  const result = await encodeMoment({
    cancel() { assert.fail('unexpected abort') },
    addListener() { return {remove() {}} },
    async render(_id, json) {
      serialized = json
      return {url:'file:///cache/witlands-clips/00000000-0000-4000-a000-000000000000.png', bytes:1, frames:1}
    },
  }, url, input)
  assert.ok(result.ok)
  assert.ok(!serialized.includes('PRIVATE'))
  return JSON.parse(serialized)
}

let count = 0
const worlds = collections.map(({looks}) => looks.slice(0,4).map(look => look.art))
// Also sample the four older formats, including the 4 x 4 animation atlas.
worlds.push(['wardrobe/knight-0', 'divine/rogue', 'monthly/10', 'first-flight/mage'])
for (const [family, heroes] of worlds.entries()) for (const [slot, hero] of heroes.entries()) {
  const game = GAME_ORDER[(count + 5) % GAME_ORDER.length]
  const input = {hero, game, world:family % 6, score:[0,100,37,82][slot],
    locale:['en','bs','hr','sr'][(family + slot + 1) % 4], mode:slot % 2 ? 'endless' : 'daily',
    day:slot % 2 ? undefined : '2026-12-31', title:'PRIVATE', href:'witlands://play?game=' + game + '&key=PRIVATE'}
  const movie = await capture(input)
  const still = await capture({...input, reduced:true})
  const sprite = resolveHeroSprite(hero)
  assert.equal(movie.card.key, hero)
  assert.equal(movie.card.uri, await url(hero))
  assert.ok(movie.files[sprite.animKey])
  assert.ok(!movie.files[hero])
  assert.equal(still.card, undefined)
  assert.equal(still.files[hero], movie.card.uri)
  assert.deepEqual(movie.card.layers, still.frames[0])
  assert.equal(movie.frames.length, 150)
  for (const [type, value] of [['motion',movie],['still',still]]) {
    writeFileSync(join(out, count + '-' + type + '.json'), JSON.stringify(value), {flag:'wx'})
  }
  count++
}
assert.equal(count,28)
console.log(count, 'pairs of real native bridge plans')
