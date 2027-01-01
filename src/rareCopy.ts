import type {Locale} from '../packages/game-core/common'

const copy={
 en:{
  levels:['Familiar','Uncommon','Clever','Rare','Exceptional'],try:'Unlisted. Try again',ambiguous:'Be more specific',
  more:'Other discoveries',idea:'Simulated hands show a point cost. A familiar answer earns at least 30. Fewer hands mean a rarer answer. Your score is 100 minus the hands, averaged over the round.',
  basis:'We estimate familiarity in this category from editorial judgments and language-specific page views where available. A hand is not a real vote. Aliases share a score.',
  weight:'Only first accepted answers per account count. We smooth them against 120 neutral choices and limit the effect of small samples.',
  rules:'You have 20 seconds. Retry any unlisted answer without a time deduction. Confirm a suggested spelling to count it.'
 },
 bs:{
  levels:['Poznato','Neobično','Domišljato','Rijetko','Izuzetno'],try:'Nije na listi. Pokušaj opet',ambiguous:'Preciziraj odgovor',
  more:'Još otkrića',idea:'Podignute ruke su prikaz bodova koji se oduzimaju od 100. Što ih je manje, odgovor je rjeđi. Tačan odgovor vrijedi najmanje 30 bodova. Rezultat je prosjek.',
  basis:'Procjena se zasniva na uredničkoj procjeni teme i dostupnim pregledima stranica na tvom jeziku. Ruke nisu stvarni glasovi. Sinonimi nose iste bodove.',
  weight:'Računamo prvi prihvaćeni odgovor po računu. Dodajemo težinu 120 neutralnih izbora i ograničavamo utjecaj malih uzoraka.',
  rules:'Imaš 20 sekundi. Nema kazne za ponovni pokušaj. Potvrdi ponuđenu ispravku ako ti odgovara.'
 },
 hr:{
  levels:['Poznato','Neobično','Domišljato','Rijetko','Iznimno'],try:'Nije na popisu. Pokušaj opet',ambiguous:'Preciziraj odgovor',
  more:'Druga otkrića',idea:'Podignute ruke prikazuju bodove koje oduzimamo od 100. Što ih je manje, odgovor je rjeđi. Točan odgovor vrijedi najmanje 30 bodova. Rezultat je prosjek.',
  basis:'Procjenjujemo poznatost u kategoriji na temelju uredničke procjene i dostupnih pregleda stranica na tvom jeziku. Ruke nisu stvarni glasovi. Sinonimi nose iste bodove.',
  weight:'Računamo prvi prihvaćeni odgovor po računu. Dodajemo težinu 120 neutralnih izbora i ograničavamo utjecaj malih uzoraka.',
  rules:'Imaš 20 sekundi. Nema kazne za ponovni pokušaj. Potvrdi ponuđeni ispravak ako ti odgovara.'
 },
 sr:{
  levels:['Познато','Необично','Домишљато','Ретко','Изузетно'],try:'Није на списку. Покушај опет',ambiguous:'Прецизирај одговор',
  more:'Још открића',idea:'Подигнуте руке приказују бодове које одузимамо од 100. Што их је мање, одговор је ређи. Тачан одговор вреди најмање 30 бодова. Резултат је просек.',
  basis:'Процена се заснива на уредничкој процени теме и доступним прегледима страница на твом језику. Руке нису стварни гласови. Синоними носе исте бодове.',
  weight:'Рачунамо први прихваћени одговор по налогу. Додајемо тежину 120 неутралних избора и ограничавамо утицај малих узорака.',
  rules:'Имаш 20 секунди. Нема казне за поновни покушај. Потврди понуђену исправку ако ти одговара.'
 }
}
export const rareCopy=(locale:Locale)=>copy[locale]
export const rarity=(locale:Locale,score:number)=>copy[locale].levels[score>=93?4:score>=81?3:score>=70?2:score>=58?1:0]
