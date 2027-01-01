import type {Locale} from '../packages/game-core/common.ts'

const words={
 en:{
   title:'Golden Grove',petals:'Gold petals',show:'View on Petalreach',choose:'Choose a game',
   earned:'All 12 outfits are yours.',
   short:'Earn a petal at 12, 24 and 48 rounds per game.',
   how:'Finish 12, 24 or 48 rounds of a game to turn a petal gold. Every score counts.',
   full:'All five petals shine on your island. Your flower stays in bloom.',
   start:'Play',rounds:'Rounds',next:'Next petal',complete:'In full bloom'
 },
 bs:{
   title:'Zlatni gaj',petals:'Zlatne latice',show:'Pogledaj na otoku',choose:'Odaberi igru',
   earned:'Imaš svih 12 odijela.',
   short:'Osvoji laticu nakon 12, 24 i 48 rundi iste igre.',
   how:'Osvoji zlatnu laticu nakon 12, 24 i 48 odigranih rundi iste igre. Svaki rezultat se računa.',
   full:'Svih pet latica blista na tvom otoku. Tvoj cvijet ostaje u punom cvatu.',
   start:'Igraj',rounds:'Runde',next:'Sljedeća latica',complete:'U punom cvatu'
 },
 hr:{
   title:'Zlatni gaj',petals:'Zlatne latice',show:'Pogledaj na otoku',choose:'Odaberi igru',
   earned:'Imaš svih 12 odora.',
   short:'Osvoji laticu nakon 12, 24 i 48 rundi iste igre.',
   how:'Osvoji zlatnu laticu nakon 12, 24 i 48 odigranih rundi iste igre. Svaki se rezultat računa.',
   full:'Svih pet latica sjaji na tvojem otoku. Tvoj cvijet ostaje u punom cvatu.',
   start:'Igraj',rounds:'Runde',next:'Sljedeća latica',complete:'U punom cvatu'
 },
 sr:{
   title:'Златни гај',petals:'Златне латице',show:'Прикажи на острву',choose:'Изабери игру',
   earned:'Имаш свих 12 одела.',
   short:'Освоји латицу после 12, 24 и 48 рунди исте игре.',
   how:'Освоји златну латицу после 12, 24 и 48 одиграних рунди исте игре. Сваки резултат се рачуна.',
   full:'Свих пет латица сија на твом острву. Твој цвет остаје у пуном цвату.',
   start:'Играј',rounds:'Рунде',next:'Следећа латица',complete:'У пуном цвату'
 }
}
export const groveWords=(locale:Locale)=>words[locale]
