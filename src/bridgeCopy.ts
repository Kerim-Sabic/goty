import type {Locale} from '../packages/game-core/common'
const labels = {
 title:['The Broken Bridge','Slomljeni most','Slomljeni most','Сломљени мост'],
 first:['How tall is Pip?','Koliko je Pip visok?','Koliko je Pip visok?','Колико је Пип висок?'],
 football:['Use the football as your ruler.','Uporedi ga s loptom.','Usporedi ga s loptom.','Упореди га с лоптом.'],
 flag:['Grove captured','Lug je tvoj','Lug je tvoj','Гај је твој'],
 next:['Size the TV','Izmjeri TV','Izmjeri TV','Измери ТВ'],
 last:['Size the fridge','Izmjeri frižider','Izmjeri hladnjak','Измери фрижидер'],
 start:['Size up Pip','Izmjeri Pipa','Izmjeri Pipa','Измери Пипа'],
 bridge:['Bridge','Most','Most','Мост'],
 complete:['Bridge open','Most je otvoren','Most je otvoren','Мост је отворен'],
 continue:['Continue','Nastavi','Nastavi','Настави'],
 map:['Explore map','Istraži mapu','Istraži kartu','Истражи мапу'],
 scores:['Scores','Bodovi','Bodovi','Бодови'],
 resources:['Supplies','Zalihe','Zalihe','Залихе'],
 measure:['Measure the gap','Izmjeri razmak','Izmjeri razmak','Измери размак'],
 question:['How wide is the canal?','Koliko je širok kanal?','Koliko je širok kanal?','Колико је широк канал?'],
 rail:['Brass rail','Mesingana šipka','Mjedena šipka','Месингана шипка'],
 hint:['Estimate the gap between the brass posts.','Procijeni razmak između dva stuba.','Procijeni razmak između dva stupa.','Процени размак између два стуба.'],
 estimate:['Your estimate','Tvoja procjena','Tvoja procjena','Твоја процена'],
 reset:['Reset','Vrati','Vrati','Врати'],
 skip:['Skip','Preskoči','Preskoči','Прескочи'],
 done:['Done','Gotovo','Gotovo','Готово'],
 retry:['Try again','Pokušaj opet','Pokušaj opet','Покушај опет'],
 lock:['Lock estimate','Potvrdi procjenu','Potvrdi procjenu','Потврди процену'],
 precise:['Exact','Tačno','Točno','Тачно'],
 under:['too short','prekratko','prekratko','прекратко'],
 over:['too long','predugo','predugo','предуго'],
 small:['too small','premalo','premalo','премало'],
 big:['too big','preveliko','preveliko','превелико'],
 actual:['Actual','Stvarno','Stvarno','Стварно'],
 you:['You','Ti','Ti','Ти'],
 friend:['Friend','Prijatelj','Prijatelj','Пријатељ'],
 best:['Best','Najbolje','Najbolje','Најбоље'],
 again:['New crossing','Novi prijelaz','Novi prijelaz','Нови прелаз'],
 rails:['× rail','× šipka','× šipka','× шипка'],
 invite:['Invite a friend','Pozovi prijatelja','Pozovi prijatelja','Позови пријатеља'],
 finishes:['Bridge finish','Izgled mosta','Izgled mosta','Изглед моста'],
 cedar:['Cedar','Cedar','Cedar','Кедар'],
 jade:['Jade','Žad','Žad','Жад'],
 lantern:['Lanterns','Fenjeri','Lampioni','Фењери'],
 wardrobe:['Canal Keepers','Čuvari kanala','Čuvari kanala','Чувари канала'],
 trial:['Private preview','Privatni pregled','Privatni pregled','Лични преглед'],
 wear:['Use finish','Primijeni','Primijeni','Примени'],
 details:['Details','Detalji','Pojedinosti','Детаљи'],
 compare:['Compare','Uporedi','Usporedi','Упореди'],
 garden:['Water the garden','Zalij vrt','Zalij vrt','Залиј башту'],
 festival:['Open the market','Otvori pijacu','Otvori tržnicu','Отвори пијацу'],
 practice:['Unranked','Bez rangiranja','Bez rangiranja','Без рангирања'],
 free:['Free','Besplatno','Besplatno','Бесплатно'],
 chosen:['Equipped','Odabrano','Odabrano','Изабрано'],
 pic:['Place a flower','Postavi cvijet','Postavi cvijet','Постави цвет'],
} as const
export function wordsFor(locale:Locale){
 const index={en:0,bs:1,hr:2,sr:3}[locale]
 return (key:keyof typeof labels)=>labels[key][index]
}
export const decimal=(v:number,locale:Locale,places?:number)=>{
 const n=places===undefined?String(Math.round(v*100)/100):v.toFixed(places)
 return locale==='en'?n:n.replace('.',',')
}
export const difference=(guess:number,truth:number,unit:string,locale:Locale,gap=false)=>{
 const t=wordsFor(locale),d=Math.round((guess-truth)*100)
 if(!d)return t('precise')
 return decimal(Math.abs(d)/100,locale)+' '+unit+' '+t(d<0?(gap?'under':'small'):(gap?'over':'big'))
}
