import type {Locale} from '../packages/game-core/common'
import type {Product} from '../packages/game-core/catalog'
import {translate} from './words'

// Shop copy is local. Store-supplied prices and product identifiers never go
// through translation or currency formatting.
const lines={
 forYou:['For you','Za tebe','Za tebe','За тебе'],
 featured:['Featured','Izdvojeno','Izdvojeno','Издвојено'],
 heroes:['Heroes','Junaci','Junaci','Јунаци'],
 kingdom:['Kingdom','Kraljevstvo','Kraljevstvo','Краљевство'],
 season:['Season','Sezona','Sezona','Сезона'],
 crew:['Crew','Ekipa','Ekipa','Екипа'],
 saved:['Saved','Sačuvano','Spremljeno','Сачувано'],
 save:['Save','Sačuvaj','Spremi','Сачувај'],
 wish:['Save for later','Sačuvaj za kasnije','Spremi za poslije','Сачувај за касније'],
 unstar:['Remove from saved','Ukloni iz sačuvanih','Ukloni iz spremljenih','Уклони из сачуваних'],
 empty:['Save a look with the star to find it here.','Označi izgled zvjezdicom da ga ovdje sačuvaš.','Označi izgled zvjezdicom da ga ovdje spremiš.','Означи изглед звездицом да га овде сачуваш.'],
 back:['Back to shop','Nazad u prodavnicu','Natrag u trgovinu','Назад у продавницу'],
 compare:['Compare','Uporedi','Usporedi','Упореди'],
 close:['Done','Gotovo','Gotovo','Готово'],
 current:['Wearing','Na junaku','Na junaku','На јунаку'],
 try:['Try on island','Isprobaj na ostrvu','Isprobaj na otoku','Испробај на острву'],
 tailored:['For your hero','Za tvog junaka','Za tvog junaka','За твог јунака'],
 weekly:['Week of','Sedmica od','Tjedan od','Недеља од'],
 starter:['First Flight','Prvi let','Prvi let','Први лет'],
 starterItems:['Four outfits, a flag, a capture effect, a profile frame and a victory pose.','Četiri odjeće, zastava, efekt osvajanja, okvir profila i pobjednička poza.','Četiri odijela, zastava, efekt osvajanja, okvir profila i pobjednička poza.','Четири одела, застава, ефекат освајања, оквир профила и победничка поза.'],
 all:['All four heroes','Sva četiri junaka','Sva četiri junaka','Сва четири јунака'],
 once:['Once per account','Jednom po računu','Jednom po računu','Једном по налогу'],
 permanent:['Permanent','Trajno','Trajno','Трајно'],
 wings:['Celestial outfit with animated wings, a weapon and a halo.','Nebeska odjeća s pokretnim krilima, oružjem i aureolom.','Nebesko odijelo s pokretnim krilima, oružjem i aureolom.','Небеско одело с покретним крилима, оружјем и ореолом.'],
 capital:['Animated capital','Animirana prijestolnica','Animirana prijestolnica','Анимирана престоница'],
 map:['Your map','Tvoja mapa','Tvoja karta','Твоја мапа'],
 land:['Decorate your capital. Your territory and defence stay the same.','Ukrasi prijestolnicu. Teritorij i odbrana ostaju isti.','Ukrasi prijestolnicu. Teritorij i obrana ostaju isti.','Украси престоницу. Територија и одбрана остају исте.'],
 onMap:['On your map','Na tvojoj mapi','Na tvojoj karti','На твојој мапи'],
 remove:['Remove style','Ukloni izgled','Ukloni izgled','Уклони изглед'],
 seasonItems:['10 free pins and 30 more with the pass. Earn them with season XP.','10 besplatnih znački i još 30 uz propusnicu. Osvoji ih uz sezonski XP.','10 besplatnih znački i još 30 uz propusnicu. Osvoji ih uz sezonski XP.','10 бесплатних значки и још 30 уз пропусницу. Освој их уз сезонски XP.'],
 freePins:['10 pins','10 znački','10 znački','10 значки'],
 morePins:['30 more pins','Još 30 znački','Još 30 znački','Још 30 значки'],
 end:['Pass ends','Vrijedi do','Vrijedi do','Важи до'],
 plus:['Monthly outfit, Daily archive, recent stats, custom emblem and rooms for 20.','Mjesečna odjeća, dnevna arhiva, novija statistika, vlastiti grb i sobe za 20 igrača.','Mjesečno odijelo, dnevna arhiva, novija statistika, vlastiti grb i sobe za 20 igrača.','Месечно одело, дневна архива, новија статистика, сопствени грб и собе за 20 играча.'],
 plusTerms:['Both plans include the same benefits.','Obje pretplate nude iste pogodnosti.','Obje pretplate nude iste pogodnosti.','Обе претплате нуде исте погодности.'],
 claim:['Claim each outfit during its month with Plus. It stays in your wardrobe when membership ends.','Preuzmi odjeću tog mjeseca uz Plus. Ostaje u garderobi i nakon isteka pretplate.','Preuzmi odijelo tog mjeseca uz Plus. Ostaje u ormaru i nakon isteka pretplate.','Преузми одело тог месеца уз Plus. Остаје у орману и по истеку претплате.'],
 review:['Review','Pregledaj','Pregledaj','Прегледај'],
 cancel:['Cancel','Odustani','Odustani','Одустани'],
 crewVisit:['Visit your crew','Posjeti ekipu','Posjeti ekipu','Посети екипу'],
 rooms:['Rooms seat 5 for free or 20 with Plus. Guests play free.','Soba ima 5 mjesta besplatno ili 20 uz Plus. Gosti igraju besplatno.','Soba ima 5 mjesta besplatno ili 20 uz Plus. Gosti igraju besplatno.','Соба има 5 места бесплатно или 20 уз Plus. Гости играју бесплатно.'],
 fair:['Free play is unlimited. Cosmetics never affect your score.','Igraj besplatno bez ograničenja. Izgled ne utiče na rezultat.','Igraj besplatno bez ograničenja. Izgled ne utječe na rezultat.','Играј бесплатно без ограничења. Изглед не утиче на резултат.'],
 connect:['Sign in to see prices','Prijavi se za cijene','Prijavi se za cijene','Пријави се за цене'],
 cancelled:['Purchase cancelled','Kupovina otkazana','Kupnja otkazana','Куповина отказана'],
 retry:['Refresh prices','Osvježi cijene','Osvježi cijene','Освежи цене'],
 check:['Check purchase','Provjeri kupovinu','Provjeri kupnju','Провери куповину'],
 loading:['Checking prices…','Provjera cijena…','Provjera cijena…','Провера цена…'],
 only:['Preview only','Samo pregled','Samo pregled','Само преглед'],
 currentMonth:['This month','Ovaj mjesec','Ovaj mjesec','Овог месеца'],
} as const
const column={en:0,bs:1,hr:2,sr:3}
export function words(locale:Locale){
 const say=(key:keyof typeof lines)=>lines[key][column[locale]]
 const tr=(label:string)=>translate(locale,label)
 const title=(p:Product)=>p.id==='starter'?say('starter'):tr(p.title)
 const term=(p:Product)=>tr(p.id==='plus-month'?'Monthly plan':'Annual plan')
 const name=(p:Product)=>p.id.startsWith('plus-')?term(p):title(p)
 const renews=(p:Product)=>tr(p.id==='plus-month'?'Optional. Renews monthly until you cancel in the store.':'Optional. Renews yearly until you cancel in the store.')
 const date=(ms:number)=>{
  const day=new Date(ms)
  return locale==='en'?day.toISOString().slice(0,10):day.getUTCDate()+'.'+(day.getUTCMonth()+1)+'.'+day.getUTCFullYear()+'.'
 }
 return {say,tr,title,term,name,renews,date}
}
