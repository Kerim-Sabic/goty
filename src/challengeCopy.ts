import type {Locale} from '../packages/game-core/common.ts'

// A score invitation is a personal challenge. Territory capture still needs a strict win.
const words = {
  en: {beat:'Beat', match:'Match 100', browser:'in browser', question:'Can you beat it?', perfect:'Can you match 100?'},
  bs: {beat:'Nadmaši', match:'Osvoji 100', browser:'u pregledniku', question:'Možeš li bolje?', perfect:'Možeš li do 100?'},
  hr: {beat:'Nadmaši', match:'Osvoji 100', browser:'u pregledniku', question:'Možeš li bolje?', perfect:'Možeš li do 100?'},
  sr: {beat:'Надмаши', match:'Освоји 100', browser:'у прегледачу', question:'Можеш ли боље?', perfect:'Можеш ли до 100?'},
}

export function scoreInvitation(locale: Locale, score: number, kind: 'brief' | 'browser' | 'question' = 'brief') {
  const c = words[locale] ?? words.en
  const perfect = score >= 100
  if (kind === 'question') return perfect ? c.perfect : c.question
  const title = perfect ? c.match : c.beat + ' ' + score
  if (kind === 'brief') return title
  return title + ' ' + (perfect && locale === 'en' ? 'in your browser' : c.browser)
}
