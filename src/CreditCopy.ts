import type {Locale} from '../packages/game-core/common'

export const creditText=(k:Locale)=>({
 en:{title:'Credits',entry:'Credits and licenses',type:'Typefaces',art:'Models',sound:'Sound',maps:'Maps and puzzles',
     detail:'License',names:'Libraries',search:'Find a library',empty:'No matching libraries',billing:'Google Play Billing'},
 bs:{title:'Zasluge',entry:'Zasluge i licence',type:'Fontovi',art:'Modeli',sound:'Zvuk',maps:'Mape i zagonetke',
     detail:'Licenca',names:'Biblioteke',search:'Pronađi biblioteku',empty:'Nema takvih biblioteka',billing:'Google Play Billing'},
 hr:{title:'Zasluge',entry:'Zasluge i licence',type:'Fontovi',art:'Modeli',sound:'Zvuk',maps:'Karte i zagonetke',
     detail:'Licenca',names:'Biblioteke',search:'Pronađi biblioteku',empty:'Nema takvih biblioteka',billing:'Google Play Billing'},
 sr:{title:'Заслуге',entry:'Заслуге и лиценце',type:'Фонтови',art:'Модели',sound:'Звук',maps:'Мапе и загонетке',
     detail:'Лиценца',names:'Библиотеке',search:'Пронађи библиотеку',empty:'Нема таквих библиотека',billing:'Google Play Billing'}
})[k]
