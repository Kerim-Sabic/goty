import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import withBillingReturn from '../tools/withBillingReturn.js'

const game = JSON.parse(readFileSync(new URL('../app.json', import.meta.url))).expo
const apply = async manifest => {
  const config = withBillingReturn({})
  const result = await config.mods.android.manifest({modResults:{manifest}})
  return result.modResults.manifest
}

test('Expo loads the Android return plugin once', () => {
  assert.equal(game.plugins.filter(p=>p === './tools/withBillingReturn.js').length,1)
})

test('only change the launch mode of the game activity and preserve deep links on repeat', async () => {
  const manifest = {application:[{activity:[
    {$:{'android:name':'com.example.Helper','android:launchMode':'standard'}},
    {$:{'android:name':'.MainActivity','android:launchMode':'singleTask','android:exported':'true'},
      'intent-filter':[{action:[{$:{'android:name':'android.intent.action.VIEW'}}],
                        data:[{$:{'android:scheme':game.scheme}}]}]},
  ]}]}
  const expected = structuredClone(manifest)
  expected.application[0].activity[1].$['android:launchMode']='singleTop'
  assert.deepEqual(await apply(manifest),expected)
  assert.deepEqual(await apply(manifest),expected)
})

test('the prebuild must report an unknown launcher instead of rewriting a helper', async () => {
  await assert.rejects(()=>apply({application:[{activity:[{$:{'android:name':'.Other'}}]}]}),/MainActivity|main activity/i)
})
