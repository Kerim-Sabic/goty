# Witlands review register

Open `live-register.html` locally. It runs without an account or a web server. Recorded checks, inventory and open questions are separate views. Choose a realm, search for a scene or filename, then choose a row. The cream fields are editable.

Save CSV exports every row, including entries hidden by the current filter. Save before closing. To continue later, import the CSV. Only editable cells are applied. An unknown key, a changed row revision or an unsaved local edit takes precedence over the imported entry. Duplicate keys, incorrect columns and malformed records reject the entire import. Text with a spreadsheet formula prefix is guarded on export. Nothing is uploaded.

## Rebuild

Use Node 24 and the full Git history including `e0da634`.

```sh
node tools/quality-register.mjs
node --no-warnings --test tests/quality-register.test.mjs
node --no-warnings tests/quality-register-play.mjs
```

The default output is `.cache/quality/lead/live/`. An optional output directory can follow the generator name. The browser test uses its own Chromium and WebKit subdirectories. Keep edited CSVs separate from generated files.

## Evidence

- The original 742 Studio entries retain their numbers. An exact role and English display name identify each of the 48 outfit briefs in the six catalogues. Each requires a portrait, a companion and an animated sheet.
- Direct media imports, screen controls and game modules gain new keys. Control counts are per screen. A changed source line can move an existing control. An open question is a review prompt, not a defect count.
- The generator pins source, test and documentation text to the Git revision at the start of the scan. The artwork comparison and imported catalogue also use files on disk. Produce release copies from a clean checkout.
- Inventory links identify related tests and documents. The generator never runs those tests. The five observation fields start blank or marked “Not started”. They carry no device claims.
- [Recorded checks](quality-checks.json) list specific measured runs, their associated revisions, residual questions and supporting paths. Those results stay separate from inventory edits. They describe one build and its conditions. They do not certify a later revision.
- The browser test checks pagination, filtering, exporting an invisible edited row, importing multiline Cyrillic text, rejecting an invalid header, local-only operation and the 320 px layout.
