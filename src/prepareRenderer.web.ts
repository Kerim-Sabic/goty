import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web'

export function prepareRenderer(ready: () => void) {
  void LoadSkiaWeb({locateFile: () => '/canvaskit.wasm'}).then(ready)
}
