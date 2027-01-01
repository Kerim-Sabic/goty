import type {Locale} from './common.ts'

export type ClueCard={
 id:string
 answer:string
 others:readonly [string,string,string]
 lines:Record<Locale,readonly [string,string,string]>
 why:Record<Locale,string>
}

// Private illustrated choices. The clues distinguish these exact pictures.
export const clueCards:readonly ClueCard[]=[
 {
  id:'clue-teapot',answer:'teapot',others:['postbox','piano','duck'],
  lines:{
   en:['I bow to fill your cup.','Hold my hat when I tip.','Tea runs down my long nose.'],
   bs:['Naklonim se i napunim ti šolju.','Pridrži mi šešir dok se naginjem.','Iz dugog nosa mi curi čaj.'],
   hr:['Naklonim se i napunim ti šalicu.','Pridrži mi šešir dok se naginjem.','Iz dugog nosa mi curi čaj.'],
   sr:['Поклоним се и напуним ти шољу.','Придржи ми шешир док се нагињем.','Из дугог носа ми цури чај.']
  },
  why:{
   en:'Handle up, spout down. The lid tries to escape.',
   bs:'Ručka ide gore, grlić dolje, a poklopac bi da pobjegne.',
   hr:'Ručka ide gore, grlić dolje, a poklopac bi rado pobjegao.',
   sr:'Ручка иде горе, грлић доле, а поклопац би да побегне.'
  }
 },
 {
  id:'clue-postbox',answer:'postbox',others:['suitcase','camera','arcade'],
  lines:{
   en:['I gulp down news through a narrow slit.','My mouth has its own little roof.','Slide a letter under the red ledge.'],
   bs:['Gutam vijesti kroz uzak prorez.','Iznad usta imam krović.','Ubaci pismo ispod crvenog krovića.'],
   hr:['Gutam vijesti kroz uzak prorez.','Nad ustima imam krović.','Umetni pismo ispod crvenog krovića.'],
   sr:['Гутам вести кроз узак прорез.','Изнад уста имам мали кров.','Убаци писмо испод црвеног крова.']
  },
  why:{
   en:'The envelope marks the door. The hungry slot is just above it.',
   bs:'Na vratima je koverta. Gladni otvor je odmah iznad nje.',
   hr:'Na vratima je omotnica. Gladni otvor je odmah iznad nje.',
   sr:'На вратима је коверат. Гладни отвор је одмах изнад њега.'
  }
 },
 {
  id:'clue-piano',answer:'piano',others:['chair','scooter','bicycle'],
  lines:{
   en:['I sing when fingers go for a walk.','My smile has black and white teeth.','Play a tune on my keys.'],
   bs:['Pjevam kad prsti krenu u šetnju.','Smiješim se crnim i bijelim zubima.','Odsviraj nešto na mojim tipkama.'],
   hr:['Pjevam kad prsti pođu u šetnju.','Smiješim se crnim i bijelim zubima.','Zasviraj na mojim tipkama.'],
   sr:['Певам кад прсти крену у шетњу.','Смешим се црним и белим зубима.','Засвирај на мојим диркама.']
  },
  why:{
   en:'The black keys sit farther back, leaving a white grin in front.',
   bs:'Crne tipke su malo dalje pa se sprijeda vidi bijeli osmijeh.',
   hr:'Crne su tipke malo dalje pa se sprijeda vidi bijeli osmijeh.',
   sr:'Црне дирке су мало даље па се спреда види бели осмех.'
  }
 },
 {
  id:'clue-camera',answer:'camera',others:['duck','teapot','cactus'],
  lines:{
   en:['In a blink I save your smile.','Look into my round glass eye.','Press the red button for a photo.'],
   bs:['U trenu uhvatim tvoj osmijeh.','Pogledaj u moje okruglo stakleno oko.','Pritisni crveno dugme za sliku.'],
   hr:['U trenu uhvatim tvoj osmijeh.','Pogledaj u moje okruglo stakleno oko.','Pritisni crvenu tipku za sliku.'],
   sr:['За трен ухватим твој осмех.','Погледај у моје округло стаклено око.','Притисни црвено дугме за слику.']
  },
  why:{
   en:'Follow the rings inward. The eye in the middle is the lens.',
   bs:'Prati krugove do sredine. To oko je objektiv.',
   hr:'Prati krugove do sredine. U sredini je oko fotoaparata, objektiv.',
   sr:'Прати кругове до средине. То око је објектив.'
  }
 },
 {
  id:'clue-chair',answer:'chair',others:['cone','postbox','cactus'],
  lines:{
   en:['I stand so you can rest your legs.','My back has gaps for a breeze.','Have a seat on my cushion.'],
   bs:['Stojim da ti odmoriš noge.','Kroz leđa mi puše vjetar.','Sjedi na moj jastuk.'],
   hr:['Stojim da odmoriš noge.','Kroz leđa mi puše vjetar.','Sjedni na moj jastuk.'],
   sr:['Стојим да ти одмориш ноге.','Кроз леђа ми дува ветар.','Седи на мој јастук.']
  },
  why:{
   en:'The slats hold your back up and let the breeze through.',
   bs:'Letvice ti drže leđa, a između njih prolazi povjetarac.',
   hr:'Letvice ti podupiru leđa, a između njih prolazi povjetarac.',
   sr:'Летвице ти држе леђа, а између њих пролази поветарац.'
  }
 },
 {
  id:'clue-bicycle',answer:'bicycle',others:['scooter','suitcase','backpack'],
  lines:{
   en:['Your groceries ride above my front wheel.','Bread up front, a rack behind.','Pedal and my basket comes along.'],
   bs:['Namirnice vozim iznad prednjeg točka.','Hljeb naprijed, nosač nazad.','Okreni pedale i korpa kreće.'],
   hr:['Namirnice vozim iznad prednjeg kotača.','Kruh sprijeda, nosač straga.','Okreni pedale i košara kreće.'],
   sr:['Намирнице возим изнад предњег точка.','Хлеб напред, носач позади.','Окрени педале и корпа креће.']
  },
  why:{
   en:'The basket beats the saddle to the finish. So does your bread.',
   bs:'Korpa stiže na cilj prije sjedišta. A s njom i hljeb.',
   hr:'Košara stiže na cilj prije sjedala. A s njom i kruh.',
   sr:'Корпа стиже на циљ пре седишта. А с њом и хлеб.'
  }
 },
 {
  id:'clue-suitcase',answer:'suitcase',others:['mug','camera','chair'],
  lines:{
   en:['A mountain rests on my ribs.','A name tag dangles from my handle.','Pack your socks. I’ll roll.'],
   bs:['Na rebrima nosim planinu.','S ručke mi visi kartica za ime.','Spakuj čarape. Imam točkiće.'],
   hr:['Na rebrima nosim planinu.','S ručke mi visi kartica za ime.','Spakiraj čarape. Imam kotačiće.'],
   sr:['На ребрима носим планину.','С ручке ми виси картица за име.','Спакуј чарапе. Имам точкиће.']
  },
  why:{
   en:'The sun and peaks are a travel sticker across the ridges.',
   bs:'Sunce i vrhovi su na putnoj naljepnici preko žutih rebara.',
   hr:'Sunce i vrhovi su na putnoj naljepnici preko žutih rebara.',
   sr:'Сунце и врхови су на путној налепници преко жутих ребара.'
  }
 },
 {
  id:'clue-mug',answer:'mug',others:['teapot','suitcase','backpack'],
  lines:{
   en:['I wear snow while I warm your hands.','A golden ring frames my mountain.','Sip cocoa from my dark rim.'],
   bs:['Nosim snijeg, a grijem ti ruke.','Zlatni prsten uokviruje mi planinu.','Srkni kakao preko tamnog ruba.'],
   hr:['Nosim snijeg, a grijem ti ruke.','Zlatni prsten uokviruje mi planinu.','Srkni kakao preko tamnog ruba.'],
   sr:['Носим снег, а грејем ти руке.','Златни прстен уоквирује ми планину.','Сркни какао преко тамне ивице.']
  },
  why:{
   en:'Look for the white cap on the mountain right next to the handle.',
   bs:'Pogledaj planinu pored drške. Na vrhu ima bijelu kapu.',
   hr:'Pogledaj planinu pokraj drške. Na vrhu ima bijelu kapu.',
   sr:'Погледај планину поред дршке. На врху има белу капу.'
  }
 },
 {
  id:'clue-cone',answer:'cone',others:['postbox','mug','teapot'],
  lines:{
   en:['Square at the bottom, nearly a point up top.','My white stripes shrink as they climb.','Cars steer around my orange hat.'],
   bs:['Dno mi je kvadrat, vrh skoro šiljak.','Bijele pruge su uže prema vrhu.','Auta zaobilaze moj narandžasti šešir.'],
   hr:['Dno mi je kvadrat, vrh gotovo šiljak.','Bijele su pruge uže prema vrhu.','Auti obilaze moj narančasti šešir.'],
   sr:['Дно ми је квадрат, врх скоро шиљак.','Беле пруге су уже при врху.','Аута обилазе мој наранџасти шешир.']
  },
  why:{
   en:'Almost a point! There’s a little hole where the tip should be.',
   bs:'Skoro šiljak! Baš tamo gdje očekuješ špic stoji rupica.',
   hr:'Gotovo šiljak! Na samom je vrhu rupica.',
   sr:'Скоро шиљак! Баш тамо где очекујеш шпиц стоји рупица.'
  }
 },
 {
  id:'clue-duck',answer:'duck',others:['mug','scooter','chair'],
  lines:{
   en:['My wings take baths instead of flights.','Even my tail floats in the suds.','Yellow belly, orange bill. Quack!'],
   bs:['Moja krila više vole kadu nego nebo.','I rep mi pluta u pjeni.','Žut trbuh, narandžast kljun. Kva!'],
   hr:['Moja krila više vole kadu nego nebo.','I rep mi pluta u pjeni.','Žut trbuh, narančast kljun. Kva!'],
   sr:['Моја крила више воле каду него небо.','И реп ми плута у пени.','Жут стомак, наранџаст кљун. Ква!']
  },
  why:{
   en:'That little wing is a bump in the rubber. Good luck flapping it!',
   bs:'Krilo je samo izbočina na gumi. Hajde sad zamahni!',
   hr:'Krilo je tek izbočina na gumi. A sad pokušaj zamahnuti!',
   sr:'Крило је само избочина на гуми. Хајде сад замахни!'
  }
 },
 {
  id:'clue-cactus',answer:'cactus',others:['duck','piano','cone'],
  lines:{
   en:['Wave back. A hug might sting.','I raise my green arms to the sky.','A flower grows above my spines.'],
   bs:['Mahni mi. Zagrljaj bi mogao bockati.','Zelene ruke dižem prema nebu.','Iznad bodlji mi raste cvijet.'],
   hr:['Mahni mi. Zagrljaj bi mogao bosti.','Zelene ruke dižem prema nebu.','Iznad bodlji mi raste cvijet.'],
   sr:['Махни ми. Загрљај би могао да боцка.','Зелене руке дижем према небу.','Изнад бодљи ми расте цвет.']
  },
  why:{
   en:'The branches bend like waving arms. Even the elbows have spines.',
   bs:'Grane se savijaju kao ruke koje mašu. Čak i laktovi imaju bodlje.',
   hr:'Grane su kao ruke koje mašu. Čak i na laktovima rastu bodlje.',
   sr:'Гране личе на руке које машу. Чак и лактови имају бодље.'
  }
 },
 {
  id:'clue-backpack',answer:'backpack',others:['bicycle','cone','arcade'],
  lines:{
   en:['My roof unrolls at bedtime.','Straps keep it curled up tight.','I ride on your shoulders on hikes.'],
   bs:['Pred spavanje mi odmotaj krov.','Trake ga drže čvrsto smotanog.','Na izletu me nosiš na leđima.'],
   hr:['Prije spavanja odmotaj mi krov.','Trake ga drže čvrsto smotanog.','Na izletu me nosiš na leđima.'],
   sr:['Пред спавање ми одмотај кров.','Траке га држе чврсто смотаног.','На излету ме носиш на леђима.']
  },
  why:{
   en:'The spiral at the end gives it away. A rolled mat sits above the pockets.',
   bs:'Pogledaj spiralu sa strane. Iznad džepova je smotana podloga.',
   hr:'Pogledaj spiralu sa strane. Iznad džepova je smotana podloga.',
   sr:'Погледај спиралу са стране. Изнад џепова је смотана простирка.'
  }
 },
 {
  id:'clue-scooter',answer:'scooter',others:['bicycle','piano','arcade'],
  lines:{
   en:['My floor races just above the street.','Kick off and let your foot hitch a ride.','Stand on my deck and steer.'],
   bs:['Pod mi juri tik iznad ulice.','Odgurni se. Druga noga se već vozi.','Stani na dasku i uhvati upravljač.'],
   hr:['Pod mi juri tik iznad ulice.','Odgurni se. Druga se noga već vozi.','Stani na dasku i primi upravljač.'],
   sr:['Под ми јури тик изнад улице.','Одгурни се. Друга нога се већ вози.','Стани на даску и ухвати управљач.']
  },
  why:{
   en:'See the long flat step between the wheels? That’s where the lazy foot rides.',
   bs:'Na ravnoj dasci između točkova odmara se lijena noga.',
   hr:'Na ravnoj dasci između kotača odmara se lijena noga.',
   sr:'На равној дасци између точкова одмара се лења нога.'
  }
 },
 {
  id:'clue-arcade',answer:'arcade',others:['camera','cactus','backpack'],
  lines:{
   en:['I send you into orbit from the floor.','Steer with the red ball on a stick.','My screen has a rocket ready to play.'],
   bs:['S poda te šaljem u orbitu.','Upravljaj crvenom kuglom na palici.','Na ekranu te čeka igra s raketom.'],
   hr:['S poda te šaljem u orbitu.','Upravljaj crvenom kuglom na palici.','Na zaslonu te čeka igra s raketom.'],
   sr:['С пода те шаљем у орбиту.','Управљај црвеном куглом на палици.','На екрану те чека игра с ракетом.']
  },
  why:{
   en:'The rocket is on the screen. Your flight controls are just below it.',
   bs:'Raketa je na ekranu, a odmah ispod su komande za let.',
   hr:'Raketa je na zaslonu, a odmah ispod su kontrole leta.',
   sr:'Ракета је на екрану, а одмах испод су команде за лет.'
  }
 }
]
