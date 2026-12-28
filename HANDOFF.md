# Echo Elimination handoff

The user approved implementation of the 27-decision plan in `/Users/vulpski/Documents/ChatGPT/Echo/Echo Elimination.md`. Work in this repo on dev, starting at 40b789d. The working tree was clean at kickoff. Keep this file current at each checkpoint. No commit or push requested.

## Checkpoint 0 — Setup

- Reviewed the approved brief and verified the repository and installed dependencies.
- Next, update the last-card Bomb path and report explicit round outcomes. Then add the match controller, carryover and rotation, live UI and storage, bot strategy, spectating and final verification.
- Verify with npm test, npm run lint, npm run format:check, browser checks and seeded full-match simulations. Keep the debugger and Balance Lab usable. Future Shield combinations, saving unfinished matches and external ticket spending are deferred.

## Checkpoint 1 — Round mechanics and match state

- Revised last-card Bomb counters to resolve detonation, eligible Shields, retaliation and Trap before the victory check. Both modes use the round engine's explicit result, including a distinct Echo Bomb win reason.
- Added the Match controller for penalties, elimination, dealer rotation, tickets and carryover selection. The round engine can restore kept card IDs, deal to the remaining seats and reserve the opening discard.
- Verified 232 targeted tests, including first-round simultaneous eliminations, payout idempotence, a low-score Echo Bomb win and conservation of 178 cards with carryover above seven.
- Next, connect the live menu and browser storage, implement bot decisions and spectator flow, and run full validation.

## Checkpoint 2 — Live play, payouts and computer opponents

- Wired Elimination and Quick Game into the menu. Added public round results, private carryover, pause and restart controls, and spectator options.
- Added browser preferences and lifetime rewards. Completed rounds deposit immediately. The results screen does not issue rewards.
- Added carryover choices by difficulty and Elimination strategy for Medium and Hard using public standings. Accelerated spectator play continues the same match.
- The full suite passed with 302 tests at this checkpoint. Next, verify browser flows, run seeded balance checks and add coverage for remaining edge cases.

## Checkpoint 3 — Verification and balance

- Verified both modes in headless Brave through a mobile viewport. The smoke check exercised Quick Game payout, Elimination pause and restart confirmation, private carryover of an exact card, the spectator visibility toggle, Skip to Results, a lower-score Echo Bomb victory that preserved points, reload persistence and Restore Defaults. The browser fixtures set up short hands to exercise the end-of-round rules.
- Ran 5,400 seeded matches with Easy and Medium bots at two, three and four seats, using no carryover, a two-card limit and Entire Hand. At the default Easy difficulty and no carryover, medians were five, six and six rounds respectively. With Medium and no carryover, medians were six, seven and seven. All seeded matches finished and every match awarded one ticket per completed round plus five for the champion.
- The default stays at 100 starting points, face-value numbers, 8-point actions and 12-point wilds. Human playtesting remains the way to confirm the pacing target. Extreme carryover selections return cards only as needed to provide a legal opening discard and enough cards to deal.
- Added regression coverage for final Bomb defenses, self-counter and Trap resolution, difficulty-aware choices, end-to-end match completion without presentation and extreme carryover. At this checkpoint, the full staging suite passed 311 tests. The source worktree also contains an independent DEV_LOG edit, which was left in place.

## Final verification in the source repository

- `npm test` passed all 311 tests. `npm run lint` passed. Prettier passed on every JavaScript file changed for Elimination.
- The repository-wide format check reported six existing files from the starting revision. They are actor.js, card.js, player.js, testDeck.js, deal-tester.js and utils.js. The feature diff passed the whitespace check. The separate DEV_LOG edit has its own whitespace notices.
- Brave also rendered a 10-deal Balance Lab report and opened the debugger's Echo Bomb demo. The feature is ready for human playtesting with the approved defaults.

## Follow-up — Shield counters and forced draw banners

- The original attacker and defender can alternate eligible Shield responses. The same draw penalty moves between them, using the active color set by the previous Shield. If the original defender takes the penalty, the original attack's turn order applies. The winner check follows the final draw and any Trap draw.
- All positive forced draws show the actual `DRAW X` count before cards move. This includes reflected penalties, traps and Hand Refresh replacements.
- Added coverage for accepting and declining a counter, a three-Shield chain, color changes from Echo Shield, a delayed Skip block, and banner order before draws. The suite passed 317 tests.

## Follow-up — Match standings layout

- Moved the round display to a right-hand panel with a Player, Points and Tickets table. The panel sits below the canvas on narrow screens.
- Replaced the spectator checkbox appearance with a white square switch and a yellow strip when active. It still supports keyboard input and saves the visibility preference.
- Verified standings changes in the menu tests and checked desktop and mobile layouts and keyboard switching in Brave.

## Follow-up — Reverse under Power Surge

- Reverse now spends an active Surge, changes direction and gives the player one extra turn regardless of the number of seats or the stacked multiplier. The next opponent in the new direction can block the extra turn using the existing Shield rules.
- Updated Hard strategy, the in-game guide and the README. Verified two-, three- and four-player rounds, Shield responses and colored Echo replays. The suite passed 324 tests.
