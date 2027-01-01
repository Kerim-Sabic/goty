# Discovery phrase review

[phrases.json](phrases.json) is a proposal dictionary for nine prompts. Its 60 prompt–answer rows add 95 aliases and 45 grammatical forms. The 140 prompt-specific readings use 130 distinct folded strings. Repeated strings always refer to the same existing ID.

## Confirmation boundary

Use the existing decision first. When an exact phrase needs review, show the corresponding localized name and ask for confirmation. Submit only the original canonical name for that prompt and locale. Leave declines editable. Keep the overlay out of scoring, histories and the global other-word guard. Adding aliases to a live fuzzy index could generate new near-match offers. The in-memory index in the test is only a collision and identity check.

- 137 readings were unlisted in all four languages. Three already offered the same identity as a spelling correction. These are *cedilo* in kitchen and *zdela* in kitchen and Bosnian kitchen. Keeping them explicit records legitimate Ekavian variants. They do not represent newly recovered misses.
- *Kuvalo*, *hvataljka*, *scale*, *scales* and *valjak* are scoped to the relevant equipment question. *Pomorandža* points to Orange in cake. Spoon phrases distinguish the cutlery already listed. Quantities, recipe abbreviations and ingredients with a spoonful attached stay out.
- *Špice* folds to English *spice*. Use *špice točka* or *špice kotača*. Bare *rende* already denotes a kitchen grater. Only qualified woodworking phrases point to the hand plane. *Kombinerke* follows the combination-pliers wording already on Pliers.
- No new instrument types. *Bas* does not distinguish bass guitar and double bass. *Štrudla* alone does not identify the filling. *Otvarač*, *sajla*, *grinder* and *shears* leave distinct existing tools or parts unresolved. Furniture, missing products and related foods were excluded.

## Evidence

Public terminology checked 2027-01-01. The wording and grammatical variants were curated against the existing localized names and aliases. The links document particular senses or regional use. Retail listings are corroboration of wording only.

- [Cambridge on weighing scales](https://dictionary.cambridge.org/dictionary/english/scale?q=scale_1), [teaspoon](https://dictionary.cambridge.org/dictionary/english/teaspoon) and [string bass](https://dictionary.cambridge.org/dictionary/english/string-bass?topic=musical-instruments) support English and utensil distinctions.
- [Hrvatski jezični portal on valjak](https://hjp.znanje.hr/index.php?id=f19hXxF7&show=search_by_id) gives the dough sense alongside unrelated senses. [Savijača](https://hjp.znanje.hr/index.php?id=dlZmXBU%3D&show=search_by_id) and the [Croatian regional food guide](https://visitviskovo.croatia.hr/hr-hr/hrana-i-pice/orahnjaca-i-makovnjaca) support retaining the walnut and poppy fillings separately.
- [Belgrade Faculty of Philology proceedings, p. 156](https://www.fil.bg.ac.rs/uploads/files/Strane/Biblioteke/Izdavacka%20delatnost/%D0%97%D0%B1%D0%BE%D1%80%D0%BD%D0%B8%D1%86%D0%B8/EFA_2014_VF.pdf#page=156) discuss the regional citrus forms. The [Istrian dialect atlas, p. 1261](https://www.unipu.hr/_download/repository/Lingvisticki_atlas_istarskih_cakavskih_govora_LAICaG-FILIPI_BURSIC.pdf#page=1261) records the wheel-spoke usage.
- [Bosnian tool catalogue](https://alati.ba/proizvod/klijesta-kombinerke-160mm-art-405-1bi/) and [Serbian hand-plane listing](https://eplaneta.rs/topex-rende-blanja-240x31-mm-11a230.html) corroborate local workshop vocabulary.

## Reproduce

```sh
node --max-old-space-size=256 --test --experimental-test-isolation=none tests/discovery-phrases.test.mjs
```

Four tests passed. The overlay resolved 868 original and folded spelling checks including all four locales. Every proposed display name resolved back to the same ID in the frozen matcher. Across all bank terms and additional article variants in affected prompts, 96,137 previously verified decisions retained their kind and ID. This is a finite inventory check. It does not measure player frequency, all possible near misses, or the separate confirmation UI.
