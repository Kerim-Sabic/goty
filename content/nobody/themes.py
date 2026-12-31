"""Editorial selections by English Wikipedia title. Names and acceptance variants
in columns 2–5 are editorial and independently distinguished from Wikidata.
Format: article | bs | hr (= for bs) | sr (Cyrillic) | extra answers, optional.
"""
THEMES = {
    "flightless": """
Common ostrich|Noj|=|Ној|Ostrich;Obični noj;Afrički noj;Struthio camelus
Somali ostrich|Somalijski noj|=|Сомалијски ној|Somalski noj;Struthio molybdophanes
Rhea (bird)|Nandu|=|Нанду|Greater rhea;Lesser rhea;Darwin's rhea;Veliki nandu;Mali nandu
Kiwi (bird)|Kivi|=|Киви|Kiwi bird;Ptica kivi;Brown kiwi;Little spotted kiwi;Great spotted kiwi;North Island brown kiwi
Emu|Emu|=|Ему
Cassowary|Kazuar|=|Казуар|Southern cassowary;Northern cassowary;Dwarf cassowary;Kacigasti kazuar
Penguin|Pingvin|=|Пингвин|Emperor penguin;King penguin;Adélie penguin;African penguin;Little penguin;Gentoo penguin;Chinstrap penguin;Galápagos penguin;Humboldt penguin;Magellanic penguin;Macaroni penguin;Rockhopper penguin;Royal penguin;Yellow-eyed penguin;Fiordland penguin;Snares penguin;Erect-crested penguin;Carski pingvin;Kraljevski pingvin;Afrički pingvin;Mali pingvin
Kākāpō|Kakapo|=|Какапо|Owl parrot;Papagaj kakapo;Papiga kakapo
Weka|Veka|=|Века|Woodhen;Māori hen;Weka rail
Takahē|Takahe|=|Такахе|South Island takahē
Flightless cormorant|Galapagoški kormoran|Galapagoški vranac|Галапагоски корморан|Galápagos cormorant;Neleteći kormoran;Neleteći vranac
Campbell teal|Kembelska patka|Kambelska kržulja|Кембелска патка|Campbell Island teal;Patka s ostrva Kembel;Patka s otoka Campbell
Auckland teal|Oklendska patka|Aucklandska patka|Окландска патка|Auckland Island teal;Patka s Aucklandskih otoka
Falkland steamer duck|Foklandska patka parobrodarka|Falklandska patka parobrodarka|Фокландска патка паробродара|Falkland flightless steamer duck;Falklands flightless steamer duck;Foklandska patka;Falklandska patka
Fuegian steamer duck|Ognjenozemaljska patka parobrodarka|=|Нелетећа паробродска патка|Flightless steamer duck;Patka s Ognjene zemlje
Chubut steamer duck|Patka parobrodarka iz Čubuta|Patka parobrodarka iz Chubuta|Патка паробродара из Чубута|White-headed steamer duck
Guam rail|Guamski barski pjetlić|Guamska kokošica|Гуамски тркавац|Ko'ko';Guamska kokoška
Inaccessible Island rail|Kokošica s otoka Inaccessible|=|Барски петлић са острва Инаксесибл|Inaccessible rail
Tasmanian nativehen|Tasmanijska kokoš|=|Тасманијска кокош|Tasmanian native hen;Tasmanian native-hen
""",
    "zodiac_animals": """
Rat|Štakor|=|Пацов|Pacov;Miš;Mouse
Ox|Vol|=|Во|Vo;Bik;Bull;Cow;Krava;Water buffalo;Bivol
Tiger|Tigar|=|Тигар
Rabbit|Zec|=|Зец|Hare;Kunić
Dragon|Zmaj|=|Змај
Snake|Zmija|=|Змија|Serpent
Horse|Konj|=|Коњ
Goat|Koza|=|Коза|Sheep;Ram;Ovca;Ovan
Monkey|Majmun|=|Мајмун
Rooster|Pijetao|=|Петао|Chicken;Cock;Kokoš;Pijevac;Petao
Dog|Pas|=|Пас
Pig|Svinja|=|Свиња|Boar;Vepar;Divlja svinja
""",
    "kitchen": """
Spoon|Kašika|Žlica|Кашика
Fork|Viljuška|Vilica|Виљушка
Knife|Nož|=|Нож|Kitchen knife;Kuhinjski nož
Plate (dishware)|Tanjir|Tanjur|Тањир
Bowl|Zdjela|=|Чинија|Činija
Drinking glass|Čaša|=|Чаша|Glass
Cup|Šoljica|Šalica|Шољица|Šoljica za kafu;Šalica za kavu;Teacup;Coffee cup
Mug|Šolja|Šalica s drškom|Шоља|Krigla;Coffee mug
Saucer|Tanjirić|Tanjurić|Тањирић|Podmetač za šolju
Teaspoon|Kašičica|Žličica|Кашичица|Mala kašika;Mala žlica
Ladle (spoon)|Kutlača|Zaimača|Кутлача|Šeflja
Spatula|Špatula|Lopatica|Шпатула|Kuhinjska lopatica
Whisk|Metlica za mućenje|Pjenjača|Жица за мућење|Žica za mućenje;Mutilica;Metlica za miješanje;Žica;Metlica
Tongs|Hvataljke|=|Хватаљке|Kitchen tongs;Kuhinjske hvataljke
Peeler|Gulilica|Guljač|Љуштилица|Ljuštilica;Nož za guljenje;Vegetable peeler;Potato peeler
Grater|Rende|Ribež|Ренде|Cheese grater;Ribaljka;Trenica
Cutting board|Daska za rezanje|=|Даска за сечење|Chopping board;Daska;Daska za sječenje
Rolling pin|Oklagija|Valjak za tijesto|Оклагија|Valjak za testo
Colander|Cjedilo|Cjediljka|Цедиљка|Strainer;Cjediljka za tjesteninu;Cediljka
Sieve|Sito|=|Сито|Sifter
Frying pan|Tava|Tava|Тигањ|Tiganj;Pan;Skillet
Wok|Vok|Wok|Вок
Kettle|Čajnik za vodu|Kuhalo za vodu|Кетлер|Ketler;Kuhalo;Electric kettle;Kuvalo za vodu
Teapot|Čajnik|=|Чајник
Corkscrew|Vadičep|=|Вадичеп|Otvarač za vino
Bottle opener|Otvarač za flaše|Otvarač za boce|Отварач за флаше
Can opener|Otvarač za konzerve|=|Отварач за конзерве|Tin opener
Kitchen scissors|Kuhinjske makaze|Kuhinjske škare|Кухињске маказе|Scissors;Kitchen shears;Škare;Makaze
Garlic press|Presa za bijeli luk|Preša za češnjak|Преса за бели лук|Gnječilica za češnjak
Measuring cup|Mjerna posuda|Mjerica|Мерица|Measuring jug;Mjerna čaša
Funnel|Lijevak|=|Левак
Mortar and pestle|Avan i tučak|Mužar i tučak|Аван и тучак|Avan;Mužar;Mortar;Pestle;Tučak
Chopsticks|Štapići za jelo|=|Штапићи за јело|Štapići
Blender (appliance)|Blender|=|Блендер
Mixer (appliance)|Mikser|=|Миксер|Hand mixer;Stand mixer
Toaster|Toster|=|Тостер
Coffee grinder|Mlin za kafu|Mlinac za kavu|Млин за кафу|Grinder;Mlin za kavu
Juicer|Sokovnik|=|Соковник
Oven glove|Kuhinjska rukavica|=|Кухињска рукавица|Oven mitt;Rukavica za pećnicu
Apron|Pregača|=|Кецеља|Kecelja
Pressure cooker|Ekspres lonac|=|Експрес лонац|Pretis lonac
Baking sheet|Pleh|Lim za pečenje|Плех|Sheet pan;Baking tray;Tepsija
Pizza cutter|Rezač za pizzu|=|Секач за пицу|Pizza wheel
Ice cream scoop|Kašika za sladoled|Žlica za sladoled|Кашика за сладолед
Oven|Rerna|Pećnica|Рерна
Refrigerator|Frižider|Hladnjak|Фрижидер|Fridge
Dishwasher|Mašina za suđe|Perilica posuđa|Машина за судове|Mašina za pranje suđa;Perilica suđa
Microwave oven|Mikrovalna pećnica|=|Микроталасна пећница|Microwave;Mikrovalna;Mikrotalasna
Cooking pot|Lonac|=|Лонац|Pot;Stockpot;Šerpa
Saucepan|Šerpica|Posuda za umak|Шерпица|Sauce pan
Wooden spoon|Drvena kašika|Kuhača|Варјача|Drvena žlica;Varjača
Kitchen stove|Šporet|Štednjak|Шпорет|Stove;Cooker;Šparhet
Sink|Sudoper|=|Судопера|Sudopera;Kitchen sink
Sponge (tool)|Spužva|Spužvica|Сунђер|Sponge;Sunđer;Spužvica za suđe
Napkin|Salveta|Ubrus|Салвета|Serviette
Dishcloth|Kuhinjska krpa|=|Крпа за судове|Dish towel;Krpa;Krpa za suđe;Tea towel
Paper towel|Papirni ubrus|Papirnati ručnik|Папирни убрус|Kitchen roll;Papirni ručnik
Bread knife|Nož za hljeb|Nož za kruh|Нож за хлеб
Potato masher|Gnječilica za krompir|Gnječilica za krumpir|Гњечилица за кромпир|Masher
Rice cooker|Kuhalo za rižu|=|Кувало за пиринач
Food processor|Multipraktik|=|Мултипрактик|Kuhinjski robot
Waffle iron|Aparat za vafle|=|Апарат за вафле|Waffle maker;Pekač za vafle
Kitchen cabinet|Kuhinjski ormarić|=|Кухињски ормарић|Cupboard;Cabinet;Ormarić
Salad spinner|Sušilica za salatu|=|Сушилица за салату|Cjedilo za salatu
""",
    "months": """
January|Januar|Siječanj|Јануар
February|Februar|Veljača|Фебруар
March|Mart|Ožujak|Март
April|April|Travanj|Април
May|Maj|Svibanj|Мај
June|Juni|Lipanj|Јун
July|Juli|Srpanj|Јул
August|August|Kolovoz|Август
September|Septembar|Rujan|Септембар
October|Oktobar|Listopad|Октобар
November|Novembar|Studeni|Новембар
December|Decembar|Prosinac|Децембар
""",
    "instruments": """
Piano|Klavir|=|Клавир
Guitar|Gitara|=|Гитара|Classical guitar;Acoustic guitar;Klasična gitara;Akustična gitara
Electric guitar|Električna gitara|=|Електрична гитара
Bass guitar|Bas gitara|=|Бас гитара|Electric bass
Violin|Violina|=|Виолина
Viola|Viola|=|Виола
Cello|Violončelo|=|Виолончело|Violoncello;Čelo
Double bass|Kontrabas|=|Контрабас|Upright bass
Harp|Harfa|=|Харфа
Lute|Lutnja|=|Лаута|Laúta
Ukulele|Ukulele|=|Укулеле
Banjo|Bendžo|Banjo|Бенџо
Mandolin|Mandolina|=|Мандолина
Sitar|Sitar|=|Ситар
Saxophone|Saksofon|=|Саксофон|Sax
Trumpet|Truba|=|Труба
Trombone|Trombon|=|Тромбон|Pozauna
Tuba|Tuba|=|Туба
French horn|Rog|Francuski rog|Хорна|Horn;Horna
Flute|Flauta|=|Флаута
Piccolo|Pikolo|=|Пиколо
Clarinet|Klarinet|=|Кларинет
Oboe|Oboa|=|Обоа
Bassoon|Fagot|=|Фагот
Harmonica|Usna harmonika|=|Усна хармоника|Mouth organ
Accordion|Harmonika|=|Хармоника
Bagpipes|Gajde|=|Гајде
Ocarina|Okarina|=|Окарина
Drum|Bubanj|=|Бубањ|Drums;Bubnjevi;Drum kit
Tambourine|Tamburin|=|Даире|Daire;Def
Timpani|Timpani|=|Тимпани|Kettledrum
Cymbal|Činela|=|Чинела|Cymbals;Činele
Triangle (musical instrument)|Triangl|=|Триангл|Triangl;Triangel
Gong|Gong|=|Гонг
Xylophone|Ksilofon|=|Ксилофон
Marimba|Marimba|=|Маримба
Organ (music)|Orgulje|=|Оргуље|Pipe organ
Synthesizer|Sintisajzer|Sintesajzer|Синтисајзер|Synth;Synthesiser
Gusle|Gusle|=|Гусле
Tamburica|Tamburica|=|Тамбурица|Tambura
Šargija|Šargija|=|Шаргија
Djembe|Džembe|=|Џембе
Didgeridoo|Didžeridu|Didgeridoo|Диџериду
Balalaika|Balalajka|=|Балалајка
Pan flute|Panova frula|=|Панова фрула|Panpipes;Pan pipes
""",
}


# The English Wikipedia redirects for these titles cover broader concepts.
DIRECT = {"Drinking glass": "Q21167379", "Coffee grinder": "Q1139048",
          "Ice cream scoop": "Q104554090", "Rooster": "Q2216236"}


def rows():
    for key, table in THEMES.items():
        for row in table.strip().splitlines():
            article, bs, hr, sr, *accept = row.split("|")
            yield key, article, dict(bs=bs, hr=bs if hr == "=" else hr, sr=sr), (
                accept[0].split(";") if accept else [])
