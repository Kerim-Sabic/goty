import {useEffect, useState} from 'react'
import {Asset} from 'expo-asset'
import {Image, Platform} from 'react-native'
import {Skia, type SkImage} from '@shopify/react-native-skia'

// Both atlases have the same geographic projection. Either can stand alone.
const sources = {
  overview: require('../assets/touchdown/overview.webp'),
  relief: require('../assets/touchdown/earth.webp'),
}
type Layer = keyof typeof sources
type Entry = {
  refs: number
  image?: SkImage
  flight: Promise<SkImage>
  stop: () => void
  expiry?: ReturnType<typeof setTimeout>
}
const layers = new Map<Layer,Entry>()
const web = Platform.OS === 'web'

async function read(layer:Layer, signal?:AbortSignal) {
  const source = sources[layer]
  const uri = web ? Asset.fromModule(source).uri : Image.resolveAssetSource(source)?.uri
  if (!uri) throw Error('Missing atlas')
  async function download() {
    const response = await fetch(uri!,{signal})
    if (!response.ok) throw Error('Atlas unavailable')
    return Skia.Data.fromBytes(new Uint8Array(await response.arrayBuffer()))
  }
  const data = web ? await download() : await Skia.Data.fromURI(uri)
  try {
    const image = Skia.Image.MakeImageFromEncoded(data)
    if (!image) throw Error('Invalid globe texture')
    const width=layer==='overview' ? 1024 : 4096
    if (image.width()!==width || image.height()!==width/2) {
      image.dispose()
      throw Error('Wrong globe projection')
    }
    return image
  } finally {
    data.dispose()
  }
}

function acquire(layer:Layer) {
  const cached = layers.get(layer)
  if (cached) {
    cached.refs++
    clearTimeout(cached.expiry)
    return cached
  }
  const controller = web ? new AbortController() : undefined
  const stop = ()=>controller?.abort()
  const timer = web ? setTimeout(stop,10000) : undefined
  const entry:Entry = {refs:1, stop, flight:read(layer,controller?.signal).then(image=>{
    if (layers.get(layer)!==entry) {
      image.dispose()
      throw Error('Atlas no longer needed')
    }
    entry.image=image
    return image
  }).catch(error=>{
    if (layers.get(layer)===entry) layers.delete(layer)
    throw error
  }).finally(()=>clearTimeout(timer))}
  layers.set(layer,entry)
  return entry
}

function release(layer:Layer,entry:Entry) {
  if (--entry.refs || layers.get(layer)!==entry) return
  if (!entry.image) {
    layers.delete(layer)
    entry.stop()
    return
  }
  // Let a rematch reuse decoded art. Never dispose a mounted picture.
  entry.expiry = setTimeout(()=>{
    if (entry.refs || layers.get(layer)!==entry) return
    layers.delete(layer)
    entry.image?.dispose()
  },12000)
}

type Images = Partial<Record<Layer,SkImage|null>>

export function useGlobeImages() {
  const [images,setImages] = useState<Images>({})
  const [attempt,setAttempt] = useState(0)
  const failed = images.overview===null && images.relief===null
  function retry() {
    if (!failed) return
    setImages({})
    setAttempt(n=>n+1)
  }
  useEffect(()=>{
    let active=true
    const releases = (['overview','relief'] as const).map(layer=>{
      const entry=acquire(layer)
      const deliver=(image:SkImage|null)=>{
        if(active)setImages(previous=>({...previous,[layer]:image}))
      }
      if (entry.image) deliver(entry.image)
      else void entry.flight.then(deliver,()=>deliver(null))
      return ()=>release(layer,entry)
    })
    return ()=>{
      active=false
      for(const drop of releases)drop()
    }
  },[attempt])
  useEffect(()=>{
    if(!web||!failed)return
    window.addEventListener('online',retry)
    return ()=>window.removeEventListener('online',retry)
  },[failed])
  return {map:images.relief||images.overview, overview:images.overview||images.relief, failed, retry}
}
