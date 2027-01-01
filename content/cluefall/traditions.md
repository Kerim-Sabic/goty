# Cluefall food, sport and inventions

[The packet](traditions.json) contains 18 original questions. Each record carries its own source links. The 27 public references were checked on 2027-01-01. Only text and factual references are included. No images, quoted clues, advertising or named inventors appear in play.

Each group has six answers. The first clue needs to separate the intended answer from all five peers because any three can accompany it. The second supplies another way in, and the last names a concrete ingredient, action or function. The reasoning below is editorial. The tests cover literal leaks and game mechanics.

| Pool | First-clue distinctions |
| --- | --- |
| Food | Roasted red vegetables distinguish ajvar from the cabbage wrapper of sarma. A cherry on cream points to tufahija, while a chocolate and almond pastry points to Ston cake. A seaweed cone separates sushi from the other rice dish. Steam trapped inside a shell identifies popcorn. |
| Sport | The house belongs to curling. Archery has a gold centre divided into two scores. A cork nose identifies badminton. A toe touch singles out fencing. The keeper’s two-handed exception separates water polo from basketball, whose original goals were made for peaches. |
| Inventions | Bearings identify a compass even without visible stars. A weather scale identifies a barometer. Foil indentations store sound in an early phonograph. A Mars landing points to a parachute. Two reflections carry a view through a periscope. A disappearing hand gives away a sundial. |

## Scope of evidence

- Regional clues use particular preparations. The [Croatian tourism board’s Ston recipe](https://visithvar.croatia.hr/en-gb/food-and-drink/ston-torte) layers macaroni with a nut filling. [Tufahija](https://www.tasteatlas.com/tufahije) can have different fillings and garnishes. The [Japanese tourism guide](https://www.japan.travel/en/guide/sushi-in-japan/) covers multiple styles. The cone and fish clues describe possibilities.
- Sport clues use the feathered shuttle, épée touches, outdoor target archery and standard pool play. [USA Fencing](https://www.usafencing.org/weapons) distinguishes the weapon rules. [World Archery](https://www.worldarchery.sport/sport/disciplines/target-archery) explains both yellow scoring rings. Historical goals refer to [the original gym setup](https://springfield.edu/about/birthplace-of-basketball).
- Invention clues describe specific designs. The two-mirror [periscope](https://www.scienceworld.ca/resource/periscopes/) is a simple model. [Mars Pathfinder](https://science.nasa.gov/mission/mars-pathfinder/) also used airbags. An early foil cylinder and a mercury column are examples of their respective technologies.

## Reproduce

```sh
node --max-old-space-size=256 --test --experimental-test-isolation=none tests/clue-traditions.test.mjs
```

Three tests passed. The original 36 and new 18 had no conflicting IDs or normalized labels and aliases. Maximum lengths were 13 for names, 46 for clues and 63 for explanations. The test passed 4,320 ordered panels with designated answers to the current scoring reducer, covering every option at all three clue depths and repeat submission. That yields 51,840 first submissions across 45 unordered quartets. Locale checks run separately because the reducer scores IDs.

The pending packet is separate from the shipped draw. Integration needs localized topic names, a combined inventory and updated sweep and panel counts. A nine-topic deal would have 54 cards and 135 unordered quartets. Deal distribution, browser fit and human difficulty remain unmeasured.
