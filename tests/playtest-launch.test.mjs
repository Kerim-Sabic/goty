import test from 'node:test'
import assert from 'node:assert/strict'
import {previewEnvironment} from '../tools/playtest.mjs'

test('the loopback launch leaves the shell and its hosted configuration alone',()=>{
 const next={Path:'tools',EXPO_NO_DOTENV:'0',EXPO_PUBLIC_URL:'example',expo_public_token:'example',
   PLAY_EDITION_SCHEDULE:'x',DAILY_REV_SCHEDULE:'x',SCALE_REV_SCHEDULE:'x'}
 const env=previewEnvironment(Object.freeze(next))
 assert.deepEqual(env,{Path:'tools',EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',EXPO_NO_TELEMETRY:'1',CI:'1'})
 assert.equal(next.EXPO_PUBLIC_URL,'example')
})
