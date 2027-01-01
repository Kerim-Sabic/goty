# Oddsea and Discovery missing-answer review

Run from the repository root with Node 24. PowerShell example using invented data only.

```powershell
'[{"prompt":"workshop","text":"multimeter probe","locale":"en","time":1800000000000,"edition":"discovery-1","variant":"dive-1"},{"prompt":"d1.dive-1.kitchen","text":"multimeter","locale":"en","time":1800000000001}]' | node --no-warnings --max-old-space-size=256 tools/review-discovery.mjs --stdin
node --no-warnings --max-old-space-size=256 tests/review-discovery.test.mjs
```

Use only deliberately prepared, sanitized local fixtures. The array follows `dispute` in `src/campaign.ts` (`witlands.disputes.1`). Supply a synthetic positive Unix millisecond time, prompt ID, vocabulary text, locale en/bs/hr/sr and the original edition if present. Never relabel legacy reports. Remove private details before input. No storage lookup, file argument, network, write, approval or scoring path. Input is UTF-8, up to 512 KiB and 500 rows. The narrower term filter allows letters, combining marks, spaces, apostrophes and hyphens within 64 UTF-16 units. Numbers and some legitimate titles are skipped. A character filter cannot detect private names.

## Preserve the original question

Keep the edition and the optional vocabulary variant from the ticket. A field name is a label for the rules, never an instruction to change the official score. The tool recognizes two shapes.

| Record | Prompt | Other fields |
|---|---|---|
| Oddsea device | `workshop` | `edition: "discovery-1"` and `variant: "dive-1"` |
| Oddsea finished-day export | `d1.dive-1.kitchen` | No separate edition or variant |
| Device | `instruments` | `edition: "discovery-1"` and, for regional Endless, `variant: "field-1"`, `"field-2"` or `"field-3"` |
| Finished-day export | `d1.instruments`, `d1.field-1.instruments`, `d1.field-2.instruments` or `d1.field-3.instruments` | No separate edition or variant |

Both shapes include the text, locale and time. Omit identities and account data. The existing SQL export includes the prefix in the prompt. Mixed encodings, unsupported variants and unstamped legacy rows never select a new vocabulary by guesswork. Older reports written before the variant was recorded cannot tell us which regional list a player saw. They retain their original base interpretation. The legacy calendar editor skips Discovery reports.

Oddsea takes one answer per prompt across five prompts. Review each reported term separately. The [game's vocabulary mapping](../packages/game-core/fieldVariant.ts) selects Field 3 for names, aliases, forms, exclusions and cross-references. The output retains `dive-1` so a Field 3 report of the same word stays distinct.

In the example, *multimeter probe* is `unlisted` in the workshop. Multimeter is a lead for the editor. In the kitchen, *multimeter* is `outside-prompt` with a verified workshop match. Neither result approves an answer. The synthetic tests also check *digital multimeter*, an accepted workshop alias that the server would reject as already known.

For example, *Qanun* is unlisted on the original instrument question and on Field 1. Field 2 recognizes it. The regional lists ask for confirmation before crediting *bisernica* as *tamburica* and exclude *drum kit* from the Balkan folk question. The offline tool checks exclusions, contextual suggestions and possible matches against the same list.

## Reading results

Use the zero-based index to compare with the local fixture. Duplicate rows stay separate. Output omits supplied text, time and arbitrary fields. Labels come from the catalog and can coincide with a supplied public term. Person families suppress labels. Keep reports local too.

- Unstamped and other editions skip comparison. Malformed fields, unknown prompts and filtered terms produce only an index and reason.
- `matcher` is the current `rare.ts` decision. Listed includes existing aliases and verified forms. Confirmation-only preserves a suggested correction or inferred form. Exclusions and ambiguous local terms stop lookup. Blocked means the matcher refused a term with no usable cross-reference.
- The shortlist uses `knownWords` across the entire Discovery catalog, including smaller sets. Each cross-reference requires a verified `decide` result in its own question. A local invalid verdict can mean another bank knows the word.
- **Check-wording** means the prompt already has the same ID. Vanilla bean points to Vanilla through spices. Check whether that narrower phrase belongs in cake. **Outside-prompt** means the ID is absent. Flute is an instrument and fails the vibrating-string criterion. Never attach it to an existing string instrument.
- **Conflict** flags incompatible identities, such as Sheep in horned animals versus the zodiac alias for Goat. Listed matches retain their local meaning and flag conflicting identities elsewhere. Person cross-references require identity review.
- **Unlisted** gives up to four contextual examples by distinct shared folded words of at least four letters, breaking ties by prompt then family. Hammer drill overlaps both Hammer and Drill. Neither overlap establishes synonymy. An empty list means no eligible word overlap. This method misses paraphrases. It uses the stored vocabulary without reconstructing past popularity counts.

## Editorial intake example

For hammer drill, start a separate editorial record. Record the exact workshop question, scope, proposed tool ID and distinction between tool and accessory. Obtain original observations or a compatible open reference. Record author, stable URL or evidence identifier, revision, access date, license, attribution and redistribution obligations. Hold unclear rights. Write original labels and explanations.

Verify the mechanism and applicable dates against independent evidence. Check whether powered subtypes count separately. Compare plain drill, impact driver, hammer, drill bit and rotary hammer. Record contradictory definitions and exclusions. Hold unresolved cases. Compare candidate forms *udarna bušilica* and *ударна бушилица* with regional usage in each language, including alternate meanings. Check accents, transliteration, plurals, articles and collisions in all four locales with `decide`. Test adjacent wrong answers and exclusions. Only a reviewed equivalent can share an ID. A distinct eligible tool needs separate review for a new entry. Keep provenance and decisions separate from fixtures. Any future release needs independent approval, version boundaries and historical replay checks.
