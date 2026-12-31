import type {Locale} from '../packages/game-core/common'

const lines = {
  title: ['Precision practice','Vježba preciznosti','Vježba preciznosti','Вежба прецизности'],
  badge: ['Practice','Vježba','Vježba','Вежба'],
  trace: ['Trace the ring','Prati krug','Prati krug','Прати круг'],
  ring: ['Follow the dotted line in one stroke','Prati isprekidanu liniju jednim potezom','Prati isprekidanu crtu jednim potezom','Прати испрекидану линију једним потезом'],
  traced: ['Right on the ring','Tačno po krugu','Točno po krugu','Тачно по кругу'],
  missed: ['Centre your loop on the dotted ring','Poravnaj krug s isprekidanom linijom','Poravnaj krug s isprekidanom crtom','Поравнај круг с испрекиданом линијом'],
  weight: ['Lowest mark ×2','Najniža ocjena ×2','Najniža ocjena ×2','Најнижа оцена ×2'],
  scored: ['The lowest mark counts twice','Najniža ocjena se računa dvaput','Najniža se ocjena računa dvaput','Најнижа оцена се рачуна двапут'],
  noReward: ['Practice only · no XP','Samo vježba · bez XP','Samo vježba · bez XP','Само вежба · без XP'],
  again: ['Three new tasks','Tri nova zadatka','Tri nova zadatka','Три нова задатка'],
  review: ['See my marks','Moje ocjene','Moje ocjene','Моје оцене'],
  twice: ['Counts twice','Računa se dvaput','Računa se dvaput','Рачуна се двапут'],
  fit: ['Fit','Mjera','Mjera','Мера'],
  retry: ['Retry this task','Ponovi zadatak','Ponovi zadatak','Понови задатак'],
  last: ['Latest try','Novi pokušaj','Novi pokušaj','Нови покушај'],
  first: ['First round','Prva runda','Prva runda','Прва рунда'],
  drill: ['Retry','Ponovi','Ponovi','Понови'],
  original: ['Your first score stays','Prvi rezultat ostaje','Prvi rezultat ostaje','Први резултат остаје'],
} as const
const columns = {en:0,bs:1,hr:2,sr:3} as const
export function precisionText(locale: Locale, key: keyof typeof lines) {
  return lines[key][columns[locale]]
}
