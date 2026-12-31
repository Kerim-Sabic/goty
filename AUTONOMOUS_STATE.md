# Witlands production window

Start 2026-12-31 12:32:13 UTC · Target 2027-01-02 12:32:13 UTC

Checkpoint 2026-12-31 17:11:44 UTC · Wall time elapsed 4h 39m 31s · Remaining 43h 20m 29s

Wall time includes any interruptions. It does not measure active work. The local continuation runs while the workspace host is available. Resume by reading this page, [current status](CURRENT_STATUS.md), [changelog](CHANGELOG.md) and [external dependencies](NEEDED.md). Check the UTC clock, Git status, remote and active work before editing. Stop new scope at hour 38. Reserve hours 44–48 for verification, delivery and critical fixes.

## First two hours · Integration

- Verified origin at `Kerim-Sabic/goty`. At start, local and remote `development/petalreach` matched at `bebe7cc`. Stable `main` was `e0da634`. The checkout contained the Pier refinement, sky, sound, survey, puzzle and social changes plus older untracked capture directories. Preserve unrelated captures. Checkpoint related files only. Verify pushes by comparing GitHub's ref with the local commit.
- Node 24.22.1, TypeScript, Playwright, PostgreSQL, Blender 5.2.3 and FFmpeg are available. No Android SDK, Java, Gradle, Xcode or EAS CLI on PATH at intake. Inspect generated native projects in isolated directories. Keep credentials, private audio masters and build outputs outside source control.
- First run of `npm run check` passed. `npm test` ran 408 tests including local PostgreSQL with zero failures or skips. [Navigation comparison](design-log/navigation/README.md) and [sound audit](docs/audio-audit.md) record baselines. Browser tests cover muted play and real media playback. No physical or live store verification.
- Integrated Pier, six realm cues, the survey, garden, festival, four earnable Keepers, private local challenges, artwork reuse, offline retries and corrected gesture handling. See the changelog for evidence, comparisons and known limitations.
- Run web journeys after each integration. Check production Expo config, app identity and store requirements alongside gameplay. Keep unverified selling paths closed. No submission, purchase, account changes or production deployment.

## Latest verified checkpoint

Remote checked at `0eccaa3`. GitHub main, the 891-file ZIP and a verified full-history Git bundle match. Clean checkout passed 612 tests with PostgreSQL. Both mobile exports matched 804 files. The extracted package passed cold launch, 30 connected rounds, 32 interrupted finishes, 22 rapid-action cases, ten renderer storage profiles and nine return cases. First lock ready at 5.92 seconds on a simulated 8 Mbps link with 150 ms latency. Next check shared play interruptions and the native release path. Signed device builds, live services, purchases and store submission remain open.
