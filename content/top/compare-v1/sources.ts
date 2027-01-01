// Numeric evidence index. Original prompts and translations live next to the
// observations. A row's source key and English label (or symbol) identify it.
export const checked = '2027-01-01'
export const sources = {
  cinema: {
    publisher: 'Library of Congress',
    url: 'https://www.loc.gov/programs/national-film-preservation-board/film-registry/complete-national-film-registry-listing',
    field: 'National Film Registry, year released for the named film, never year inducted',
  },
  game: {
    publisher: 'Computer History Museum',
    url: 'https://www.computerhistory.org/timeline/graphics-games/',
    field: 'Graphics & Games, first commercial release of the named version',
  },
  device: {
    publisher: 'Computer History Museum',
    url: 'https://www.computerhistory.org/timeline/computers/',
    field: 'Computers, introduction of the original model',
  },
  app: {
    publisher: 'Computer History Museum',
    url: 'https://www.computerhistory.org/timeline/software-languages/',
    field: 'Software & Languages, public debut of the named release',
  },
  games: {
    publisher: 'Olympedia',
    url: 'https://www.olympedia.org/editions/results',
    field: 'First modern Olympic Games as host city, Summer or Winter, excluding youth and cancelled editions',
  },
  un: {
    publisher: 'United Nations',
    url: 'https://www.un.org/en/about-us/growth-in-un-membership',
    field: 'Original members (1945) or year added, omitting cases of disputed continuity',
  },
  census: {
    publisher: 'U.S. Census Bureau',
    url: 'https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/apportionment-2020-table02.pdf',
    field: '2020 Census table 2, resident population on April 1, by state',
    asOf: '2020-04-01',
    reviewBy: '2031-01-01',
  },
  elements: {
    publisher: 'CIAAW',
    url: 'https://www.ciaaw.org/atomic-weights.htm',
    field: 'Atomic number Z by element symbol, the number of protons in the nucleus',
  },
  planet: {
    publisher: 'NASA / JPL',
    url: 'https://ssd.jpl.nasa.gov/planets/phys_par.html',
    field: 'Planet or dwarf planet, mean (volume-equivalent) radius in km, nearest integer',
    asOf: checked, reviewBy: '2028-01-01',
  },
  moon: {
    publisher: 'NASA / JPL',
    url: 'https://ssd.jpl.nasa.gov/sats/phys_par/sep.html',
    field: 'Planetary satellite, mean radius in km, nearest integer',
    asOf: checked, reviewBy: '2028-01-01',
  },
  tower: {
    publisher: 'The Skyscraper Center',
    url: 'https://www.skyscrapercenter.com/buildings',
    field: 'Completed buildings, height to architectural top in metres, including spires but excluding antennas',
    asOf: checked, reviewBy: '2027-07-01',
  },
  food: {
    publisher: 'FAO',
    url: 'https://www.fao.org/4/w0078e/w0078e11.htm',
    field: 'Agriculture, food and nutrition for Africa, annex 4, moisture (g) and energy (kcal) per 100 g edible portion',
  },
  animal: {
    publisher: 'An-Najah National University',
    url: 'https://agri.najah.edu/sites/default/files/Physiology%20of%20Reproduction%20%20and%20%20Artificial%20Insemination.pdf#page=46',
    field: 'Gestation periods for different animals, days, nearest integer midpoint for ranges',
  },
  cities: {
    publisher: 'Wikidata / NASA JPL',
    url: 'https://www.wikidata.org/wiki/Property:P625',
    field: 'P625 statement IDs and labels in content/touchdown/places.json, great-circle km on a sphere of radius 6371 km (JPL Earth rounded)',
    asOf: '2026-12-31', reviewBy: '2028-01-01',
  },
} as const
export type Source = keyof typeof sources

// Editorial check only. A lapsed review blocks reuse in a fresh edition until
// rechecked. No mutable clock, refresh or expiry in dealing or historical replay.
export function reviewsDue(utcDay:string):Source[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(utcDay) || !Number.isFinite(Date.parse(utcDay)) ||
      new Date(utcDay).toISOString().slice(0,10)!==utcDay) throw new RangeError('UTC day')
  return (Object.keys(sources) as Source[]).filter(id=>{
    const source=sources[id]
    return 'reviewBy' in source && utcDay>=source.reviewBy
  })
}
