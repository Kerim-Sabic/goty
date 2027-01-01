// A bank approval can put another activity in front of the game during a
// purchase. Keep the existing task and reuse the launcher when it is on top.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins')

module.exports = function withBillingReturn(config) {
  return withAndroidManifest(config, current => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(current.modResults)
    activity.$['android:launchMode'] = 'singleTop'
    return current
  })
}
