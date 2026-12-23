![ECHO](src/assets/echo-readme-banner.png)

### Card Game for the Regem Ludos Arcade

Start a local server from the project directory.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

- [Game](http://127.0.0.1:8000/) opens the standard four-player game.
- [Game debugger](http://127.0.0.1:8000/deal-tester.html) lets you configure the table, inspect the piles and turn state, and step through opponent actions with automatic play turned off.
- [Balance Lab](http://127.0.0.1:8000/balance-lab.html) runs reproducible, adjustable bot simulations using the same game rules.

Scroll up in the game log below the board to see earlier actions in the current round. Each entry shows how long the action took, including animations and choices made during it. Use **Undo last action** and **Redo last action** to move backward and forward through plays, draws, and passes. Both pause automatic opponent turns so you can inspect the restored table. Playing a new action after Undo clears the redo history.

In the game, press **Enter** to deal. In the tester, use **Deal hands** or **Deal full deck** to start a deal. Press **R** on either page or use **Reset deck** in the tester to restore the starting pile and empty the hands.

On a standard deal, Player 1 usually starts. An opening Skip skips that player, Reverse starts with the dealer in the opposite direction, and Draw Two makes Player 1 draw two and lose their turn. Player 1 can block an opening Skip or Draw Two with a matching Shield. For an opening Echo, Player 1 chooses the starting color. An opening Echo Draw Four is shuffled back into the draw pile and replaced.

Press **S** on either page to switch your hand between color-first and value-first sorting. In value-first sorting, all Echo cards rank above colored cards.

Hold **H** while hovering over any face-up card to see its name and how to play it.

In the tester, use **Shuffle deck** before dealing. The cards wash around the draw pile and return to their shuffled slots. The next deal uses that order.

After dealing, click a matching card in your hand when your edge of the table glows. You can click the draw pile to draw one card even if you already have a match. If the drawn card is playable, it lifts above your hand. Play it or a matching card you already held, or click the draw pile again to pass. If the card is unplayable or you drew a penalty, your turn ends automatically. The other players play and draw automatically in the main game.

### Computer opponents

In the main game, **Opponent difficulty** applies to all three computer players. In the tester, **Player difficulty** sets each seat independently. Player 1 defaults to Human and can also use any computer level. Turn off automatic play and use **Step opponent action** to inspect one decision at a time, including a computer-controlled Player 1. Changes apply to the next decision and carry over when you reset the table.

| Level          | How it plays                                                                                                                                                                                                                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dumb           | Tries to lose. It picks the least favorable play it evaluates, breaks up useful combinations, declines Shields, and can pass up a win or concede a final Bomb.                                                                                                                                                                                                        |
| Easy (default) | Uses the original priority order. It counters a Bomb first, then prefers a Sequence or Bomb, a colored card, and finally a Echo.                                                                                                                                                                                                                                      |
| Medium         | Looks for a finish, compares legal plays and their companions, saves useful actions, and keeps numbers that could form a Sequence. It pressures opponents with short hands and estimates Battle outcomes from number totals and public hand sizes.                                                                                                                    |
| Hard           | Adds card counting, estimates the chance of a Bomb counter or matching Shield, and learns which colors opponents have passed on. It projects up to two future turns of its own and can draw or pass when playing would be worse. In a duel, it looks for a finish after Skip, Reverse, or a draw penalty and can call a Echo Draw Four color to set up its last card. |

Computer players use their own cards and public table information. Showing all hands in the tester gives the same decisions as hiding them. Undo and redo restore the color observations along with the table.

### Balance Lab

Open **Balance Lab** from the game debugger. Pick a seed, number of deals, starting hand size, and two to four computer players. Edit copies per color, wild copies, or rule values, then select **Run simulation**. The draw cap covers the original draw plus any Hot Potato cards it triggers. Hand Refresh exchanges are exempt. A round that reaches the turn limit or cannot proceed is recorded without a winner.

- **Compare decks or rules.** Run the first configuration and select **Pin as baseline**. Keep the seed and deal count, change the settings you want to test, and run again. Shared cards retain their relative shuffle order. Changing counts can still change which cards land in each hand.
- **Compare players and seats.** Turn on seat rotation to replay each deal once per seat assignment. The same bot profiles rotate through the table and the opening shuffle stays fixed. The number of rounds equals deals times seats.
- **Test opening combinations.** Reserve cards for Seat 1 under **Fixed opening hand** using the keys in the deck table. For example, enter `echo-sequence, mimic:red`. Keep the same seed when comparing with a different opening. Remaining cards fill the table in shuffle order, so changing reserved cards can shift other hands.
- **Inspect and share results.** Reports include turn lengths, legal play options, Sequence runs, card use, opening win rates, and recovery after penalties. Download a JSON report or per-round CSV. To inspect an outlier, replay its deal and rotation in the lab and read the turn log. Download or import setup JSON to reuse a configuration.

The page opens idle. Simulations run locally in a browser worker, and the lab records bot play. Use live sessions to study how the game feels to human players.

### Standard deck

| Card           |             Per color | Echo copies |   Total |
| -------------- | --------------------: | ----------: | ------: |
| Numbers 0–9    |        20 (2 of each) |           0 |      80 |
| Reverse        |                     2 |           0 |       8 |
| Skip           |                     2 |           0 |       8 |
| Draw Two       |                     2 |           0 |       8 |
| Bomb           |                     2 |           0 |       8 |
| Color Sequence |                     2 |           0 |       8 |
| Echo           |                     2 |           0 |       8 |
| Mimic          |                     2 |           0 |       8 |
| Power Surge    |                     2 |           0 |       8 |
| Shield         |                     2 |           0 |       8 |
| Standard Echo  |                     0 |           2 |       2 |
| Echo Draw Four |                     0 |           4 |       4 |
| Echo Sequence  |                     0 |           4 |       4 |
| Echo Battle    |                     0 |           4 |       4 |
| Hand Refresh   |                     0 |           4 |       4 |
| Draw to Seven  |                     0 |           2 |       2 |
| Hot Potato     |                     0 |           4 |       4 |
| Echo Shield    |                     0 |           2 |       2 |
| **Total**      |                **38** |      **26** | **178** |

### Echo cards

If an Echo card would be the opening discard, it goes back into the deck and another card opens play.

When building a Bomb or Sequence play, selected cards lift above your hand. Click a selected Bomb fuel card again to remove it. In a Sequence, clicking a selected companion removes it and any cards selected after it. Click the lead card again or press **Esc** to cancel the selection.

- **Echo Sequence (4)** plays on any discard. Click the Sequence and then the discard pile to play it alone and choose the active color. To play a run, first select at least two consecutive number cards in either direction and in any mix of colors. Click the discard pile to confirm. The last card sets the color and number to match next.
- **Color Sequence (8, two per color)** can be played when its color is active or when a Color Sequence or Echo Sequence is the top discard. If you build a run, the first number card or Mimic must match the Sequence’s printed color. The rest can be any color as long as the values are consecutive and keep going up or down. Click the discard pile to confirm a run of at least two cards or to play the Sequence alone. With no run available, clicking the Sequence plays it immediately. A solo play sets the active color to the Sequence’s printed color. The last card in a run sets the next color and number to match.
- **Bomb (8, two per color)** matches by color or symbol. Click the Bomb, select one to three cards of its color or Echos in your hand, then click the discard pile to confirm. The Bomb goes on top and the other cards have no effect. You can play any Bomb by itself on top of another Bomb. The player who placed the previous Bomb draws two cards for each fuel card they used, even if players passed in between. A Bomb played by itself costs two cards if countered. The new Bomb can be countered while it stays on top, so each detonation targets the player who placed the Bomb directly beneath it. If you empty your hand with a Bomb, the next player can counter to make you draw and keep the round going. You win if they have no Bomb or click the draw pile to let your win stand.
- **Echo Battle (4)** compares the sum of the number cards remaining in your hand with the next player's. A matching Shield from the challenged player cancels the Battle before either total is revealed. If the Battle goes ahead, both totals appear in front of the players’ hands before the lower total draws four. Ties draw nothing. The challenged player keeps their regular turn.
- **Hand Refresh (4)** returns the rest of your hand to the bottom of the draw pile, then draws the same number of cards. If you play it as your last card, draw one. Choose the active color after seeing your new hand, then play passes to the next player.
- **Draw to Seven (2)** makes the next player draw until they have seven cards and skips their turn. Players already holding seven or more still lose their turn. A matching Shield blocks both effects and restores the defender’s turn.

- **Echo (8, two per color)** replays the most recent eligible action still in the discard pile. It searches past number cards, Echoes, Bombs, and both kinds of Sequence. Clicking Echo commits the play. The original action moves to the top, and you choose a color if it is a Echo that needs one. A copied Mimic restores its number, or becomes zero if it was discarded as fuel. A copied Shield can defuse Hot Potato at one. With no eligible action, play continues on Echo’s color.
- **Mimic (8, two per color)** represents a number from 0 to 9 in its printed color. Pick a number when its color is active, or match a number already on top. When played as a number, Mimic transforms into that numbered face. It returns to its original face when recycled into the draw pile. It can fill a position in either kind of Sequence, counts as zero in Echo Battle, and can fuel a Bomb of its color.
- **Hot Potato (4)** starts a public countdown at five. Each draw from the pile counts once, whether you draw voluntarily or a card effect makes you draw. Drawing several cards together counts once. The fifth draw makes that player take three extra cards. A Power Surge still active at detonation multiplies the extra cards and is spent. Play Shield on your turn at one to defuse Hot Potato, or play another Hot Potato to reset the countdown to five.
- **Power Surge (8, two per color)** starts at ×2 and boosts the next eligible effect. Any Power Surge played while the boost is active doubles it, even if other cards were played in between. Each new Surge refreshes the duration. If unused, the boost lasts through the latest Surge player’s next turn and the turn immediately after it. The active multiplier appears beside the discard pile. Skip can skip up to that many other players. Draw Two, Echo Draw Four, Bomb detonation, Echo Battle, and Hot Potato detonation multiply their draw penalties by the boost. Echo uses the same multiplier rules as the action it copies.
- **Shield (8, two per color)** can be discarded when its color is active or played in response to a matching attack. It blocks Draw Two, Echo Draw Four, Skip, the skip from a two-player Reverse, Draw to Seven, Echo Battle, and the draw penalty from a Bomb detonation. When Skip or Reverse would cost you a turn, an eligible Shield rises from your hand. Choose the green check to take your turn with the Shield or the red X to accept the skip. If both Shield types qualify, you can switch between them. A blocked Reverse still changes direction. When you block another player’s action, that player draws one card, which counts toward Hot Potato. Match the color chosen for Echo attacks or the countering Bomb’s color for a detonation. Playing your last Shield in defense wins the round.
- **Echo Shield (2)** blocks the same attacks in any color. When you block, the attack’s color stays active and the attacker draws one card. You can also play Echo Shield on any discard and choose the active color, including when you use it to defuse Hot Potato at one.

Echo Battle, Hand Refresh, Draw to Seven, and Hot Potato let you choose the active color. Battle resolves before the game checks for a win.
