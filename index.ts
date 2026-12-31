import { registerRootComponent } from 'expo'
import { Platform } from 'react-native'

function boot() { registerRootComponent(require('./App').default) }
if (Platform.OS === 'web') {
  require('@shopify/react-native-skia/lib/module/web').LoadSkiaWeb({
    locateFile: () => '/canvaskit.wasm',
  }).then(boot)
} else boot()
