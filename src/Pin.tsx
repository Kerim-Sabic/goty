import React from 'react'
import {View} from 'react-native'
import {tiers} from '../packages/game-core/catalog'
import {worn} from '../packages/game-core/achievements'
import type {Save} from '../packages/game-core/progress'
import {Pic} from './ui'

export function pinArt(id:number){
 if(id<0)return 'icons/crown'
 return 'regalia/'+id
}
export function Pin({save,size=62}:{save:Save,size?:number}){
 const pin=worn(save)
 return pin?<View pointerEvents="none" style={{position:'absolute',bottom:1,right:0}}><Pic name={pinArt(pin.id)} size={size}/></View>:null
}
