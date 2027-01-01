# Basins: extra answers for `bih_mountains` and `balkan_rivers`

`basins.json` is an additive overlay with 37 new identities: 15 mountains and 22 rivers. It is not wired into `rare.ts`. Integration is done separately, as a versioned ordinary draw, so current rosters and Dailies are unchanged.

## What counts

- **bih_mountains** ("Name a mountain in Bosnia and Herzegovina"): a mountain must satisfy both conditions below.
  - It appears in the English Wikipedia *List of mountains in Bosnia and Herzegovina*, which is drawn from planinarenje.ba and the FBiH statistical yearbook, or it has its own article describing it as a mountain in BiH (Majevica).
  - Most of it lies in BiH.
- **balkan_rivers** ("Name a river flowing in or along the Balkans"): a river must satisfy both conditions below.
  - It has its own English Wikipedia article.
  - It flows south of the Sava–Danube line (for Croatia, south of the Kupa), which is the usual northern boundary of the peninsula. Rivers that flow into the Kupa or Sava from the south count.

## Added

| Mountains | Rivers |
|---|---|
| Majevica, Konjuh, Visočica, Raduša, Šator, Lebršnik, Crvanj, Manjača, Motajica, Javor, Zvijezda (near Vareš), Ljubuša, Tušnica, Stožer, Malovan | Ibar, Timok, Kolubara, Zeta, Sutjeska, Trebišnjica, Ukrina, Vrbanja, Korana, Mrežnica, Gacka, Lika, Zrmanja, Rama, Prača, Unac, Sitnica, Ćehotina, Krivaja, Usora, Pčinja, Bregalnica |

How each entry is built:

- **Names.** The Latin name is the same in en, bs and hr, because English uses the local name for all of them. The Serbian name is in Cyrillic, with the ijekavian forms used in BiH and Montenegro (Сутјеска, Звијезда).
- **Aliases.** Only the qualified patterns the existing rosters already use: `planina X` / `X mountain`, and `rijeka X` / `река X` / `X river`.
- **Forms.** Only regular genitive, accusative and locative case forms.
- **Familiarity.** 1–3, following the existing scale.
- **Source.** Each answer links to its Wikipedia article. Mountains also link to the list.

## Deliberately left out

- **Tisa (Tisza) and Mura.** They lie north of the Sava–Danube line, on the Pannonian plain, so whether they count as Balkan is a matter of definition.
- **Orjen, Kamešnica, Plješevica, Ljubišnja.** Each lies mainly across a border.
- **Golija.** The name is better known for the mountain in Serbia.
- **Fojnica.** The river's standard name is Fojnička rijeka, and "Fojnica" is the town.
- **Toplica, Janja, Jadar.** Each name is shared by several rivers.

## Checks

`tests/discovery-basins.test.mjs` runs against the live roster and `recognize()`. It checks:

- the file format and that every source is an https Wikipedia link;
- that every qid is new;
- that each Cyrillic name transliterates exactly to its Latin name;
- that none of the new terms is accepted by the current prompts;
- that every new term is accepted for its own identity in all four locales, with and without diacritics;
- that the overlay introduces no key collisions and does not change how any existing answer resolves;
- that the audited answers are accepted and the boundary cases above are refused.

The build script is `.cache/quality/main/basins/build.mjs`.

## Limits

- Every English article URL returned HTTP 200, and its short description or lead confirms it is a mountain or river in the stated place. This was checked on 2027-01-01.
- The sr.wikipedia spelling check was rate-limited, so most Serbian names were not looked up there. The check falls back to the exact Latin–Cyrillic correspondence. The English articles print the Cyrillic form for Прача, Криваја, Пчиња and Малован.
