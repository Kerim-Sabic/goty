# Instrumentarium

Additive proposal for the next Discovery edition. Apply each row only to its named prompt. The same instrument keeps its ID across prompts. The 25 memberships cover 11 new identities and two existing ones. Familiarity is an editorial estimate within the prompt. No traffic, audio or scoring data was collected.

## Evidence by instrument

Public references checked 2027-01-01. Each answer carries its sources. Labels, spelling variants and inflections are editorial. Regional eligibility requires evidence of use in a Balkan folk tradition, regardless of birthplace.

The following nine instruments fit both the general and vibrating-string questions.

| Instrument | Reason and boundary |
| --- | --- |
| Lyre | The [ancient plucked lyre](https://collection.kotsanasmuseum.com/en/exhibits/106074/) takes the ordinary [lira](https://www.enciklopedija.hr/clanak/lira-vise-znacenja) reading. Kretska lira still identifies the bowed Cretan instrument. Bare lyra stays unresolved. |
| Zither | [Citra](https://www.enciklopedija.hr/clanak/citra) is used here in its ordinary instrument sense. Zagreb’s [Ethnographic Museum](https://glazbala.emz.hr/hr/Glazbala/Kordofona%20glazbala/Citra) documents string construction and Croatian village use, supporting Balkan folk too. |
| Qanun | The [Met](https://www.metmuseum.org/art/collection/search/500957) identifies a plucked instrument. The [Greek traditional repertoire](https://tunemusicnetwork.eu/rescources/greek-traditional-music/) and [Athens conservatory](https://www.attiko-odeio.gr/en/Traditional/) support kanonaki and Balkan folk eligibility. Keep this distinct from santur. |
| Appalachian dulcimer | The [Smithsonian](https://festival.si.edu/articles/1968/the-appalachian-dulcimer) distinguishes the fretted mountain instrument from a hammered one. Accept either qualified mountain name. Bare dulcimer cannot pick a unique instrument. |
| Shamisen | [Japanese string instrument](https://www.metmuseum.org/art/collection/search/503054). Šamisen renders the initial sound. |
| Charango | [Andean fretted lute](https://www.metmuseum.org/perspectives/curator-interview-armadilloshell-charango-or-jarana). Čarango is the local phonetic rendering. |
| Clavichord | [Tangents set strings vibrating](https://www.metmuseum.org/art/collection/search/504534). A keyboard does not disqualify a string mechanism. |
| Pipa | [Chinese plucked lute](https://www.metmuseum.org/essays/the-pipa). The local household meaning of pipa gives no additional prompt membership. |
| Kora | [West African harp](https://www.metmuseum.org/art/collection/search/501115). The ordinary local meaning of kora likewise stays outside this instrument reading. |

## Other memberships

- Cajón belongs in general instruments as [Peruvian percussion](https://peru.info/en-us/talent/blogperu/6/24/drums-and-cajones-the-heartbeat-of-peruvian-percussion). [Grinnell](https://omeka-s.grinnell.edu/s/MusicalInstruments/item/3327) also documents Cuban usage. Kahon is the phonetic spelling. Percussive box construction alone gives no vibrating-string or regional credit.
- Šupeljka belongs in general instruments and Balkan folk. Compare the Met’s [Supeljka](https://www.metmuseum.org/art/collection/search/504519) and [Supelka](https://www.metmuseum.org/art/collection/search/505102) with the [Skopje folklore lexicon](https://leksikonfolklor.mk/leksikon/shupelka/). Both spellings point to the Macedonian wind instrument.
- Guitar and oud gain only Balkan folk membership. [Greek folk guitar accompaniment](https://www.nakas.edu.gr/en/study-sections/greek-traditional-popular-music/bouzouki-tzouras-baglamas/) supports Q6607. [Greek traditional instrumentation](https://tunemusicnetwork.eu/rescources/greek-traditional-music/) includes oud, also given as [outi](https://www.attiko-odeio.gr/en/Traditional/). Both keep the labels and IDs already present elsewhere.

## Verification

Run the discovery-instrumentarium test with Node’s test runner, isolation disabled and a 256 MiB old-space limit. It compares a temporary overlay to field-1 in English, Bosnian, Croatian and Serbian. General instruments grew from 74 to 85, strings from 30 to 39 and Balkan folk from 30 to 35 in this check. Gadulka already belongs to all three.

The checks cover listed names, folded keys, aliases, forms, qualified parent routes including tambura, and selected rejected guesses. They do not establish that every possible typo will have the same suggestions after expansion. Routing and presentation remain separate.
