# Nobody · Field notes

[windows.json](windows.json) provides one optional field note for each of the 60 eligible questions in [discoveryBank](../../../packages/game-core/rare.ts). Each row pairs the question ID with one existing answer ID. Use that answer’s localized name alongside the note, since some notes refer to it by pronoun. When the player picked that answer, the note can accompany the pick itself. For another valid pick, the same note belongs with the named example. No score or frequency data is supplied.

## Evidence

Each row links its own public reference in `source`. Research access date for all 60 references was 2027-01-01. The four versions are original short paraphrases. Names, symbols and dates are retained where needed. No illustrations, survey figures or source text are imported. The references are for editorial checking and require no lookup during play.

Examples of the evidence behind the notes include [ESA on the Uyuni salt flat as an instrument reference](https://www.esa.int/es/media/proba-v-images-salar-de-uyuni), [NASA on Etna’s rings](https://science.nasa.gov/image-article/apod-2024-april-22-moon-and-smoke-rings-from-mt-etna/), [the Andrić foundation on library funding](https://ivoandric.org.rs/latinica/nobelova-nagrada), [the Turkish museum guide to underground stables](https://muze.gov.tr/s3/MysFileLibrary/027a2f24-cfde-4caa-827d-e8c133662cb8.pdf#page=2), [the use of a zarf with hot coffee](https://prozorski.ba/2022/12/30/kahvenisanje-neizostavni-dio-svakodnevnice-ali-i-poseban-cejf/), [the Australian Museum on electrical sensing](https://australian.museum/blog/at-the-museum/harry-burell/) and [the UC Davis sunflower experiment](https://biology.ucdavis.edu/news/why-sunflowers-face-east). The irrigation observation is specific to the comparison in [Ostrom’s Nobel lecture](https://www.nobelprize.org/uploads/2018/06/ostrom_lecture.pdf#page=20). No global performance claim is intended.

## Reproduce

Run `node --max-old-space-size=256 --test --experimental-test-isolation=none tests/discovery-windows.test.mjs` from the project root.

Three checks passed. The catalog has 60 distinct featured identities and 240 localized notes. The longest notes have 78 characters in English, 77 in Bosnian, 77 in Croatian and 75 in Serbian. The editorial limit is 80. Serbian uses Cyrillic, with the mathematical symbol π shared across languages.

The test uses seeded Hard Endless deals because this pool includes every eligible question. It checks the featured name and a different canonical answer in all four languages, giving 480 accepted results with the expected points. It checks URL structure offline. It does not monitor link availability, render the optional note, force an example into a reveal or measure text fit.
