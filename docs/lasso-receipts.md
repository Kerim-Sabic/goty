# Recovering an interrupted Lasso round

A pull identifies four positions. Two editions can accept the same positions yet disagree on every group. In a controlled change to the board, a solution worth 100 became a legal zero. The existing game and its ordered word bank are unchanged.

## What travels with a play

1. A compatible client declares `supports.lasso = "positions-1"`. The host deals the board and puts its 92-character identifier in the ticket's existing JSON. The identifier covers the deal parameters, all four rows and the four complete groups in order. It uses nine ordinary checksums for version drift. The host still verifies the player and scores the moves.
2. The client compares its own deal before showing a stamped board. On finish, the device records the identifier of the board actually played with the pulls. Neither the board nor a list of correct groups goes into the journal.
3. A pending stamped result must agree with both the issued and reconstructed boards before scoring. A missing or different identifier returns `upgrade` before settlement. A genuine zero still counts. The original owner can retrieve an already settled result even when the request is repeated after expiry.
4. A build that cannot reconstruct a pending Lasso board retains the receipt, prompts for an update and gives other recoverable results priority. A compatible build can then retry the original moves. The normal limits still apply, including eight pending receipts, 48 hours on device, and the original deadline for unsettled server tickets.

Old clients and tickets remain usable. An old ticket with no board information on either side cannot detect a change. Keep that dealer, validator and bank frozen. A different edition needs an explicit version and its own route for the whole lifetime of open tickets and replays. This check covers ticketed play. Separate room protocols do not gain versioning from it.

## Reproduce

Run `node --expose-gc --test --test-concurrency=1 "tests/lasso*.test.mjs" tests/finish-queue.test.mjs` with the isolated PostgreSQL test database for the concurrent settlement case. The edition fixtures also exercise order changes and a legitimate zero. Run `tests/eight-finishes.mjs` against a local export in both browsers. The test drops a request or its reply, reloads with an incompatible Lasso board, checks that the receipt remains, then restores compatibility and checks the score and rewards once.

Local export 8726 passed 32 interrupted finishes across all eight games in Chromium and WebKit, including all four Lasso cases. These are controlled faults on a test host. They do not estimate how often a real client would encounter a version mismatch.
