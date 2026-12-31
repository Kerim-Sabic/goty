# Witlands production window

Start 2026-12-31 12:32:13 UTC · Target 2027-01-02 12:32:13 UTC

Checkpoint 2026-12-31 19:21:44 UTC · Wall time elapsed 6h 49m 31s · Remaining 41h 10m 29s

Wall time includes any interruptions. It does not measure active work. The local continuation runs while the workspace host is available. Resume by reading this page, [current status](CURRENT_STATUS.md), [changelog](CHANGELOG.md) and [external dependencies](NEEDED.md). Check the UTC clock, Git status, remote and active work before editing. Stop new scope at hour 38. Reserve hours 44–48 for verification, delivery and critical fixes.

## First two hours · Integration

- Verified origin at `Kerim-Sabic/goty`. At start, local and remote `development/petalreach` matched at `bebe7cc`. Stable `main` was `e0da634`. The checkout contained the Pier refinement, sky, sound, survey, puzzle and social changes plus older untracked capture directories. Preserve unrelated captures. Checkpoint related files only. Verify pushes by comparing GitHub's ref with the local commit.
- Node 24.22.1, TypeScript, Playwright, PostgreSQL, Blender 5.2.3 and FFmpeg are available. No Android SDK, Java, Gradle, Xcode or EAS CLI on PATH at intake. Inspect generated native projects in isolated directories. Keep credentials, private audio masters and build outputs outside source control.
- First run of `npm run check` passed. `npm test` ran 408 tests including local PostgreSQL with zero failures or skips. [Navigation comparison](design-log/navigation/README.md) and [sound audit](docs/audio-audit.md) record baselines. Browser tests cover muted play and real media playback. No physical or live store verification.
- Integrated Pier, six realm cues, the survey, garden, festival, four earnable Keepers, private local challenges, artwork reuse, offline retries and corrected gesture handling. See the changelog for evidence, comparisons and known limitations.
- Run web journeys after each integration. Check production Expo config, app identity and store requirements alongside gameplay. Keep unverified selling paths closed. No submission, purchase, account changes or production deployment.

## Latest verified checkpoint

GitHub main, the verified source bundle and the 891-file playtest match `3eacf06`. A clean checkout passed all 655 tests with PostgreSQL. Both mobile exports included the same 804 assets. Eleven cold starts, nine returning sessions, 32 interrupted finishes, 12 room, ten duel and four territory recovery cases passed. All seven downloaded MP4s played to the end in both browsers. Signed builds, live services, purchases and store submission remain open.

## Current development checks

- The [share comparison](design-log/moment-reveal/README.md) on `a5a2259` shows the revised invitation in four languages and the tally timing. Saved files passed both browser players. The mobile file helpers ran locally. Full device sharing is outstanding.
- The [frontier change](design-log/frontier/README.md) passed 655 automated checks with PostgreSQL and a two-browser replay. [Season measurements](docs/season-balance.md) report six short-lived majorities in 1,024 simulated campaigns. The extracted game passed the frontier cases at compact and standard widths.
- [Perfect calibration](docs/perfect-calibration.md) identified an advantage from the initial controls. The [practice study](docs/perfect-study.md) now includes a larger sample, corrected control and a candidate with changing targets. [The interface](design-log/precision/README.md) passed eight browser and language profiles and the controlled clock passed 192 cases. Keep production ranking and purchase switches unchanged.
