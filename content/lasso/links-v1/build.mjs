// Lasso links-1 bank. Hand-written for this game: semantic categories across
// everyday culture, the region, the sciences, geography and language, with the
// lures between them declared by hand.
//
//   node content/lasso/links-v1/build.mjs          writes groups.json
//   node content/lasso/links-v1/build.mjs --check  fails if groups.json is stale
//
// Rules the build enforces:
//   1. A word has one home category per language (`words`).
//   2. `also` lists words from OTHER categories that genuinely fit this one too
//      (Mars is a planet and a Roman god, a boxer is a dog and an athlete).
//      These are the lures. The generator may deal them on purpose, and the
//      incidence solver in packages/game-core/linkEdition.ts proves every
//      board still has exactly one way to split into four groups.
//   3. `clash` names categories that blur too much to share a board at all
//      (cheeses and dairy, rooms and parts of a house).
// A category may exist in one language side only (regional sets).
//
// bcs lists are shared by Bosnian, Croatian and Serbian. a|b|c gives the
// Bosnian|Croatian|Serbian form where they differ and - leaves a language out.
// Serbian is written in Latin here and stored in Cyrillic.
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

export const VERSION='2027-01-01.1'
export const MAX_LETTERS=8
export const MIN_WORDS=6
/** The name hangs on the rope as a one-line tag: keep it within what the legacy tag comfortably shows. */
export const MAX_NAME=24
export const LOCALES=['en','bs','hr','sr']
export const DOMAINS=['sky','myth','earth','science','body','food','home','things','wear','play','arts','animals','people','words']

const bank=[
 // ---------------------------------------------------------------- sky
 {id:'solar',domain:'sky',name:'Planets',bcs_name:'Planete',
  en:'mercury venus earth mars jupiter saturn uranus neptune',
  bcs:'merkur venera zemlja mars jupiter saturn uran neptun'},
 {id:'moons',domain:'sky',name:'Moons',bcs_name:'Mjeseci planeta|Mjeseci planeta|Meseci planeta',
  en:'titan europa io phobos deimos triton callisto ganymede',
  bcs:'titan europa io fobos dejmos triton kalisto ganimed',
  also:{bcs:'mjesec|mjesec|mesec'}},
 {id:'zodiac',domain:'sky',name:'Star signs',bcs_name:'Horoskopski znakovi',
  en:'aries taurus gemini cancer leo virgo libra scorpio pisces aquarius',
  bcs:'ovan bik blizanci rak lav djevica|djevica|devica vaga škorpija|škorpion|škorpija jarac vodenjak ribe'},
 {id:'cosmos',domain:'sky',name:'Astronomy words',bcs_name:'Astronomski pojmovi',
  en:'comet meteor nebula galaxy quasar pulsar asteroid eclipse',
  bcs:'kometa meteor maglica kvazar pulsar asteroid orbita meteorit'},

 // ---------------------------------------------------------------- myth
 {id:'olympus',domain:'myth',name:'Greek gods',bcs_name:'Grčki bogovi',
  en:'zeus hera athena ares hermes hades artemis apollo poseidon demeter',
  bcs:'zeus|zeus|zevs hera atena ares hermes had artemida apolon posejdon demetra',
  also:{en:'uranus titan triton phobos deimos atlas hercules',bcs:'uran titan triton fobos dejmos atlas herkul'}},
 {id:'roman',domain:'myth',name:'Roman gods',bcs_name:'Rimski bogovi',
  en:'juno minerva vulcan diana cupid bacchus janus vesta',
  bcs:'junona minerva vulkan dijana kupid bakho janus vesta',
  also:{en:'mars venus jupiter neptune mercury saturn apollo',bcs:'mars venera jupiter neptun merkur saturn apolon'}},
 {id:'beasts',domain:'myth',name:'Creatures of Greek myth',bcs_name:'Bića grčkih mitova',
  en:'centaur cyclops pegasus hydra minotaur harpy siren chimera medusa phoenix',
  bcs:'kentaur kiklop pegaz hidra minotaur harpija sirena himera feniks',
  also:{bcs:'meduza'},clash:['monsters']},
 {id:'monsters',domain:'myth',name:'Creatures of the night',bcs_name:'Noćna čudovišta|Noćna čudovišta|Noćna čudovišta',
  en:'vampire werewolf zombie ghoul mummy ghost goblin troll banshee',
  bcs:'vampir vukodlak zombi mumija duh vještica|vještica|veštica bauk drekavac div'},
 {id:'norse',domain:'myth',name:'Norse gods',bcs_name:'Nordijski bogovi',
  en:'odin thor loki freya frigg tyr baldur heimdall',
  bcs:'odin tor|thor|tor loki freja|freya|freja frig|frigg|frig tir|tyr|tir baldur hajmdal|heimdall|hajmdal'},
 {id:'heroes',domain:'myth',name:'Heroes of Greek myth',bcs_name:'Junaci grčkih mitova',
  en:'achilles hercules odysseus jason perseus theseus ajax hector orpheus',
  bcs:'ahil herkul odisej jazon tezej perzej ajaks hektor orfej',
  also:{en:'paris'}},

 // ---------------------------------------------------------------- earth
 {id:'capitals',domain:'earth',name:'European capitals',bcs_name:'Evropske prijestolnice|Europske prijestolnice|Evropske prestonice',
  en:'paris rome london berlin madrid vienna athens prague lisbon oslo warsaw dublin',
  bcs:'pariz rim london berlin madrid beč atina|-|atina prag lisabon oslo varšava dablin|dublin|dablin',
  also:{bcs:'-|atena|-'},clash:['cities']},
 {id:'rivers',domain:'earth',name:'Great rivers',bcs_name:'Velike rijeke|Velike rijeke|Velike reke',
  en:'danube rhine volga seine thames elbe loire tiber nile',
  bcs:'dunav rajna volga sena temza laba loara tibar nil',
  also:{en:'jordan congo senegal',bcs:'jordan kongo senegal'},clash:['balkan']},
 {id:'balkan',domain:'earth',name:'Rivers of the region',bcs_name:'Rijeke regije|Rijeke regije|Reke regiona',
  bcs:'sava drina neretva una bosna vrbas morava kupa drava sana cetina'},
 {id:'states',domain:'earth',name:'US states',
  en:'texas ohio utah maine iowa nevada alaska oregon montana',
  also:{en:'georgia'}},
 {id:'ranges',domain:'earth',name:'Mountain ranges',bcs_name:'Planinski lanci',
  en:'alps andes atlas urals pyrenees rockies himalaya caucasus',
  bcs:'alpe|alpe|alpi ande atlas ural pirineji himalaja kavkaz karpati dinara'},
 {id:'islands',domain:'earth',name:'Islands',bcs_name:'Otoci|Otoci|Ostrva',
  en:'crete sicily malta cyprus corfu sardinia iceland ireland rhodes capri',
  bcs:'krit sicilija malta kipar krf island irska rodos kapri hvar brač korčula'},
 {id:'nations',domain:'earth',name:'Countries',bcs_name:'Države',
  en:'peru chile china turkey japan kenya egypt cuba nepal georgia jordan congo senegal',
  bcs:'peru čile kina turska japan kenija egipat kuba nepal gruzija jordan kongo senegal',
  also:{en:'malta cyprus iceland ireland',bcs:'malta kipar island irska'}},
 {id:'deserts',domain:'earth',name:'Deserts',bcs_name:'Pustinje',
  en:'sahara gobi kalahari atacama mojave namib thar',
  bcs:'sahara gobi kalahari atakama mohave namib tar'},
 {id:'landforms',domain:'earth',name:'Landforms',bcs_name:'Oblici reljefa',
  en:'fjord canyon valley dune lagoon cape plateau glacier geyser volcano',
  bcs:'fjord kanjon dolina laguna rt gejzir glečer|ledenjak|glečer uvala',
  also:{en:'delta',bcs:'delta vulkan'}},
 {id:'cities',domain:'earth',name:'US cities',bcs_name:'Gradovi regije|Gradovi regije|Gradovi regiona',
  en:'boston denver dallas seattle chicago detroit memphis austin',
  bcs:'sarajevo mostar tuzla zagreb split beograd niš zadar skoplje',
  also:{en:'phoenix'}},
 {id:'seas',domain:'earth',name:'Seas and oceans',bcs_name:'Mora i okeani|Mora i oceani|Mora i okeani',
  en:'baltic aegean adriatic caspian pacific atlantic arctic ionian',
  bcs:'jadran baltik pacifik atlantik arktik egej'},

 // ---------------------------------------------------------------- science
 {id:'nonmetals',domain:'science',name:'Non-metal elements',bcs_name:'Nemetali',
  en:'oxygen helium neon argon carbon iodine radon xenon hydrogen nitrogen',
  bcs:'kisik|kisik|kiseonik vodik|vodik|vodonik helij|helij|helijum neon argon ugljik|ugljik|ugljenik jod radon ksenon dušik|dušik|azot'},
 {id:'elements',domain:'science',name:'Metals',bcs_name:'Metali',
  en:'iron copper zinc nickel cobalt lead tin chrome platinum',
  bcs:'željezo|željezo|gvožđe bakar cink nikal|nikal|nikl kobalt olovo kositar|kositar|kalaj krom|krom|hrom platina',
  also:{en:'mercury'}},
 {id:'units',domain:'science',name:'Units of measurement',bcs_name:'Mjerne jedinice|Mjerne jedinice|Merne jedinice',
  en:'metre gram litre volt watt ohm joule ampere hertz kelvin',
  bcs:'metar gram litar|litra|litar volt vat om džul amper kelvin',
  also:{en:'newton tesla pascal',bcs:'njutn|-|njutn tesla paskal|-|paskal herc'}},
 {id:'circle',domain:'science',name:'Parts of a circle',bcs_name:'Dijelovi kruga|Dijelovi kruga|Delovi kruga',
  en:'radius chord arc diameter tangent sector segment centre',
  bcs:'radijus tetiva luk prečnik|promjer|prečnik tangenta sektor|isječak|sektor odsječak|odsječak|odsečak centar|središte|centar'},
 {id:'solids',domain:'science',name:'Solid shapes',bcs_name:'Geometrijska tijela|Geometrijska tijela|Geometrijska tela',
  en:'cube sphere cone prism pyramid cylinder cuboid torus',
  bcs:'kocka kugla valjak prizma torus kvadar sfera',
  also:{bcs:'kupa cilindar|-|cilindar'}},
 {id:'computer',domain:'science',name:'Computer words',bcs_name:'Računarski pojmovi|Računalni pojmovi|Računarski pojmovi',
  en:'pixel byte server cursor browser modem router laptop virus',
  bcs:'piksel bajt server kursor modem ruter laptop štampač|pisač|štampač virus',
  also:{en:'mouse tablet window folder pascal',bcs:'miš prozor'}},
 {id:'rocks',domain:'science',name:'Rocks and minerals',bcs_name:'Stijene i minerali|Stijene i minerali|Stene i minerali',
  en:'granite marble basalt slate chalk flint pumice quartz obsidian',
  bcs:'granit mramor bazalt škriljac kreda kremen kvarc'},

 // ---------------------------------------------------------------- body
 {id:'organs',domain:'body',name:'Organs',bcs_name:'Organi',
  en:'heart liver lung kidney stomach spleen bladder pancreas brain',
  bcs:'srce jetra pluća bubreg želudac slezena|slezena|slezina crijevo|crijevo|crevo mozak mjehur|mjehur|bešika',
  also:{en:'colon',bcs:'koža'}},
 {id:'face',domain:'body',name:'Parts of the face',bcs_name:'Dijelovi lica|Dijelovi lica|Delovi lica',
  en:'nose chin cheek brow lip eyelid jaw nostril',
  bcs:'nos brada čelo obrva usna obraz vilica|čeljust|vilica kapak',
  also:{en:'temple',bcs:'jagodica'}},
 {id:'hand',domain:'body',name:'Parts of the hand',bcs_name:'Dijelovi šake|Dijelovi šake|Delovi šake',
  en:'thumb finger knuckle wrist nail fist palm',
  bcs:'palac prst nokat šaka dlan jagodica'},
 {id:'illness',domain:'body',name:'Illnesses',bcs_name:'Bolesti',
  en:'flu measles mumps rabies malaria cholera asthma tetanus typhus',
  bcs:'gripa|gripa|grip astma malarija kolera tetanus bjesnilo|bjesnoća|besnilo šarlah tifus žutica',
  also:{en:'cancer virus',bcs:'rak virus'}},
 {id:'pharmacy',domain:'body',name:'From the pharmacy',bcs_name:'Iz apoteke|Iz ljekarne|Iz apoteke',
  en:'pill tablet syrup capsule ointment vaccine plaster inhaler bandage',
  bcs:'pilula tableta sirup kapsula mast vakcina|cjepivo|vakcina flaster zavoj',
  also:{en:'iodine',bcs:'jod'}},

 // ---------------------------------------------------------------- food
 {id:'cheese',domain:'food',name:'Cheeses',bcs_name:'Sirevi',
  en:'cheddar brie feta gouda edam parmesan ricotta stilton halloumi',
  bcs:'feta gauda edamer parmezan rikota trapist tilzit mocarela',clash:['dairy']},
 {id:'pasta',domain:'food',name:'Pasta',bcs_name:'Tjestenina|Tjestenina|Testenina',
  en:'penne fusilli ravioli lasagna gnocchi farfalle rigatoni macaroni',
  bcs:'njoki lazanje ravioli fusili makaroni rigatoni špageti pene'},
 {id:'bread',domain:'food',name:'Breads',bcs_name:'Hljeb i peciva|Kruh i peciva|Hleb i peciva',
  en:'bagel baguette pretzel crumpet brioche focaccia naan ciabatta',
  bcs:'somun lepinja pogača kifla đevrek perec kroasan baget',
  also:{bcs:'burek'}},
 {id:'dishes',domain:'food',name:'Dishes of the world',
  en:'paella risotto goulash moussaka kebab fondue sushi curry ramen',
  also:{en:'lasagna ravioli gnocchi'}},
 {id:'jela',domain:'food',name:'Home cooking',bcs_name:'Domaća jela',
  bcs:'ćevapi sarma gulaš čorba musaka burek klepe|štrukli|pasulj japrak|brudet|đuveč dolma|fritaja|podvarak'},
 {id:'sauces',domain:'food',name:'Sauces and dips',bcs_name:'Umaci i namazi|Umaci i namazi|Sosovi i namazi',
  en:'ketchup mustard mayo pesto aioli gravy wasabi chutney',
  bcs:'kečap senf majonez pesto ajvar hren tartar',
  also:{en:'salsa',bcs:'salsa'}},
 {id:'tropical',domain:'food',name:'Tropical fruit',bcs_name:'Tropsko voće',
  en:'mango papaya guava lychee coconut durian banana',
  bcs:'mango papaja guava liči kokos banana ananas durijan',
  also:{en:'kiwi',bcs:'kivi'}},
 {id:'dessert',domain:'food',name:'Desserts',bcs_name:'Orijentalni slatkiši',
  en:'tiramisu pavlova trifle sundae strudel eclair mousse crumble',
  bcs:'baklava tulumba kadaif halva ratluk ružica tufahija urmašica',
  also:{en:'truffle'}},
 {id:'dairy',domain:'food',name:'Dairy',bcs_name:'Mliječni proizvodi|Mliječni proizvodi|Mlečni proizvodi',
  en:'milk butter cream yogurt kefir whey curd ghee',
  bcs:'mlijeko|mlijeko|mleko maslac|maslac|puter pavlaka|vrhnje|pavlaka jogurt kefir surutka kajmak'},
 {id:'fungi',domain:'food',name:'Mushrooms',bcs_name:'Gljive|Gljive|Gljive',
  en:'truffle morel porcini shiitake puffball enoki',
  bcs:'tartuf smrčak vrganj lisičica bukovača rujnica',
  also:{en:'oyster'}},
 {id:'cocktails',domain:'food',name:'Cocktails',bcs_name:'Kokteli',
  en:'mojito martini daiquiri negroni spritz sangria bellini gimlet',
  bcs:'mohito|mojito|mohito martini daikiri negroni špricer|gemišt|špricer sangrija|sangria|sangrija belini|bellini|belini bambus'},
 {id:'coffee',domain:'food',name:'Coffee drinks',bcs_name:'Vrste kafe|Vrste kave|Vrste kafe',
  en:'espresso latte mocha frappe lungo affogato doppio cortado',
  bcs:'espreso|espresso|espreso late|latte|late moka frape lungo makijato kortado|cortado|kortado kapućino|kapučino|kapućino'},

 // ---------------------------------------------------------------- home
 {id:'rooms',domain:'home',name:'Rooms',bcs_name:'Prostorije',
  en:'kitchen bathroom attic cellar hallway pantry garage balcony',
  bcs:'kuhinja kupatilo|kupaona|kupatilo tavan podrum hodnik ostava garaža balkon',
  also:{en:'den'},clash:['house']},
 {id:'house',domain:'home',name:'Parts of a house',bcs_name:'Dijelovi kuće|Dijelovi kuće|Delovi kuće',
  en:'window door roof chimney gutter porch gable shutter',
  bcs:'prozor vrata krov dimnjak oluk trijem|trijem|trem zid fasada',
  also:{bcs:'kapak'}},
 {id:'appliances',domain:'home',name:'Kitchen appliances',bcs_name:'Kuhinjski aparati',
  en:'toaster blender kettle fridge freezer oven mixer juicer',
  bcs:'toster blender frižider|hladnjak|frižider šporet|štednjak|šporet mikser rerna|pećnica|rerna sokovnik',
  also:{en:'iron'}},
 {id:'bathroom',domain:'home',name:'In the bathroom',bcs_name:'U kupatilu|U kupaoni|U kupatilu',
  en:'towel soap sponge razor shampoo toilet bathtub comb',
  bcs:'peškir|ručnik|peškir sapun spužva|spužva|sunđer brijač šampon kada češalj četkica',
  also:{bcs:'školjka'}},
 {id:'school',domain:'home',name:'School supplies',bcs_name:'Školski pribor',
  en:'stapler eraser ruler pencil glue folder scissors crayon',
  bcs:'gumica lenjir|ravnalo|lenjir olovka ljepilo|ljepilo|lepak makaze|škare|makaze bojica šiljilo|šiljilo|zarezač sveska|teka|sveska',
  also:{en:'chalk compass',bcs:'kreda'}},
 {id:'garden',domain:'home',name:'Garden tools',bcs_name:'Vrtni alat|Vrtni alat|Baštenski alat',
  en:'rake hoe spade shovel trowel shears hose sickle',
  bcs:'grablje|grabulje|grablje motika lopata ašov|štihača|ašov srp vile kramp',
  also:{en:'axe',bcs:'crijevo|crijevo|crevo sjekira|sjekira|sekira'}},
 {id:'camping',domain:'home',name:'Camping gear',bcs_name:'Oprema za kampovanje|Oprema za kampiranje|Oprema za kampovanje',
  en:'tent compass lantern hammock canteen rope backpack torch',
  bcs:'šator kompas fenjer čuturica konop ruksak'},
 {id:'plants',domain:'home',name:'House plants',bcs_name:'Sobne biljke',
  en:'cactus fern ivy orchid aloe ficus bonsai',
  bcs:'kaktus paprat bršljan orhideja aloja fikus bonsai palma',
  also:{en:'palm',bcs:'bambus'}},

 // ---------------------------------------------------------------- things
 {id:'weapons',domain:'things',name:'Old weapons',bcs_name:'Staro oružje',
  en:'sword spear axe mace lance dagger halberd crossbow',
  bcs:'mač koplje sjekira|sjekira|sekira topuz bodež handžar jatagan sablja',
  also:{en:'bow stiletto',bcs:'luk'}},
 {id:'ship',domain:'things',name:'Parts of a ship',bcs_name:'Dijelovi broda|Dijelovi broda|Delovi broda',
  en:'hull deck mast keel bow stern anchor rudder',
  bcs:'trup paluba jarbol krma pramac sidro kormilo jedro'},
 {id:'structures',domain:'things',name:'Great structures',bcs_name:'Građevine',
  en:'bridge tunnel tower dam aqueduct viaduct canal fortress',
  bcs:'most tunel toranj brana akvadukt vijadukt kanal tvrđava',
  also:{en:'pyramid'}},
 {id:'stones',domain:'things',name:'Gemstones',bcs_name:'Drago kamenje',
  en:'diamond ruby emerald sapphire topaz opal amber pearl jade garnet',
  bcs:'dijamant rubin smaragd safir topaz opal jantar|jantar|ćilibar biser žad granat'},

 // ---------------------------------------------------------------- wear
 {id:'shoes',domain:'wear',name:'Footwear',bcs_name:'Obuća',
  en:'boot sandal slipper sneaker loafer clog stiletto moccasin',
  bcs:'čizma sandala papuča patika|tenisica|patika opanak klompa štikla japanka'},
 {id:'hats',domain:'wear',name:'Hats',bcs_name:'Kape i šeširi',
  en:'beret fedora bowler turban fez beanie sombrero bonnet helmet',
  bcs:'beretka šešir fes turban kapa šubara cilindar kačket|-|kačket sombrero'},
 {id:'fabrics',domain:'wear',name:'Fabrics',bcs_name:'Tkanine|Tkanine|Tkanine',
  en:'silk wool cotton linen denim velvet satin leather tweed felt',
  bcs:'svila vuna pamuk lan traper|traper|teksas somot|baršun|somot saten koža filc tvid'},
 {id:'outerwear',domain:'wear',name:'Coats and cloaks',bcs_name:'Kaputi i ogrtači',
  en:'coat cloak jacket anorak parka poncho blazer raincoat',
  bcs:'kaput ogrtač jakna anorak parka pončo sako kabanica',
  also:{en:'cape'}},
 {id:'jewels',domain:'wear',name:'Jewellery',bcs_name:'Nakit',
  en:'ring necklace bracelet earring brooch pendant anklet tiara locket',
  bcs:'prsten ogrlica grivna minđuša|naušnica|minđuša broš -|-|privezak tijara medaljon lančić',
  also:{en:'pearl',bcs:'biser'}},

 // ---------------------------------------------------------------- play
 {id:'cards',domain:'play',name:'In a pack of cards',bcs_name:'U špilu karata',
  en:'ace jack joker knave deuce trump',
  bcs:'as džoker herc pik tref karo',
  also:{en:'heart diamond club spade king queen',bcs:'kralj dama'}},
 {id:'cardgames',domain:'play',name:'Card games',bcs_name:'Igre s kartama|Igre s kartama|Igre sa kartama',
  en:'poker rummy snap whist canasta cribbage',
  bcs:'poker remi tablić belot kanasta ajnc bridž',
  also:{en:'bridge'}},
 {id:'boardgames',domain:'play',name:'Board games',bcs_name:'Igre na ploči',
  en:'checkers chess scrabble dominoes ludo mahjong monopoly go',
  bcs:'šah dama tavla domine mica monopol go skrabl|scrabble|skrabl'},
 {id:'toys',domain:'play',name:'Toys',bcs_name:'Igračke',
  en:'kite yoyo doll puppet rattle marbles frisbee balloon',
  bcs:'zmaj jojo lutka zvečka klikeri frizbi čigra balon'},
 {id:'golf',domain:'play',name:'Golf words',
  en:'club tee putter caddie birdie bogey fairway bunker',
  also:{en:'eagle iron'}},
 {id:'athletes',domain:'play',name:'Athletes',bcs_name:'Sportisti|Sportaši|Sportisti',
  en:'sprinter jockey golfer skier diver swimmer fencer goalie',
  bcs:'sprinter džokej golfer skijaš ronilac plivač golman trkač',
  also:{en:'boxer bowler',bcs:'bokser'}},
 {id:'martial',domain:'play',name:'Martial arts',bcs_name:'Borilačke vještine|Borilačke vještine|Borilačke veštine',
  en:'karate judo aikido kendo sumo kungfu jujitsu capoeira',
  bcs:'karate džudo|judo|džudo aikido kendo sumo kungfu kapoeira tekvondo'},
 {id:'water',domain:'play',name:'Water sports',bcs_name:'Sportovi na vodi',
  en:'rowing sailing diving surfing kayaking rafting swimming',
  bcs:'veslanje jedrenje ronjenje surfanje plivanje rafting kajak kanu'},

 // ---------------------------------------------------------------- arts
 {id:'dance',domain:'arts',name:'Dances',bcs_name:'Plesovi',
  en:'tango samba rumba mambo salsa waltz polka flamenco bolero',
  bcs:'tango samba rumba mambo salsa valcer polka kolo flamenko',clash:['genres']},
 {id:'genres',domain:'arts',name:'Music genres',bcs_name:'Muzički žanrovi|Glazbeni žanrovi|Muzički žanrovi',
  en:'jazz blues rock punk reggae funk disco techno folk',
  bcs:'džez bluz rok pank rege fank disko tehno sevdah|klapa|sevdah'},
 {id:'painters',domain:'arts',name:'Painters',bcs_name:'Slikari',
  en:'picasso monet dali goya vermeer klimt munch titian raphael',
  bcs:'pikaso|picasso|pikaso mone|monet|mone dali goja|goya|goja vermer|vermeer|vermer klimt munk|munch|munk ticijan|tizian|ticijan rafael',
  also:{en:'bellini',bcs:'belini|bellini|belini'}},
 {id:'composers',domain:'arts',name:'Composers',bcs_name:'Kompozitori|Skladatelji|Kompozitori',
  en:'bach mozart chopin verdi handel liszt vivaldi haydn wagner brahms',
  bcs:'bah|bach|bah mocart|mozart|mocart šopen|chopin|šopen verdi list|liszt|list vivaldi hajdn|haydn|hajdn vagner|wagner|vagner brams|brahms|brams'},
 {id:'films',domain:'arts',name:'Film genres',bcs_name:'Filmski žanrovi',
  en:'western horror comedy drama musical thriller romance noir',
  bcs:'vestern horor komedija drama mjuzikl triler krimić'},
 {id:'writers',domain:'arts',name:'Writers',bcs_name:'Pisci',
  en:'dickens austen orwell tolstoy twain kafka dante homer ibsen',
  bcs:'andrić krleža njegoš kiš ujević ćopić dučić šantić'},
 {id:'folkmusic',domain:'arts',name:'Folk instruments',bcs_name:'Narodni instrumenti|Narodna glazbala|Narodni instrumenti',
  en:'bagpipe banjo ukulele harp lute sitar zither bouzouki',
  bcs:'šargija saz tambura gusle frula def zurla gajde'},
 {id:'tempo',domain:'arts',name:'Musical terms',bcs_name:'Muzički izrazi|Glazbeni izrazi|Muzički izrazi',
  en:'allegro adagio presto largo forte piano andante tempo',
  bcs:'alegro|allegro|alegro adagio|adagio|adađo presto largo forte piano andante tempo',
  also:{en:'chord'}},

 // ---------------------------------------------------------------- animals
 {id:'raptors',domain:'animals',name:'Birds of prey',bcs_name:'Ptice grabljivice',
  en:'eagle hawk falcon buzzard vulture harrier osprey condor owl',
  bcs:'orao soko|sokol|soko jastreb kobac sup kondor sova mišar',
  also:{en:'kite'}},
 {id:'flightless',domain:'animals',name:'Flightless birds',bcs_name:'Ptice koje ne lete|Ptice koje ne lete|Ptice koje ne lete',
  en:'ostrich emu penguin dodo kiwi rhea kakapo',
  bcs:'noj emu pingvin dodo kivi nandu kakapo',clash:['poultry']},
 {id:'sea',domain:'animals',name:'Sea creatures',bcs_name:'Morska stvorenja',
  en:'octopus squid crab lobster shrimp oyster mussel starfish seahorse',
  bcs:'lignja sipa meduza jastog kozica|kozica|škamp kamenica|kamenica|ostriga dagnja školjka',
  also:{en:'sponge',bcs:'rak spužva|spužva|sunđer ribe'}},
 {id:'dogs',domain:'animals',name:'Dog breeds',bcs_name:'Pasmine pasa|Pasmine pasa|Rase pasa',
  en:'poodle beagle collie husky pug terrier labrador boxer',
  bcs:'pudla bigl koli haski mops terijer labrador tornjak bokser',
  also:{en:'harrier'}},
 {id:'rodents',domain:'animals',name:'Rodents',bcs_name:'Glodari|Glodavci|Glodari',
  en:'mouse rat hamster squirrel gerbil chipmunk beaver',
  bcs:'miš štakor|štakor|pacov hrčak puh dabar zamorac činčila'},
 {id:'bigcats',domain:'animals',name:'Big cats',bcs_name:'Velike mačke',
  en:'lion tiger leopard jaguar cheetah puma panther cougar ocelot',
  bcs:'tigar leopard jaguar gepard puma panter ris ocelot',
  also:{bcs:'lav'}},
 {id:'babies',domain:'animals',name:'Baby animals',bcs_name:'Mladunčad',
  en:'puppy kitten calf foal lamb cub piglet chick duckling fawn',
  bcs:'štene mače tele ždrijebe|ždrijebe|ždrebe jagnje|janje|jagnje pile prase lane'},
 {id:'homes',domain:'animals',name:'Animal homes',bcs_name:'Životinjski domovi',
  en:'nest hive burrow den lair kennel stable sty cage',
  bcs:'gnijezdo|gnijezdo|gnezdo košnica jazbina brlog štala svinjac kavez',
  also:{bcs:'tor|-|tor'}},
 {id:'poultry',domain:'animals',name:'Poultry and game birds',bcs_name:'Perad i divljač|Perad i divljač|Živina i divljač',
  en:'chicken duck goose quail pheasant pigeon',
  bcs:'kokoš patka guska fazan golub ćurka|pura|ćurka biserka jarebica',
  also:{en:'turkey chick duckling',bcs:'pile'}},

 // ---------------------------------------------------------------- people
 {id:'royalty',domain:'people',name:'Royals and nobles',bcs_name:'Vladari i plemići',
  en:'king queen prince duke earl baron tsar sultan emperor',
  bcs:'kralj kraljica princ vojvoda grof barun|barun|baron car sultan knez ban beg paša',
  also:{en:'ruler'}},
 {id:'clergy',domain:'people',name:'Clergy',bcs_name:'Vjerski službenici|Vjerski službenici|Verski službenici',
  en:'priest monk nun bishop imam rabbi vicar pope abbot friar',
  bcs:'svećenik|svećenik|pop fratar imam hodža rabin papa biskup opat monah|redovnik|monah'},
 {id:'worship',domain:'people',name:'Places of worship',bcs_name:'Bogomolje',
  en:'church mosque chapel abbey shrine pagoda basilica temple',
  bcs:'crkva džamija kapela hram pagoda bazilika sinagoga manastir tekija|-|-'},
 {id:'scientists',domain:'people',name:'Scientists',bcs_name:'Naučnici|Znanstvenici|Naučnici',
  en:'newton einstein darwin curie tesla galileo kepler edison pascal mendel',
  bcs:'njutn|newton|njutn ajnštajn|einstein|ajnštajn darvin|darwin|darvin kiri|curie|kiri tesla galilej|galilei|galilej kepler edison paskal|pascal|paskal mendel',
  also:{en:'watt ampere hertz kelvin',bcs:'vat|-|vat amper|-|amper herc|-|herc kelvin'}},

 // ---------------------------------------------------------------- words
 {id:'greek',domain:'words',name:'Greek letters',bcs_name:'Grčka slova',
  en:'alpha beta gamma delta sigma omega theta lambda kappa epsilon',
  bcs:'alfa beta gama delta sigma omega teta lambda epsilon',
  also:{bcs:'kapa'}},
 {id:'punctuation',domain:'words',name:'Punctuation marks',bcs_name:'Interpunkcija',
  en:'comma colon hyphen dash slash bracket asterisk ellipsis',
  bcs:'zarez tačka|točka|tačka crtica zagrada upitnik uzvičnik|-|uzvičnik dvotačka|dvotočka|dvotačka navodnik'},
 {id:'grammar',domain:'words',name:'Parts of speech',bcs_name:'Vrste riječi|Vrste riječi|Vrste reči',
  en:'noun verb adverb pronoun article numeral',
  bcs:'imenica glagol prilog pridjev|pridjev|pridev veznik uzvik broj'},
 {id:'greetings',domain:'words',name:'Hello around the world',bcs_name:'Pozdravi iz svijeta|Pozdravi iz svijeta|Pozdravi iz sveta',
  en:'hola ciao salut hallo aloha shalom namaste merhaba bonjour',
  bcs:'hola ćao salut aloha šalom namaste merhaba bonžur'},
 {id:'months',domain:'words',name:'Months',bcs_name:'Mjeseci u godini|Mjeseci u godini|Meseci u godini',
  en:'january february march april may june july august october november december',
  bcs:'januar|siječanj|januar februar|veljača|februar mart|ožujak|mart april|travanj|april maj|svibanj|maj juni|lipanj|jun juli|srpanj|jul august|kolovoz|avgust -|rujan|- oktobar|listopad|oktobar novembar|studeni|novembar decembar|prosinac|decembar'},
 {id:'time',domain:'words',name:'Units of time',bcs_name:'Jedinice vremena',
  en:'second minute hour day week month year decade century',
  bcs:'sekunda minuta sat dan sedmica|tjedan|nedelja godina decenija|dekada|decenija vijek|stoljeće|vek mjesec|mjesec|mesec'},
]

const LATIN='a b c č ć d dž đ e f g h i j k l lj m n nj o p r s š t u v z ž'.split(' ')
const CYRILLIC='а б ц ч ћ д џ ђ е ф г х и ј к л љ м н њ о п р с ш т у в з ж'.split(' ')
/** Latin to Serbian Cyrillic, lj, nj and dž as one letter. Upper case is kept. */
export function cyrillic(text){
 let out=''
 for(let i=0;i<text.length;){
  const two=text.slice(i,i+2).toLowerCase(),one=text[i].toLowerCase()
  const take=LATIN.includes(two)&&two.length===2?two:one
  const at=LATIN.indexOf(take)
  if(at<0){out+=text[i];i++;continue}
  const upper=text[i]!==text[i].toLowerCase()
  out+=upper?CYRILLIC[at].toUpperCase():CYRILLIC[at]
  i+=take.length
 }
 return out
}
const pick=(token,locale)=>{
 if(!token.includes('|'))return token
 const forms=token.split('|')
 if(forms.length!==3)throw Error(token+': needs three forms, bs|hr|sr')
 return forms[LOCALES.indexOf(locale)-1]
}
const list=(text,locale)=>!text?[]:text.trim().split(/\s+/).map(t=>locale==='en'?t:pick(t,locale)).filter(t=>t!=='-').map(t=>locale==='sr'?cyrillic(t):t)
const alphabet={en:/^[a-z]+$/,bs:/^[a-zčćđšž]+$/,hr:/^[a-zčćđšž]+$/,sr:/^[абвгдђежзијклљмнњопрстћуфхцчџш]+$/}
const byCode=(a,b)=>a<b?-1:a>b?1:0

export function build(){
 const out={version:VERSION,domains:DOMAINS}
 const ids=new Set()
 for(const entry of bank){
  if(ids.has(entry.id))throw Error(entry.id+': listed twice')
  ids.add(entry.id)
  if(!DOMAINS.includes(entry.domain))throw Error(entry.id+': unknown domain')
 }
 for(const locale of LOCALES){
  const side=locale==='en'?'en':'bcs',owner=new Map(),groups=[]
  for(const entry of bank){
   if(!entry[side])continue
   const words=list(entry[side],locale)
   if(!words.length)continue
   for(const word of words){
    if(word!==word.toLowerCase()||word!==word.normalize('NFC')||!alphabet[locale].test(word))throw Error(locale+' '+entry.id+' '+word+': not a plain lower-case word of this alphabet')
    if([...word].length>MAX_LETTERS)throw Error(locale+' '+entry.id+' '+word+': longer than '+MAX_LETTERS+' letters')
    if(owner.has(word))throw Error(locale+' '+word+': in '+owner.get(word)+' and '+entry.id)
    owner.set(word,entry.id)
   }
   if(words.length<MIN_WORDS)throw Error(locale+' '+entry.id+': only '+words.length+' words')
   const title=locale==='en'?entry.name:pick(entry.bcs_name,locale)
   if(!title)throw Error(locale+' '+entry.id+': no name')
   if([...title].length>MAX_NAME)throw Error(locale+' '+entry.id+': name longer than '+MAX_NAME)
   groups.push({id:entry.id,domain:entry.domain,name:locale==='sr'?cyrillic(title):title,words:[...words].sort(byCode),also:[],clash:[]})
  }
  const names=new Set()
  for(const group of groups){
   if(names.has(group.name))throw Error(locale+' '+group.name+': two categories with one name')
   names.add(group.name)
  }
  for(const entry of bank){
   const group=groups.find(g=>g.id===entry.id)
   if(!group)continue
   for(const word of list(entry.also?.[side],locale)){
    if(!owner.has(word)||owner.get(word)===entry.id)throw Error(locale+' '+entry.id+' also '+word+': not a word of another category')
    if(!group.also.includes(word))group.also.push(word)
   }
   group.also.sort(byCode)
   for(const other of entry.clash??[]){
    if(!ids.has(other)||other===entry.id)throw Error(entry.id+' clash '+other+': unknown category')
    const pair=groups.find(g=>g.id===other)
    if(!pair)continue
    if(!group.clash.includes(other))group.clash.push(other)
    if(!pair.clash.includes(entry.id))pair.clash.push(entry.id)
   }
  }
  for(const group of groups)group.clash.sort(byCode)
  for(const domain of DOMAINS)if(groups.filter(g=>g.domain===domain).length<3)throw Error(locale+' '+domain+': fewer than three categories')
  out[locale]=groups
 }
 return out
}

const file=fileURLToPath(new URL('./groups.json',import.meta.url))
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const text=JSON.stringify(build(),null,1)+'\n'
 if(process.argv.includes('--check')){
  if(readFileSync(file,'utf8')!==text){console.error('groups.json is stale: run node content/lasso/links-v1/build.mjs');process.exit(1)}
  console.log('groups.json matches build.mjs')
 }else{
  writeFileSync(file,text)
  const made=JSON.parse(text)
  for(const locale of LOCALES)console.log(locale,made[locale].length,'categories,',made[locale].reduce((n,g)=>n+g.words.length,0),'words,',made[locale].reduce((n,g)=>n+g.also.length,0),'lures, smallest',Math.min(...made[locale].map(g=>g.words.length)))
 }
}
