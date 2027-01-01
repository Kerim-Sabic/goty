import type {Locale} from './common.ts'

export type Resource='banner'|'scout'|'gold'

// Rules in world.ts: banners are per player, BANNERS each UTC day, one per attack attempt.
// Scouts are per player, one per verified finished round, spent to reveal a hex.
// Gold belongs to the crew: hourly from held land, relics and ruins, spent on buildings.
export const resourceGuide:Record<Locale,Record<Resource,{name:string,description:string}>>={
 en:{
  banner:{name:'Banners',description:'Spend one to attack a hex, win or lose. You get a fresh set of five each day (UTC).'},
  scout:{name:'Scouts',description:'Finish any round, even a loss, to earn one. Spend it to reveal a hidden hex.'},
  gold:{name:'Gold',description:'Your crew shares it. Held land pays every hour, and relics and ruins add more. Spend it on buildings.'},
 },
 bs:{
  banner:{name:'Zastave',description:'Jedna zastava ide na svaki napad na polje, bilo da pobijediš ili izgubiš. Svaki dan (UTC) ponovo imaš pet.'},
  scout:{name:'Izviđači',description:'Dobiješ jednog za svaku završenu rundu, i kad izgubiš. Pošalji ga da otkrije skriveno polje.'},
  gold:{name:'Zlato',description:'Zlato je zajedničko cijeloj ekipi. Zauzeta zemlja donosi ga svaki sat, a relikvije i ruševine dodaju još. Troši se na građevine.'},
 },
 hr:{
  banner:{name:'Zastave',description:'Jedna zastava ide na svaki napad na polje, bilo da pobijediš ili izgubiš. Svaki dan (UTC) ponovno imaš pet.'},
  scout:{name:'Izviđači',description:'Dobiješ jednog za svaku završenu rundu, i kad izgubiš. Pošalji ga da otkrije skriveno polje.'},
  gold:{name:'Zlato',description:'Zlato je zajedničko cijeloj ekipi. Osvojena zemlja donosi ga svaki sat, a relikvije i ruševine dodaju još. Troši se na građevine.'},
 },
 sr:{
  banner:{name:'Заставе',description:'Једна застава иде на сваки напад на поље, било да победиш или изгубиш. Сваког дана (UTC) поново имаш пет.'},
  scout:{name:'Извиђачи',description:'Добијеш једног за сваку завршену рунду, и кад изгубиш. Пошаљи га да открије скривено поље.'},
  gold:{name:'Злато',description:'Злато је заједничко целој екипи. Заузета земља доноси га сваког сата, а реликвије и рушевине додају још. Троши се на грађевине.'},
 },
}
