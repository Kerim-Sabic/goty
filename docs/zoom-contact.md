# Emberfall zoom contact

Keep `key-toggle` on Overview and leave The Potter’s Dragon at its current level. With `key-soft` I heard two hollow knocks. With the new contact I hear the clay beat, then a short, brighter switch click. Two attacks remain, particularly on touch. The click reads as the response to the press in both stereo and mono.

## Listen

The first zoom-in lands at music 15.61–15.63 s. In the full recordings it is at 22.064 / 22.085 s on 8652 and 22.043 / 22.003 s on 8654 (desktop / touch). The music accent still leads the new contact by about 70–85 ms. The desktop gap was identical to the nearest 512-frame block. The new contact itself measured about 1 dB quieter here.

| Overview control | Music time | Desktop 8652 → 8654 | Touch 8652 → 8654 |
|---|---:|---:|---:|
| Zoom out | 13.76 s | +12.0 → +9.6 | +12.0 → +9.8 |
| Zoom in | 15.62 s | +7.7 → +5.0 | +9.7 → +9.1 |
| Zoom out | 64.91 s | +8.1 → +7.9 | +8.0 → +7.4 |
| Zoom in | 66.96 s | +1.5 → +1.2 | +2.3 → +1.3 |

Values are control RMS in dB above the simultaneous background during the first 64 ms. The later zoom-in has the least room. Its click stayed distinct against the sustained note and chime, including in the mono fold. I heard no lost taps elsewhere.

## Reproduce

```sh
node --no-warnings tests/realm-listen.mjs 8654 emberfall kilnsong 8651-1798790466301 --section=60
```

The [listening probe](realm-listen.md) uses 8651 as the original opening reference. Directly compare `8652-1798790556265` and `8654-1798791369775` under `.cache/quality/nabke/realm-listen/`. Match the four `overview` rows by step. The music positions matched within 6 ms across builds. All eight new presses each had one `key-toggle` and no other control sound within half a second of the press. Both camera cycles shrank and restored the board on each profile. The other 35 timed actions per profile kept their sound families.

Paired clips in `.cache/quality/nabke/zoom-contact/8654-1798791369775/{desktop,mobile}/` include `mix.wav`, `mono.wav` and `audit.json`. The early pair starts at 0 and 4.5 s, the later pair at 9 and 13.5 s, each playing 8652 then 8654 at recorded level. These are Chromium desktop and emulated touch captures. Effects and field takes vary. No device-speaker or player study.
