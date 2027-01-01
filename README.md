![ECHO](src/assets/echo-readme-banner.png)

### Card Game for the Regem Ludos Arcade

From the project directory, install dependencies and start the local development server.

```sh
npm ci
npm start
```

After the first install, run `npm start` to launch the server again. If port 8000 is in use, run `npm start -- --port 8001` and use the address printed in the terminal.

- [Game](http://127.0.0.1:8000/) opens the standard four-player game.
- [Game debugger](http://127.0.0.1:8000/deal-tester.html) lets you configure the table, inspect the piles and turn state, and step through opponent actions with automatic play turned off.
- [Echo Bomb demo](http://127.0.0.1:8000/deal-tester.html?demo=echo-bomb) starts with one Bomb of each color in your hand.
- [Shield demo](http://127.0.0.1:8000/deal-tester.html?demo=shield) opens with a Skip you can block.

### Local multiplayer

Use Node.js 22 and run `npm ci` from the project directory. Choose **Start → Multiplayer** to create a public lobby on your local server. A lobby seats two to four players including the host. Add CPUs, have other humans join, or mix both. The lobby list shows the player count and status of every active lobby. A lobby can be joined while it is waiting and has an empty seat. CPUs occupy seats. The host chooses Quick Game or Elimination, sets the turn clock, and starts the game.

For play on one computer, run the loopback server and open the link it prints. Use another browser profile, browser, or private window for the second player. Tabs in one profile share a session and opening Multiplayer in a second tab can replace the first connection.

```sh
npm run multiplayer
```

The default address is `http://127.0.0.1:8080/echo/`. Set `ECHO_PORT` to use a different port. `npm start` and the GitHub Pages build offer Solo Play with Multiplayer disabled.

#### Play on the same Wi-Fi

1. Find the host computer’s LAN IP address, or use a local hostname that resolves to that computer from every device. Install [mkcert](https://github.com/FiloSottile/mkcert#installation) on the host. The example below uses `192.168.1.23`. Replace it with the address players will open so it appears in the certificate’s Subject Alternative Names.
2. Create the local certificate and run the HTTPS and WebSocket server. `mkcert -install` adds trust on the host computer. The server binds the address in `ECHO_ORIGIN` by default. Set `ECHO_BIND` to the host’s local IP if the advertised hostname resolves to several addresses.

   ```sh
   mkdir -p .echo-certs
   mkcert -install
   mkcert -cert-file .echo-certs/echo.pem -key-file .echo-certs/echo-key.pem 192.168.1.23
   ECHO_ORIGIN=https://192.168.1.23:8443 ECHO_CERT=.echo-certs/echo.pem ECHO_KEY=.echo-certs/echo-key.pem npm run multiplayer:lan
   ```

3. Share the public `rootCA.pem` certificate from the directory shown by `mkcert -CAROOT` with players who choose to trust it for this playtest. Keep `rootCA-key.pem` and `echo-key.pem` on the host. On iPhone and iPad, open the CA certificate, install the downloaded profile in Settings, then enable full trust for that CA under **Settings → General → About → Certificate Trust Settings**. On Android, open **Settings → Security & privacy → More security settings → Encryption & credentials → Install a certificate** and choose **CA certificate**. Menu names vary by manufacturer and device policy. [mkcert mobile setup](https://github.com/FiloSottile/mkcert#mobile-devices) · [Apple certificate trust steps](https://support.apple.com/en-us/102390) · [Android certificate settings](https://support.google.com/pixelphone/answer/2844832)
4. Both players open `https://192.168.1.23:8443/echo/`. The second player chooses **Start → Multiplayer → Join** next to the host’s lobby. If the address is unreachable, check that both devices are on the same Wi-Fi and the host firewall permits incoming connections on the configured port. Guest networks can isolate devices. If the browser reports a certificate error, confirm that the public CA is trusted and that the exact IP or hostname in the URL is in the certificate.
5. Press **Ctrl+C** in the host terminal to shut down the server. Rooms, matches and session recovery last only while that process is running. After a restart, players can create or join a new lobby. Remove the playtest CA profile from devices that no longer need it.

The LAN command requires an HTTPS origin, certificate and key. If certificate setup fails, the server stops. The local certificate directory is ignored by Git.

Multiplayer deals automatically on the Solo canvas. Your hand is always at the bottom. Opponents have face-down hands with names along their edges. If a player is on your left, you appear on their right. Across the table, both players see each other at the top.

Click a playable card, or tap it and then tap the discard pile. Confirm a Sequence or Bomb on the discard pile. Click or tap the draw pile to draw or pass. Hold **H** while hovering over a face-up card, or press and hold it on a touch screen, to read its rules.

With the keyboard, Tab to the canvas, use the left and right arrows to move through your hand, and press **Space** to play or select cards. Press **Enter** to confirm a combination, start a run from the discard pile or detonate an Echo Bomb. Press **D** to draw or pass, **S** to sort, and **Esc** to clear a selection or open the personal menu.

In Solo Play or multiplayer, choose **Colorblind Mode** from the in-game menu to use the alternate card art and wild color picker. The setting is saved in your browser and applies only to your view.

Play and clocks continue while the personal menu is open. The host can choose **Menu → End Game** during play or between rounds to return everyone to the same lobby. The host can also end the game from a required color prompt. Ending early keeps tickets already earned and awards no winner. **Leave Table** forfeits only your own seat. If the host leaves instead of ending the game, the lobby closes when the match finishes.

When a game finishes, the group returns to the lobby automatically. Expand **Last game** to see that game's standings. The totals beside each player in the lobby accumulate across games. A Quick Game win or a completed Elimination round earns one ticket. The Elimination champion earns five more. A win by forfeit earns the game or championship award without an extra Elimination round ticket.

Tickets follow the player's browser session in that lobby, including through reconnects and name changes. A CPU keeps its tickets until it is removed or replaced. Closing the lobby clears its totals. Multiplayer saves the display name, host defaults and sort preference separately from Solo and never changes Solo lifetime tickets.

Automated coverage uses Node.js and real loopback WebSockets. The browser playtest includes desktop and emulated touch layouts. Physical-device certificate trust and connectivity depend on the local network and device configuration.

### Publishing a playtest

Play the public build at [Echo on GitHub Pages](https://dlink33.github.io/echo/).

Pushing to `dev` runs **Publish Playtest** for the commit you pushed. The workflow runs tests and lint before building and deploying the game. Settings and lifetime tickets stay in each player's browser.

To publish manually, sign in with write access and open [Actions → Publish Playtest](https://github.com/DLink33/echo/actions/workflows/publish-playtest.yml). Select **Run workflow**, keep the workflow branch on `main`, and leave **source** set to `dev`. Select **Run workflow** again. To roll back, enter the full commit SHA from an earlier successful run's summary in **source**.

To preview the production build locally, run `npm run build`, then `npx vite preview --base=/echo/` and open the printed URL under `/echo/`.

### Touch Controls

On a phone, tap the draw pile to deal, draw or pass. Tap a card to raise it, then tap the discard pile to play. Tap the same card again to deselect it, or tap another card to change your choice. With a selection, the first tap on the draw pile cancels it. Hold a face-up card for details. Swipe across a crowded hand to browse it. Sort switches between color and value. Menu lets you restart.

For a Bomb or Sequence, select the lead, then tap the fuel cards or build the run in order. Tap a selected fuel or run card again to remove just that card. Fill any gap before playing a Sequence. Tap the discard pile to confirm, or tap elsewhere outside your hand to cancel. For Shields, tap ✓ to block, × to decline, or ↔ to switch.

For an Echo Bomb, tap one Bomb of each color in your hand, or tap the top discard if it’s a Bomb and then tap one Bomb of each other color in your hand. Once all four are selected, tap the discard pile to fuse them, then tap the hovering Echo Bomb to detonate it.

### Playing a Round

Select **Start** or press **Enter**, then choose **Solo Play** to open setup. Choose **Elimination** or **Quick Game**, one to three opponents, and a personality for each opponent. Select **Start** again to begin, or press **Esc** to close setup. Click the draw pile after the shuffle. In Quick Game, go out to win the single round. In Elimination, the last player with points wins. Playing an Echo Bomb wins either game immediately.

Elimination starts with 100 points by default. Each ordinary round, the winner keeps their points. Other players lose the full value of their hands. Numbers cost their rank, colored actions cost eight, and wilds cost twelve. Everyone at zero points or below is eliminated. The dealer starts in a random seat and moves clockwise among survivors after each round. The opening discard can change who goes first.

The results panel shows scores, deductions and tickets. If carryover is enabled, survivors can privately keep any number of cards up to the limit. The deck is reshuffled and hands below seven are topped up. If you're eliminated, choose **Spectate**, **Skip to Results**, or **Leave Table**. While spectating, use **Show Hands** to toggle visibility.

A round win earns one ticket. The Elimination champion earns five more, including on an Echo Bomb win. Echo saves preferences and the human player's earned tickets in the browser. Match progress lasts until you leave, restart or reload.

Use **Esc** for the pause menu or **R** to request a restart. Press **S** to switch between color-first and value-first sorting. **Help** opens the illustrated Card Guide. Hold **H** over a face-up card and scroll to read longer tips.

Turn on **Slow play speed** in **Menu** for more time to follow CPU turns and watch each card in a Sequence reach the discard pile. Draw animations keep their usual speed. Echo saves your choice in the browser.

- **Opening discard.** In Quick Game, Player 1 usually starts. In Elimination, the next player clockwise from the dealer is due to start. An opening Skip skips that player. Draw Two makes them draw two and lose their turn. They can block either attack with a matching Shield or Echo Shield. Reverse starts with the dealer in the opposite direction. On Standard Echo, the player due to start chooses the starting color. Only these cards and numbers can open a standard round.
- **Playing.** When your edge of the table glows, click a card that matches the active color or the number or symbol on a colored top discard. Wild cards can be played on any color, even if you hold a match. After a wild, use the chosen color. Sequences and Bombs also allow the plays described below.
- **Drawing.** You may click the draw pile even if you have a legal play. If the card you draw is playable, completes an Echo Bomb, or fits a run on the exposed Sequence, you may play it, make another legal play from your hand, or click the draw pile again to pass. Otherwise your turn ends.
- **Draw penalties.** Card effects that require a draw display **DRAW X** with the number of cards available to draw. After the banner, click the draw pile when prompted, even if another player holds the turn. Computer players take penalties automatically. Draw Two, Echo Draw Four, and Draw to Seven skip the defender after the penalty finishes. If a regular draw or Hand Refresh trips a Trap, the Trap extras are a separate penalty. They cannot lead the follow-up play, join a discard-pile run, or complete an Echo Bomb that turn.
- **Refilling the pile.** Draw the remaining cards first. If more are needed, shuffle all discards except the top card into a new draw pile. If that still falls short, draw what is available.
- **Finishing.** Most legal final cards win as soon as they land and skip their effects. A final Bomb counter resolves the detonation and any responses before checking for a winner. A Bomb played with fuel can still be countered when it empties your hand.

In the debugger, use **Deal hands** or **Deal full deck** to start and **Reset deck** to start over. **Shuffle deck** sets the draw order for the next deal. Scroll the game log to review actions and their durations. **Undo last action** and **Redo last action** pause automatic play. Taking a new action after Undo clears the redo history.

### Computer opponents

Choose a personality for each opponent or select **Random**. Each Random seat gets an independent pick at the start of the match. Restart keeps the lineup. New Game rolls again. The standings show each opponent’s seat and personality.

| Personality       | How it plays                                                                                                                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ethical (default) | Favors Bombs and Sequences, then colored cards, then wilds.                                                                                                                                 |
| Dumb              | Avoids wins, refuses Shields, and keeps costly cards.                                                                                                                                       |
| Strategist        | Tracks public discards and passes, estimates opponents’ replies, and plans two turns ahead. It saves Shields and weighs the penalty for cards left in hand.                                 |
| Demolition Expert | Knows every Bomb’s location. It draws for missing colors, offers duplicates to provoke counters, and aims for Echo Bomb victories. It avoids ordinary finishes in Quick Game and heads-up Elimination. |
| Bully             | Prioritizes draw attacks and Skips, using Power Surge to set up a bigger attack.                                                                                                            |
| Collector         | Saves numbers and Mimics for longer runs. Plays shorter runs under elimination pressure or when another player has two cards or fewer.                                                      |

When both copies of a needed Bomb color are discarded, Demolition Expert favors recycling the discard pile if at most 37% of the deck remains in stock. With more stock and at least three players in Elimination, it can pursue a round win or save distinct Bombs for carryover. It favors carryover when it can keep at least two colors and survive their point cost. Holding three colors or facing elimination from the Bombs alone makes a refill more attractive. As opponents approach a finish, it prioritizes defense and shedding points.

After 300 computer actions in one round, Dumb starts playing ordinary moves like Ethical. If a required color is missing from the draw pile, Demolition Expert becomes willing to exchange its collection or offer a single Bomb color. It resumes collecting as soon as the pile contains every missing color. The normal rules still apply if the only legal play empties its hand.

In the debugger, **Player personalities** lets you automate any seat, including Player 1. Turn off automatic play and use **Step opponent action** to inspect one decision at a time. Settings apply to the next decision and persist when you reset the table.

Computer players use their own cards and public table information. Showing all hands in the tester gives the same decisions as hiding them. Undo and redo restore the color observations along with the table.

### Command-line studies

Run `npm run study:echo-bomb` to measure Echo Bomb availability across full Elimination matches. It compares Demolition Expert and a second Strategist in the same seat alongside Ethical, Collector, and Strategist. Pass `-- <game count> <seed>` to change the sample size per lineup and the shuffle seed.

Run `npm run study:personalities` to compare all 15 four-player lineups over 1,000 matches each. The first argument sets games per lineup and the second sets carryover, e.g. `npm run study:personalities -- 1000 2` or `npm run study:personalities -- 1000 all`. Append four personality IDs to study a specific table. See the [personality study](PERSONALITY_STUDY.md) for results and methodology.

Run `node scripts/study-demolition-duels.mjs 1000 elimination` or substitute `quick` to compare two Demolition Experts with and without the 300-action rule. The study stops each duel after 500 completed turns.

### Standard deck

| Card           |      Per color | Wild copies |   Total |
| -------------- | -------------: | ----------: | ------: |
| Numbers 0–9    | 20 (2 of each) |           0 |      80 |
| Reverse        |              2 |           0 |       8 |
| Skip           |              2 |           0 |       8 |
| Draw Two       |              2 |           0 |       8 |
| Bomb           |              2 |           0 |       8 |
| Color Sequence |              2 |           0 |       8 |
| Echo (colored) |              2 |           0 |       8 |
| Mimic          |              2 |           0 |       8 |
| Power Surge    |              2 |           0 |       8 |
| Shield         |              2 |           0 |       8 |
| Standard Echo  |              0 |           2 |       2 |
| Echo Draw Four |              0 |           4 |       4 |
| Echo Sequence  |              0 |           4 |       4 |
| Echo Battle    |              0 |           4 |       4 |
| Hand Refresh   |              0 |           4 |       4 |
| Draw to Seven  |              0 |           2 |       2 |
| Trap           |              0 |           4 |       4 |
| Echo Shield    |              0 |           2 |       2 |
| **Total**      |         **38** |      **26** | **178** |

### Card rules

#### Numbers and turn cards

| Card           | Effect                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Number (0–9)   | Match its color or rank, including the rank shown on a Mimic. Numbers score at face value in Battle, form Sequence runs, and fuel Bombs of their color.         |
| Reverse        | Reverse play direction. With two players or an active Power Surge, take one extra turn. The opponent who is next in the new direction can block the extra turn. |
| Skip           | Skip the next player. A boosted Skip can skip up to every opponent. The first defender to block takes the turn and ends the chain. Earlier skips stand.         |
| Draw Two       | The next player draws two and loses their turn.                                                                                                                 |
| Standard Echo  | Choose the active color. Play passes to the next player.                                                                                                        |
| Echo Draw Four | Choose the active color. The next player draws four and loses their turn.                                                                                       |

#### Sequences

A run is at least two consecutive ranks in ascending or descending order. Runs stop at 0 or 9. Each Mimic fills one rank. The last card sets the color and rank to match next. If a final Mimic could show several ranks, choose one.

A run covering every rank from 0 to 9 in either direction displays **FULL SEQUENCE**. Every other player still in the round draws four cards in turn order. The draws resolve before the next turn or before scoring if the run empties your hand. If you go out in Elimination and the cards opponents already hold would eliminate all of them, skip the draws.

| Where you start           | Color Sequence                                                                                                             | Echo Sequence                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **From your hand**        | Play on its color or on any exposed Sequence. Only the **first** card of your run must match the Sequence’s printed color. | Play on any discard. The run can mix colors from the start.                         |
| **From the discard pile** | The **first** number or Mimic must match the Sequence’s printed color. The rest of the run can use any colors.             | Use any mix of colors, regardless of the color chosen when the Sequence was played. |

From your hand, click the Sequence, select cards in run order, then click the discard pile. To play the Sequence alone, confirm with no companions. A solo Color Sequence sets its printed color and plays immediately if you have no legal run. A solo Echo Sequence lets you choose the color.

To use a Sequence already on top of the pile, click **that discard**, select a run from your hand, then **click the same discard again**. Click a selected companion to remove it and everything after it, or press **Esc** to cancel. Selected cards keep their stacking order in your hand.

#### Bombs

- **Arming.** Play a Bomb on its color. Select one to three fuel cards of its color or any wilds, then click the discard pile. Fuel goes underneath without triggering its effects. Click selected fuel to remove it or press **Esc** to cancel.
- **Countering.** While the Bomb stays on top, any single Bomb can counter it without fuel. The previous bomber draws two cards per fuel card, or two for an unfueled Bomb. Intervening draws and passes leave the target unchanged. The countering Bomb can itself be countered. If the previous bomber blocks, their Shield covers the Bomb and ends the chain.
- **Finishing.** If you empty your hand by arming a Bomb with fuel, you win unless the next player counters. They may click the draw pile to concede. A last-card counter settles the detonation, eligible Shields and any Power Surge or Trap draws before checking for victory. If you counter your own Bomb, you draw the penalty.
- **Echo Bomb.** On your turn, select one Bomb of each color from your hand. If the top discard is a Bomb, you can select it as one of the four and select one Bomb of each other color from your hand. Once all four are selected, click the discard pile to fuse them, then click the hovering Echo Bomb to detonate it. Your remaining cards discard without taking effect and you win the game immediately. In Elimination, all players keep their current points. The combo needs no match or fuel and opponents cannot block or counter it. A forced draw or an opponent’s final Bomb prevents this play. To make a normal counter when an Echo Bomb is available, select just one Bomb from your hand and click the discard pile.

#### Replays and hand effects

- **Echo (colored).** Replay the most recent eligible action in the discard pile, including an action discarded as Bomb fuel. Skip numbers, Mimics, colored Echoes, and Bombs. Move the original action to the top and apply its normal rules, including blocks and boosts. If you replay a Sequence and have a legal run, you can play it this turn or click the draw pile to pass. Choose any required color after the reveal, or after seeing your new hand for Hand Refresh. With no eligible action, the colored Echo stays on top.
- **Mimic.** On its printed color, choose a rank from 0 to 9. On another color, copy the rank of an exposed number or numbered Mimic. Its printed color and new rank set the next match. It can fill a rank in a Sequence and scores zero in Battle. Recycling clears its rank.
- **Echo Battle.** Choose a color and challenge the next player. They may block before the totals are shown. Otherwise, add up the ordinary numbers left in each hand. The lower total draws four. A tie draws nothing. The defender keeps their regular turn.
- **Hand Refresh.** Put the rest of your hand at the bottom of the discard pile and automatically draw the same number. Choose a color after seeing your new hand.
- **Draw to Seven.** Choose a color. The next player draws the number of cards missing from seven and loses their turn. Power Surge multiplies that number. For example, a player holding four cards draws six with a ×2 Surge. At seven or more cards, they draw zero and still lose their turn. A block cancels both effects.

#### Shields, Trap, and Power Surge

- **Blocking.** A Shield can block Skip, a Reverse that grants another turn, Draw Two, Echo Draw Four, Draw to Seven, Echo Battle, or a Bomb detonation. The Shield becomes the top discard and sends the draw penalty to the attacker, including any Power Surge boost and subject to draw limits. If the penalty stays with the attacker, the defender recovers any turn the attack would skip. If the blocked effect did not require the defender to draw, the attacker draws one. Opening attacks have no attacker. Check for a winner after the Shield chain and any forced draws resolve.
- **Countering a block.** Play a Shield of any color or an Echo Shield to send the draw penalty back. Players can keep countering until one takes the draw. If the penalty returns to the original defender, the original attack’s turn order applies.
- **Shield color.** For the initial block, a colored Shield must match the attacking card’s color, the color chosen for a wild attack, or the **countering** Bomb’s color. On your own turn, play it on its color or any colored Shield. Echo Shield plays or blocks on any color and lets its owner choose the new active color. On a block, the **defender chooses after the Shield lands**.
- **Blocking with a colored Echo.** The Echo must match the attack color. Look past the incoming attack and apply the usual replay rules to the earlier discards. If the replay finds a matching Shield or an Echo Shield, play the Echo as a block and move that Shield to the top.
- **Block controls.** Click **✓** on the raised Shield to block, **×** to take the effect, or **↔** to switch between eligible Shields. For Skip and a Reverse that grants another turn, respond before the next card is played. Other attacks wait for your choice. A successful block displays **BLOCKED**, or **DEFUSED** for a Bomb detonation. A Shield counter displays **COUNTERED**.
- **Trap.** Choose a color to start or reset the countdown to five and display **TRAP SET**. Each draw counts once regardless of size, including a Hand Refresh exchange or the attacker’s draw after a block. On the fifth draw, **TRIPPED** appears. A matching Shield or an Echo Shield drawn in that batch can block the three extra cards. Blocking after a voluntary draw ends your turn. At one, playing either Shield on your turn (including via a colored Echo) defuses the Trap.
- **Power Surge.** Start at ×2. Each additional Surge doubles the current multiplier and restarts its duration. Any player can spend it on the next Skip, Reverse, Draw Two, Echo Draw Four, Draw to Seven, Bomb detonation, Battle loss, or triggered Trap. Reverse spends the boost to grant one extra turn, even with a stacked Surge. Blocking a boosted attack spends the boost. A Battle tie preserves it. If a penalty already used the boost, any Trap extras from that draw stay at three. An unused boost lasts through the latest Surge player’s next turn and the turn immediately after it.
