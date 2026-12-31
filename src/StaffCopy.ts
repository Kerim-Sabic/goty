import type {Locale} from '../packages/game-core/common'
import {amountText,display} from '../packages/game-core/scaleTrial'

const labels={
 title:['Metre challenge','Metarski izazov','Metarski izazov','Метарски изазов'],
 mode:['Solo practice','Samostalni trening','Samostalni trening','Самостални тренинг'],
 height:['Height','Visina','Visina','Висина'],
 length:['Length','Dužina','Duljina','Дужина'],
 diameter:['Diameter','Prečnik','Promjer','Пречник'],
 estimate:['Your estimate','Tvoja procjena','Tvoja procjena','Твоја процена'],
 actual:['Actual','Stvarno','Stvarno','Стварно'],
 ruler:['Reference','Mjerilo','Mjerilo','Мерило'],
 bigger:['Increase','Povećaj','Povećaj','Повећај'],
 smaller:['Decrease','Smanji','Smanji','Смањи'],
 drag:['Drag to resize','Povuci za veličinu','Povuci za veličinu','Повуци за величину'],
 fine:['Fine tune','Precizno','Precizno','Прецизно'],
 reset:['Reset','Početna','Početna','Почетна'],
 submit:['Lock estimate','Potvrdi procjenu','Potvrdi procjenu','Потврди процену'],
 finish:['Lock & reveal','Potvrdi i otkrij','Potvrdi i otkrij','Потврди и откриј'],
 retry:['Try again','Pokušaj ponovo','Pokušaj ponovno','Покушај поново'],
 failed:['Image unavailable','Slika nije dostupna','Slika nije dostupna','Слика није доступна'],
 wait:['Loading…','Učitavanje…','Učitavanje…','Учитавање…'],
 after:['Answers after all five','Rješenja nakon svih pet','Rješenja nakon svih pet','Решења после свих пет'],
 median:['Median','Medijan','Medijan','Медијана'],
 how:['Sort the five scores. The middle one counts.','Poredaj pet rezultata. Računa se srednji.','Poredaj pet rezultata. Računa se srednji.','Поређај пет резултата. Рачуна се средњи.'],
 points:['Points','Bodovi','Bodovi','Бодови'],
 again:['New five','Novih pet','Novih pet','Нових пет'],
 help:['Use the 1 m rod. Drag right or up to grow. Fine lets you step through every size.','Uporedi sa štapom od 1 m. Povuci udesno ili gore za veću mjeru. Precizno bira svaki korak.','Usporedi sa štapom od 1 m. Povuci udesno ili gore za veću mjeru. Precizno bira svaki korak.','Упореди са штапом од 1 m. Повуци удесно или горе за већу меру. Прецизно бира сваки корак.'],
 rule:['A perfect match earns 100. Half or double the size earns 0. Scores round to whole points.','Tačna mjera donosi 100 bodova. Pola ili dvostruko donosi 0. Bodovi se zaokružuju.','Točna mjera donosi 100 bodova. Pola ili dvostruko donosi 0. Bodovi se zaokružuju.','Тачна мера доноси 100 бодова. Пола или двоструко доноси 0. Бодови се заокружују.'],
}
export const staffText=(locale:Locale,key:keyof typeof labels)=>labels[key][{en:0,bs:1,hr:2,sr:3}[locale]]
export const measure=(v:number,locale:Locale)=>amountText(v,locale)+' '+display(v).unit
