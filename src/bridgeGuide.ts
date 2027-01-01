import {keepersEarned,stepOf,wornKeeper} from '../packages/game-core/expedition.ts'
import type {Save} from '../packages/game-core/progress.ts'
import {wordsFor} from './bridgeCopy.ts'

type Traveller=Pick<Save,'locale'|'bridge'|'role'|'skin'|'ridgeOutfit'|'stationOutfit'|'realmOutfit'|'stats'|'rounds'|'atlas'>
const short={
  en:{last:'Size fridge',measure:'Measure gap',garden:'Water garden',festival:'Open market',chooseLook:'Pick Keeper'},
  bs:{last:'Frižider',measure:'Izmjeri',festival:'Pijaca',chooseLook:'Čuvari',edit:'Uredi ukras'},
  hr:{last:'Hladnjak',measure:'Izmjeri',festival:'Tržnica',chooseLook:'Čuvari',edit:'Uredi ukras'},
  sr:{last:'Фрижидер',measure:'Измери',festival:'Пијаца',chooseLook:'Чувари',edit:'Уреди украс'},
} as const

/** Name the next activity behind the bridge hub, or the fresh grove's direct survey.
 * A survey opens the bridge even when no scored sections have been played. */
export function bridgeGuide(save:Traveller,entry:'hub'|'survey'='hub'){
  const {bridge:book,locale}=save
  const step=stepOf(book)
  const next=entry==='survey'?'measure':
    !book?.last?(['start','next','last','measure'] as const)[step]:
    !book.water?'garden':
    !book.flower?'festival':
    keepersEarned(book)&&!wornKeeper(save)?'chooseLook':'edit'
  const label=wordsFor(locale)(next)
  const overrides:Partial<Record<typeof next,string>>=short[locale]
  return {next,compact:overrides[next]??label,label}
}
