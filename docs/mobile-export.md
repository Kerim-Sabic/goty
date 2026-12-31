# Verifying local mobile exports

Use Node 24, the checked-in lockfile and a fresh output name for each export. Run from the project root. The standard [mobile checks](mobile-assets.md) also verify media imports, module discovery and the native templates.

```sh
node tools/mobile-export.mjs --out .cache/phone-a --report .cache/phone-a.json
node tools/mobile-export.mjs --out .cache/phone-b --compare .cache/phone-a --report .cache/phone-b.json
node tools/native-check.mjs .cache/phone-b
node tools/mobile-export.mjs --scan .cache/phone-b
```

The usual local export at `217ac89` left a machine-specific temporary filename in the debug information of both Hermes executables. A byte scan detected the profile folder and a different temporary name on successive runs. Moving the source locations into external maps removed those markers in the inspected Android and iOS exports.

## How to read the report

- `samePayload` compares the relative names, file sizes and SHA-256 digests of all exported files. `sameAssets` does this for the media folder alone. The comparison is diagnostic so that different game revisions can be compared. For a repeat of the same checkout, check that both fields are true.
- Each platform also reports bytecode identity, filename identity and module changes when maps are available. Line-ending differences are counted separately. A comparison with a web-inclusive output can differ even if the mobile bundles match.
- `editedDuringRun` checks modification times for local project modules referenced by the maps. During an earlier two-run study, an edit after Metro had transformed the game left the same executable bytes and different map content. The helper now fails when it detects an edit. Build from an isolated checkout and avoid changes to inputs during a run.
- The scanner looks for the local checkout, home and temporary folder, account paths and Expo temporary names, including UTF-16 strings. It reports marker categories without the matched values. Treat a hit as a failed build. A clean scan only excludes the patterns checked.
- Source maps stay in a separate `-maps` directory for private symbolication. Keep the maps and the separate `-tmp` directory outside the distributable. Supply a new report filename. The helper rejects overlapping paths and existing nonempty output directories.

The helper uses the installed Expo CLI with external maps, a process-local cache and temporary directory, offline mode, disabled telemetry and no local dotenv injection. The temporary public directory starts empty. This keeps the browser renderer, splash and web policy pages out of mobile output. Web exports still use their own public folder.

Run `node --test tests/mobile-export.test.mjs` with `MOBILE_EXPORT_DIR` set to a finished export for the additional scan. The optional `--platform ios` and `--platform android` flags restrict the export. No signing or installation takes place. Inspect the final signed applications separately, including their native libraries and notices.
