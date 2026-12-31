import { requireOptionalNativeModule } from 'expo'
import { Asset } from 'expo-asset'
import { art } from './art'
import { capabilities, encodeMoment, isMomentFile, type ClipBridge } from './nativeMoment'
import type { ClipAsset, ExportOptions, MomentInput, ShareOutcome } from './clip.ts'

// Explicit extension targets the portable helpers even with platform resolution enabled.
export * from './clip.ts'
const bridge = requireOptionalNativeModule<ClipBridge>('WitlandsClip')

async function localAsset(key: string) {
  if (!art[key]) throw new Error('Missing Moment art')
  const asset = await Asset.fromModule(art[key]).downloadAsync()
  if (!asset.localUri) throw new Error('Missing local asset')
  return asset.localUri
}

export const getClipCapabilities = () => capabilities(bridge)
export const exportClip = (input: MomentInput, options?: ExportOptions) =>
  encodeMoment(bridge, localAsset, input, options)

// The shell owns link sharing, including the fallback when the file has expired.
export async function shareMomentWeb(_input: MomentInput, asset?: ClipAsset): Promise<ShareOutcome> {
  if (!bridge || !asset || !isMomentFile(asset.url)) return { status: 'unavailable' }
  try {
    return { status: await bridge.share(asset.url) }
  } catch {
    return { status: 'unavailable' }
  }
}

export function downloadClipAsset(asset: ClipAsset): boolean {
  if (!bridge || !asset?.url || !isMomentFile(asset.url)) return false
  void bridge.share(asset.url).catch(() => {})
  return true
}

// The module keeps temporary files readable for receiving apps. It ages them out
// at startup and before rendering. Native file URLs have no browser object to revoke.
export function revokeClipAsset(_asset: ClipAsset | null | undefined): void {}
