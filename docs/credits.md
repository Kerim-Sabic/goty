# Witlands credits

Use **Settings → Credits and licenses** inside the game. It includes a searchable software list, the two typefaces and the KayKit models. See `docs/native-notice-review.md` in the source tree for the mobile generator, checks and outstanding review.

The studio built the game boards, castles, costumes, props, character additions and animated effects in the source art folders. Four hero rigs and a few props use Kay Lousberg’s CC0 [KayKit packs](../licenses/pack-sources.md). The public Adventurers archive used here is v1.0. [Bricolage Grotesque](../licenses/bricolagegrotesque-OFL.txt) and [Onest](../licenses/onest-OFL.txt) use the SIL Open Font License.

Game content includes [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) identifiers, labels and measurements of the studio’s modeled examples. Nobody Said That estimates popularity using dated Wikipedia readership and first valid player responses where available. Top That uses dated readership for one of its categories. [Touchdown sources](../content/touchdown/LICENSE.md) include Natural Earth.

The studio produced the Pip launcher and Petalreach crossing with Blender. The opening theme, logo cue and six instrumental realm mixes are original Sound productions made for Witlands. The studio synthesized and edited 30 contact effects and 18 environmental accents locally. The legacy bank contains 138 edited variations selected from 184 ElevenLabs Sound Effects takes. The offline test mix also has [CC0 material recordings](../licenses/impact-sounds.md). No licensed songs or voice clones were included. Check applicable ElevenLabs commercial rights for the generation date before marketing or public distribution.

The playtest includes [web dependency notices](../licenses/web-dependencies.txt) for the modules in the Expo web export, including CanvasKit. To regenerate them, run `npx expo export --platform web --source-maps external --output-dir .cache/notices` followed by `python tools/notices.py .cache/notices`. The source maps stay in the local build directory. Check native dependencies separately against the signed binaries.
