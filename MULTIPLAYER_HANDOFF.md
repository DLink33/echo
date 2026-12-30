# ECHO multiplayer implementation handoff

**Target** — GPT-6.2 Sol with High reasoning, in a fresh Codex chat opened at the ECHO repository root.

**Status** — Design complete. Implementation and verification remain to be done. This document is self-contained. The older `HANDOFF.md` describes Elimination. The earlier mobile touch plan is separate.

## Start here

Paste this into the new chat after selecting the model and reasoning level.

> Implement ECHO multiplayer from `MULTIPLAYER_HANDOFF.md`. Read the whole file and inspect the current workspace first. Work through the seven milestones in order, test each one, and continue through local playtesting without waiting for routine approvals between milestones. Keep Solo working and preserve unrelated changes. Do not commit, push, deploy, or expose a public server. Report what you verified and any remaining gaps.

Treat the product behavior below as decided. Use the existing game as the reference for unspecified card rules, presentation and controls. Choose small, testable implementation details yourself. If an ambiguity affects visible behavior, document the assumption and test it. Ask only when a consequential choice cannot be resolved from this brief or the code.

At each milestone, report the working behavior, checks run, outstanding failures and next step. If interrupted, leave a short resume note with those details and the changed paths. On resumption, check the actual diff and tests before continuing. A milestone is a verification point, not a request to stop.

## Deliverable and boundaries

Ship a local playtest for **2–4 total seats including the host**, with any mix of humans and optional CPUs that includes at least one human at start. One human plus one CPU is valid. Two to four humans can play on separate devices on the same Wi-Fi.

The player who creates a lobby owns its controls. A shared **Node.js server** runs the games, including that player's seat. A player can run this process on their computer for everyone on the LAN. No browser acts as referee. Multiple independent rooms can share the process. Public means visible to everyone connected to that server.

Keep existing Solo setup, rules, gameplay, animations, artwork, retro type, controls, preferences, lifetime tickets, debugger, demos and seeded studies working. Multiplayer has no persistent scores or rewards. Save the accepted display name and host preferences locally, separately from Solo. Exclude accounts, chat, invites, private rooms, matchmaking, host transfer, peer-to-peer networking and internet deployment.

## Preflight and repository map

The reference checkout was `dev` at `5a5d705` with a pre-existing edit to `TODO.md`. Recheck branch, status, diff, local instructions, Node version and scripts. Preserve user edits. Do not reset to this revision or treat unrelated TODO items as requirements. A push to `dev` triggers `.github/workflows/publish-playtest.yml`.

Record baseline results for `npm test`, `npm run lint` and `npm run build`. Use the lockfile and Node 22 as in CI. Check the following integration points against the current tree before designing new modules.

| Area | What to inspect |
| --- | --- |
| `index.html`, `src/index.js`, `styles/` | Title and setup flow, profile storage, local menu, results, carryover, ticket writes and `window.game`. Keep online views separate from Solo's full state. |
| `src/components/game.js`, `echo.js`, `player.js` | Seat zero, `isUser`, `isRunning`, turn progression, empty hands, keyboard and touch input, animations, dialogs and headless execution. Separate who makes a decision from where a seat is drawn. |
| `src/components/game-rules.js`, `match.js`, `deck.js` | Reuse legality, scoring, dealer rotation, active seats, carryover IDs, extreme carryover limits, opening discard and recycling. An empty hand alone cannot identify a departing player. |
| `src/components/personalities.js`, `opponent-strategy.js`, `opponent-memory.js` | Reuse CPU choices and legal public knowledge. Preserve injected randomness and headless simulation. |
| `tests/`, `scripts/study-echo-bomb.mjs`, `scripts/study-personalities.mjs` | Extend existing coverage, including menu tests that assume the original Start flow. Keep the study entry points usable. |

## Player experience

### Navigation and lobby browser

Start or Enter opens **Solo Play**, **Multiplayer**, **Back**. Solo Play enters the existing setup. Back returns to the title. Escape backs out one screen where appropriate and respects leave confirmations. Multiplayer opens the live directory. In the static GitHub Pages build, show Multiplayer disabled with a short local-playtest explanation until a server is configured. Avoid connection attempts there.

Use existing menu styles, clear focus states, keyboard navigation and touch targets at least 44 CSS pixels tall and wide. Support portrait and landscape. The following sketches show hierarchy and copy. Adapt spacing to the screen.

```text
‹ Back                  Multiplayer
Playing as VulpSki             [Edit]
[Create Lobby]

OPEN LOBBIES
Rook's table                   [Join]
Quick Game · 60s
2 players · 1 CPU · 1 open

Nova's table                   [Join]
Elimination · 90s
3 players · 1 CPU · 0 open
Joining replaces a CPU
```

- Let guests browse unnamed. Prompt on first create or join. Allow edits in the directory and waiting lobby only. Save only accepted names.
- Derive the title from the host's name. Duplicate titles across rooms are fine. Use an independent internal room ID. Update listings live after joins, leaves, renames, CPU or settings changes. Include mode, clock, human and CPU counts, open seats and replacement notice.
- Hide started games, intermissions, results and rooms with four humans. Show an empty state with Create Lobby available. Recheck eligibility atomically on join. Explain stale listings or lost races and refresh the directory.
- Accept 1–12 ASCII characters after trimming and normalizing spaces. Allow letters, digits, spaces, underscores and hyphens, with at least one letter or digit. Reject non-ASCII input, reserved CPU identities and case-insensitive duplicates in the same room. Use a maintained English profanity filter with common substitution normalization and a tested exception list. Validate on both sides, with the server authoritative. Render names as text and never use them as identity.

### Waiting lobby

```text
Rook's table                   [Settings]
Elimination · 100 pts · No carryover
Normal · 60s · 3 missed turns

1   Rook    Host · You        [Edit Name]
2   Nova                         [Remove]
3   CPU     Strategist         [Edit CPU]
4   Open                        [Add CPU]

[Leave Lobby]                [Start Game]
```

- Create a public room immediately with the host in the first row. Keep four stable rows. Seat each new human in the first empty row without moving anyone else. Only when all rows are occupied, replace the **most recently added CPU**. Editing a CPU does not change its addition order. Never join an active game.
- Identify Host and You independently. Each player can edit their own name. Guests can inspect settings and see **Waiting for host to start**. Only the host can add, edit or remove CPUs, remove waiting guests, change settings or start. Enforce permissions on the server.
- Offer every Solo personality including Random. Resolve Random independently per seat at match start, retain across rounds, reroll for a rematch. Preserve the configured choice for the lobby.
- Confirm guest removal by name. Block that session from rejoining that room for 10 seconds. Other rooms remain available. No arbitrary kicks during play.
- Enable **Start Game** with at least two occupied seats including the host. No ready check before the first deal. Lock settings on start.
- **Leave Lobby** exits a guest immediately. If other humans are present, confirm before the waiting host disbands the room. Return guests to the directory with a reason. Unexpected host loss gets the 30-second recovery window.
- Close a waiting room after 15 minutes of inactivity. Warn with one minute left and offer the host **Keep Lobby Open**. Count meaningful lobby changes and explicit renewal as activity. Heartbeats and passive directory refreshes do not extend it.

### Settings

Use a dedicated panel. Everyone can inspect it. The host edits a draft and applies the entire validated change together. Cancel discards the draft. Persist accepted host defaults separately from Solo.

| Option | Default | Allowed |
| --- | --- | --- |
| Mode | Elimination | Quick Game for one round, or Elimination |
| Starting points | 100 | Existing Solo integer constraints, Elimination only |
| Carryover | None | None, Limit with initial value 1, Entire Hand. Reuse Solo limits. Elimination only. |
| Play speed | Normal | Normal or Slow |
| Turn timer | 60 seconds | Off, 30, 60 or 90 seconds |
| Missed turns before review | 3 | Whole numbers 1–5, disabled with timer Off |

### Table and personal menu

Deal automatically every round. Draw the local player's seat at the bottom. Preserve turn direction and relative seat order for every viewpoint, including gaps in lobby rows. Keep stable seat identities even if the engine needs compact indexes. Show names, CPU labels, hand counts, turn glow, disconnect status and countdowns.

Reuse desktop hover, click and keyboard, mobile tap, hold and scrolling, hand sorting, card help, selection behavior, animations and special-card interactions. Keep selections local until committed. A personal **Menu** offers Resume, local preferences such as sorting, and confirmed Leave Table. Make clear that play and timers continue. No shared pause, restart or personal speed override.

The host's speed sets shared pacing. Preserve Normal and Slow CPU delays of 650 and 1600 ms and sequence discard intervals of 165 and 420 ms respectively. Draw speed stays unchanged. Avoid waiting for animation acknowledgments from clients.

## Decision clocks and game rules

The server owns deadlines and legal choices. Display a synchronized countdown for the relevant decision. Start the clock when the player can act, after any preceding mandatory presentation delay. Only an ordinary turn timeout adds a missed turn. A fixed prompt runs even with the regular timer Off.

| Pending decision | Time allowed | On expiry |
| --- | --- | --- |
| Ordinary turn, including cancelable pre-play Wild or Mimic selection | Configured turn timer, or unlimited | Skip without drawing, even when stuck. Charge one miss. Advance Power Surge timing. Preserve the active discard and leave Trap unchanged. |
| Follow-up after a voluntary playable draw, including a newly enabled Echo Bomb or discard run | Greater of remaining turn time and 15 seconds, unlimited if Off | Pass without a miss. Do not draw again. |
| Shield response or counter, including Skip and Reverse | 15 seconds per eligible responder, privately | Decline that response. Follow existing counter and penalty rules. |
| Final-card Bomb counter | 15 seconds only for a legal counter | Concede on timeout. Award the win immediately if there is no legal counter. Resolve accepted counters and resulting effects before testing victory. |
| Forced draw | Up to 7 seconds to tap after the banner and Shield responses | Draw automatically exactly once. |
| Required choice after commitment, including opening Wild, Hand Refresh, Echo replay and Echo Shield | 15 seconds | Pick the most-held legal color, breaking ties in deck color order, or the lowest legal rank as applicable. |
| Committed Echo Bomb fusion | 15 seconds for the detonation tap | Auto-detonate. Treat this as the planned fallback for an unattended animation. |
| Host review of missed turns | 15 seconds | Remove the player. |
| Elimination intermission readiness | Configured turn duration, unlimited if Off | Keep no cards and mark ready. |

Misses accumulate across the **entire match**. Good turns and new rounds do not reset them. At threshold, finish the current resolution and pause between turns. Show the host the player's name, miss count, **Keep Player** and **Remove Player**. Keep resets that count to zero. Remove applies the forfeit rules. Other players see a waiting message. Auto-remove if the host is absent, the host is the idle player, or the review expires. Never open a review after the match has ended.

## Disconnects, departures and results

### Connection loss

- Reserve the seat for 30 seconds on unexpected loss, including in the waiting lobby. Show disconnected status and remaining grace. Continue play until the missing player must act. Restore from a fresh private snapshot on reconnect.
- Freeze a required regular decision for the disconnected player only, bounded by the remaining recovery window and **30 seconds total per decision** across repeated drops. Resume the remaining decision time on reconnect. Fixed prompts continue. Never charge a second action or miss from an obsolete timeout.
- Explicit leave takes effect immediately. Expiry of grace removes the player. A waiting host's departure disbands the lobby. During a match the host forfeits like anyone else. Continue to results without transferring ownership, then close the room if the host is gone.

### Forfeit transaction

1. Revoke the seat's ability to act. Settle already committed moves and required responses with legal defaults. Cancel uncommitted selections. Avoid interpreting a departing player's emptied hand as a victory.
2. Place their remaining cards **face down underneath the discard** for future recycling. Preserve top discard, active color, direction and existing effects. Trigger no card effects. Exclude buried cards from Echo replay, public history and CPU knowledge. Do not expose identities in a view, animation or event. Test conservation through the next reshuffle.
3. Remove the player from active turn order for the rest of the match. Retain historical standings. At intermission also release reserved carryover and recompute survivors and readiness. The player can enter a different lobby immediately but cannot rejoin this match.
4. A Bomb whose counter target has left becomes an ordinary discard. For an unused Power Surge whose owner leaves, start the final two turns when turn order next reaches or passes the former seat. Preserve a countdown already running. Cover reversed order and skipped seats.
5. Resolve the next valid decision or end the match. A sole remaining participant wins immediately. If only CPUs are active with human spectators, simulate quickly to results. Preserve recovering human seats. Close the room when no connected or recovering human remains.

### Elimination, spectators and rematches

- Use existing deductions, dealer rotation, standings, elimination and Echo Bomb victory rules. Keep match data in memory. Never write multiplayer tickets, statistics or scores to the Solo profile.
- Between rounds, surviving humans privately select legal carryover and confirm readiness. Show only readiness publicly. CPUs use the existing strategy automatically. Deal when all survivors are ready. Recheck the current roster after departures.
- Eliminated humans stay as spectators with public information only. No Show Hands. They may exit. An eliminated host who stays retains host responsibilities, including missed-turn reviews.
- Show final results with **Return to Lobby** and **Leave Table**. Reserve seats for 30 seconds. Return earlier if all remaining humans choose Return, otherwise automatically return at expiry. Do not allow a new start until everyone is back. If the original host has left, close after results and send remaining players to the directory with an explanation.
- Restore returning humans including eliminated spectators, original CPU configurations and the host's settings. Leave departed human seats empty. Clear scores, misses and match decisions, restore the public listing when joinable and resolve Random again on the next start.

## Engineering constraints

### Rules, authority and messages

Use Node.js 22 with `ws` on the server and the browser's native WebSocket client. Serve the game and JSON endpoint `/ws` from the same origin. Keep rooms, sessions, clocks, cards and scores in memory. Explain a lost session after a server restart and offer a clean route back to the directory. Keep server-only code and secrets out of the Vite client build.

Reuse the rule engine for Solo, server and headless simulations. Extract the smallest necessary boundaries between rules, seat controllers, clocks and presentation. A remote human must never become a bot just because the engine runs headlessly. Neither browser dialogs nor animation completion should decide a server outcome. Avoid a second implementation of card rules.

Use the following as implementation guidance. Exact module names, message fields and internal data structures are flexible.

- Model waiting, playing, intermission, results and closed states explicitly. Within play, track the pending decision, eligible seat, legal responses and deadline. Serialize mutations per room. Store human choices as pending decisions and release the queue while waiting so disconnects and timeouts can run.
- Version messages. Scope commands to the applicable room, match and decision with a unique action ID. Derive identity from the session. Check membership, phase, permissions, turn, card ownership, legal sequence, limits and settings before mutating. Deduplicate retries, reject stale actions and return a safe error with a way to resync. A second player's independent readiness must not invalidate the first player's legal choice.
- Use increasing revisions and ordered events. Send an initial snapshot and current recipient-specific snapshots after changes, with sanitized public and private events for animations. On resume or gaps, replace stale state and skip outdated animations. Server pacing proceeds independently of slow clients.
- Build views from explicit allowlists for directory, lobby, each player and spectators. Never serialize raw Game, Match, players, deck, debugger data, result objects or engine events. For example, the existing deal event contains players and deck IDs follow a predictable card order. Send opponents' counts, never hidden IDs, stock order, other hands, private prompts or unplayed selections. Newly drawn private cards go only to their owner. Inspect actual wire payloads, including errors and reconnects.
- Use an injectable monotonic clock and deterministic test randomness. Scope callbacks to the current room, match, decision and connection as applicable. Invalidate stale timers and CPU callbacks on state changes. Resolve timeout versus action, reconnect versus old socket close and leave versus animation completion exactly once. Clean up resources when rooms and sessions expire.

### Transport and local operation

- Issue an opaque, cryptographically random session token in an HttpOnly, SameSite cookie. Set Secure under HTTPS. Validate the WebSocket Origin against the expected origin. Apply message schema and size limits, connection and action rate limits, heartbeats, dead connection cleanup and bounded retention for expired sessions and retries. Keep credentials and hidden state out of logs and URLs.
- Allow one live connection per session. Refresh or replacement takes over safely. Tell the older tab it was replaced and prevent a reconnect loop. Use independent browser profiles or isolated contexts when testing multiple players.
- Preserve `npm start`, the existing static build under `/echo/` and the Pages workflow. Add **`npm run multiplayer`** for loopback only and **`npm run multiplayer:lan`** for explicit LAN HTTPS and WSS. Gate availability through configuration. Never fall back to an insecure LAN listener when certificate setup fails.
- Document the commands and prerequisites in the repo. Include a trusted development certificate workflow such as mkcert, LAN IP or hostname in the certificate SANs, phone trust steps for the public CA certificate only, same-Wi-Fi connection URL, firewall and certificate troubleshooting, separate profiles and server shutdown. Ignore local certificate material. Never distribute a private key or install trust on a user's device without permission.

## Implementation milestones and acceptance checks

Build small working increments. Use deterministic tests for deadlines and card setups, real sockets for isolation and browser checks for input and presentation. Keep intermediate incomplete modes out of the static playtest.

| Milestone | Deliver and verify before moving on |
| --- | --- |
| 1. Engine preparation | Characterize Solo behavior. Separate human and CPU decisions from rendering. Prove a headless game can wait for humans in arbitrary seats and resume exactly once. Check seeded bots, legal plays, scoring, card conservation and existing Solo controls. |
| 2. Networking foundation | Start the loopback server. Connect separate sessions over real WebSockets. Verify session replacement, heartbeat loss, rejected origins, malformed and oversized messages, duplicate or stale commands, room isolation, cleanup and private views. |
| 3. Lobby system | Implement navigation, directory, naming, four rows, settings and host controls. Exercise simultaneous joins for the last seat, replacement order, sparse rows, duplicate names and titles, guest permission failures, removal cooldown, host reconnect, disband and inactivity warning. Verify disabled static mode. |
| 4. Multiplayer Quick Game | Complete an automatic deal through results and return with two human browsers, one human plus CPU, and a four-seat mix. Check each perspective, reversed turns, ordinary play and draw, local menus, pacing, out-of-turn rejection, basic reconnect and forfeit. |
| 5. Special cards and timing | Exercise every row of the clock table with fake time, including Off, just before expiry and at expiry. Cover nested Shields, final Bomb, Echo Bomb, forced draws, Trap, Surge, committed choices, skip review, repeated drops, host departure, hidden buried cards and recycling. |
| 6. Elimination | Complete multiple rounds through rematch. Exercise private carryover, limit validation, simultaneous readiness, intermission departures, eliminated host review, spectator privacy, CPU-only finish, sole survivor, results timeout and Random persistence then reroll. Confirm Solo profile and tickets are unchanged. |
| 7. Local playtesting | Verify both launch commands, static build, independent browser contexts, keyboard and touch layouts, reload and server restart. Document setup and known limitations. Test physical phones on the LAN when available. Identify simulated checks separately from real devices. |

## Definition of done

Run `npm test`, `npm run lint`, `npm run build` and `git diff --check` again. Check formatting on changed JavaScript and review all changed and untracked files. Include repeatable integration tests in the normal validation path and smoke-test the existing headless studies. Compare failures to the recorded baseline. Fix regressions and avoid unrelated formatting churn.

In the final report, include launch instructions for the host and a second player, a summary of working flows, automated results, actual browser and device coverage, remaining limitations and any decisions made beyond this plan. Do not claim LAN, phone, security or deployment verification that was not performed. Leave the work local.
