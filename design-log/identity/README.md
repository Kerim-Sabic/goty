# Witlands Store Identity — Design Log

## Proposal Comparison (40 px & 60 px Gate)
See `proposals-compare.png`.

- **Proposal A — Heroic 3/4 Float (Winner):** Dynamic 3/4 helmet turn with mirrored rounded white-steel wings, sweeping crimson plume, three gleaming gold visor flutes, warm friendly eyes with twin catchlights, and a hover shadow grounding the helmet over the honey-gold & mint floating hex island. At both **60 px** and **40 px** (on `#EEF3FA` light and `#101A2B` dark), the asymmetric plume sweep and dimensional hex deck read faster and feel more alive than a flat front badge.
- **Proposal B — Royal Emblem Crest (Runner-up):** Strong symmetric heraldic silhouette and vivid teal glow, but the tall centered plume compresses slightly at 40 px and reads less dynamically than A.

## Official Docs Checked (2026-12-31)
- **Apple HIG App Icons** (`developer.apple.com`): `1024×1024` sRGB PNG, fully opaque (no alpha channel), square corners (no pre-rounded mask).
- **Google Play Console Assets** (`support.google.com`): `512×512` opaque PNG icon (<= 1 MB, full square, no rounded corners/baked drop shadows); `1024×500` opaque 24-bit RGB feature graphic (no alpha, <= 15 MB, keep key copy inside central safe zone clear of outer ~15% bleed and dead-center trailer play button).
- **Android Adaptive Icons** (`developer.android.com`): `1024×1024` transparent RGBA foreground layer with key silhouette inside the centered `66/108` (`625.8 px` diameter, `312.89 px` radius) safe circle over solid `#1369C4` background.
- **Expo App Config** (`docs.expo.dev`): `expo.icon` (`1024×1024`), `expo.android.adaptiveIcon.foregroundImage` (`1024×1024` RGBA) + `backgroundColor: "#1369C4"`, `expo.web.favicon` (`64×64`).
- **Blender 5.2 Cycles Python API** (`docs.blender.org`): `CYCLES` OptiX GPU, `OPENIMAGEDENOISE`, `Khronos PBR Neutral`, `film_transparent`, fixed 4 threads.

## Export Verification (`verification.json`)
| Asset | Size | Mode | Bytes | Key Check |
|---|---|---|---|---|
| `assets/identity/app-icon.png` | `1024×1024` | `RGB` | `897,746` | Full-bleed dark cyan/blue corners `rgb(4,80,103)…(1,51,71)`, no alpha |
| `assets/identity/play-icon.png` | `512×512` | `RGB` | `235,565` | <= 1 MB, opaque, full bleed |
| `assets/identity/adaptive.png` | `1024×1024` | `RGBA` | `265,277` | Alpha `[0,255]`, `max_radius = 296.28 px` <= `312.89 px` (`66/108` safe zone), `edge_margins >= 264 px` |
| `assets/identity/favicon.png` | `64×64` | `RGB` | `6,809` | Tight crop legible at 64/32/16 px |
| `assets/identity/feature.png` | `1024×500` | `RGB` | `457,903` | <= 15 MB, opaque, `Bricolage` text inside central 70% (`x ∈ [164,473]`, `y ∈ [167,284]`), clear of `(512,250)` Play overlay |

Proofs saved alongside: `proposals-compare.png`, `icon-proofs.png`, `adaptive-safezone.png`, `feature-proof.png`, `verification.json`.

## Suggested `app.json` Snippet (for the integration team — not edited here)
```json
{
  "expo": {
    "icon": "./assets/identity/app-icon.png",
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/identity/adaptive.png",
        "backgroundColor": "#1369C4"
      }
    },
    "web": {
      "favicon": "./assets/identity/favicon.png"
    }
  }
}
```
Store console uploads: `assets/identity/play-icon.png` (Google Play icon) and `assets/identity/feature.png` (Google Play feature graphic).

## Open / Unverified
- Physical iOS/Android home-screen launcher masking across OEM squircle/teardrop shapes.
- App Store Connect & Google Play Console upload ingestion checks.
