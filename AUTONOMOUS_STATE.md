# Witlands production window

Start 2026-12-31 12:32:13 UTC · Target 2027-01-02 12:32:13 UTC

Checkpoint 2026-12-31 14:55:43 UTC · Wall time elapsed 2h 23m 30s · Remaining 45h 36m 30s

Wall time includes any interruptions. It does not measure active work. The local continuation runs while the workspace host is available. Resume by reading this page, [current status](CURRENT_STATUS.md), [changelog](CHANGELOG.md) and [external dependencies](NEEDED.md). Check the UTC clock, Git status, remote and active work before editing. Stop new scope at hour 38. Reserve hours 44–48 for verification, delivery and critical fixes.

## First two hours · Integration

- Verified origin at `Kerim-Sabic/goty`. At start, local and remote `development/petalreach` matched at `bebe7cc`. Stable `main` was `e0da634`. The checkout contained the Pier refinement, sky, sound, survey, puzzle and social changes plus older untracked capture directories. Preserve unrelated captures. Checkpoint related files only. Verify pushes by comparing GitHub's ref with the local commit.
- Node 24.22.1, TypeScript, Playwright, PostgreSQL, Blender 5.2.3 and FFmpeg are available. No Android SDK, Java, Gradle, Xcode or EAS CLI on PATH at intake. Inspect generated native projects in isolated directories. Keep credentials, private audio masters and build outputs outside source control.
- First run of `npm run check` passed. `npm test` ran 408 tests including local PostgreSQL with zero failures or skips. [Navigation comparison](design-log/navigation/README.md) and [sound audit](docs/audio-audit.md) record baselines. Browser tests cover muted play and real media playback. No physical or live store verification.
- Integrated Pier, six realm cues, the survey, garden, festival, four earnable Keepers, private local challenges, artwork reuse, offline retries and corrected gesture handling. See the changelog for evidence, comparisons and known limitations.
- Run web journeys after each integration. Check production Expo config, app identity and store requirements alongside gameplay. Keep unverified selling paths closed. No submission, purchase, account changes or production deployment.

## Latest verified checkpoint

Remote checked at `df74fa4`. Both Scale revisions passed the 16 private image tests and the 10 connected, 7 link and 2 offline retry checks with the new client. Four issued Dailies recovered after simulated missing art. Prepare the isolated release pack and verify PostgreSQL. Meridian animation and provisioning checks are in development. No change to the live schedule or external services.
