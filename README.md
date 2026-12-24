![ECHO](src/assets/echo-readme-banner.png)

### Card Game for the Regem Ludos Arcade

Start a local server from the project directory.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

- [Game](http://127.0.0.1:8000/) opens the standard four-player game.
- [Game debugger](http://127.0.0.1:8000/deal-tester.html) lets you configure the table, inspect the piles and turn state, and step through opponent actions with automatic play turned off.
- [Echo Bomb demo](http://127.0.0.1:8000/deal-tester.html?demo=echo-bomb) deals all four Bomb colors plus a 2, Echo Draw Four, and Hand Refresh. Click one Bomb of each color, then click the discard pile. When the four Bombs fuse in a flash, click the hovering **Echo Bomb** to release it and watch the finish. Use **Undo last action** to replay the finish or **Reset deck** to return to your regular tester settings.
- [Balance Lab](http://127.0.0.1:8000/balance-lab.html) runs reproducible, adjustable bot simulations using the same game rules.

Scroll up in the game log below the board to see earlier actions in the current round. Each entry shows how long the action took, including animations and choices made during it. Use **Undo last action** and **Redo last action** to move backward and forward through plays, draws, and passes. Both pause automatic opponent turns so you can inspect the restored table. Playing a new action after Undo clears the redo history.

In the game, press **Enter** to deal. In the tester, use **Deal hands** or **Deal full deck** to start a deal. Press **R** on either page or use **Reset deck** in the tester to restore the starting pile and empty the hands.

On a standard deal, Player 1 usually starts. An opening Skip skips that player, Reverse starts with the dealer in the opposite direction, and Draw Two makes Player 1 draw two and lose their turn. Player 1 can block an opening Skip or Draw Two with a matching Shield. For an opening Echo, Player 1 chooses the starting color. An opening Echo Draw Four is shuffled back into the draw pile and replaced.

Press **S** on either page to switch your hand between color-first and value-first sorting. In value-first sorting, all Echo cards rank above colored cards.

Hold **H** while hovering over any face-up card to see its name and rules. If a tooltip is taller than the window, keep hovering and scroll to read the rest.

In the tester, use **Shuffle deck** before dealing. The cards wash around the draw pile and return to their shuffled slots. The next deal uses that order.

After dealing, click a matching card in your hand when your edge of the table glows. You can click the draw pile to draw one card even if you already have a match. If the drawn card is playable, it lifts above your hand. Play it or a matching card you already held, or click the draw pile again to pass. If the card you drew is unplayable, your turn ends even if you already held a legal play. After a penalty draw, play also advances automatically. Cards added by a Hot Potato detonation cannot lead the follow-up play after your voluntary draw. The other players play and draw automatically in the main game.

### Computer opponents

In the main game, **Opponent difficulty** applies to all three computer players. In the tester, **Player difficulty** sets each seat independently. Player 1 defaults to Human and can also use any computer level. Turn off automatic play and use **Step opponent action** to inspect one decision at a time, including a computer-controlled Player 1. Changes apply to the next decision and carry over when you reset the table.

| Level          | How it plays                                                                                                                                                                                                                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dumb           | Tries to lose. It picks the least favorable play it evaluates, breaks up useful combinations, declines Shields, and can pass up a win or concede a final Bomb.                                                                                                                                                                                                        |
| Easy (default) | Uses the original priority order. It counters a Bomb first, then prefers a Sequence or Bomb, a colored card, and finally an Echo.                                                                                                                                                                                                                                      |
| Medium         | Looks for a finish, compares legal plays and their companions, saves useful actions, and keeps numbers that could form a Sequence. It pressures opponents with short hands and estimates Battle outcomes from number totals and public hand sizes.                                                                                                                    |
| Hard           | Adds card counting, estimates the chance of a Bomb counter or matching Shield, and learns which colors opponents have passed on. It projects up to two future turns of its own and can draw or pass when playing would be worse. In a duel, it looks for a finish after Skip, Reverse, or a draw penalty and can call an Echo Draw Four color to set up its last card. |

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

### Card rules

#### Matching, opening, and finishing

A colored card normally matches the active color or the number or symbol of a colored top discard. After a wild card, use the chosen color. A numbered Mimic can be matched by its displayed rank. Color Sequence, Shield, and Bomb have additional play rules below. Wild cards can be played even when you already hold a match.

The opening discard can be a number, Reverse, Skip, Draw Two, or Standard Echo. If another card is drawn to open, the game shuffles it back into the draw pile and finds an eligible opener. When the draw pile runs short, draw its remaining cards first, then shuffle the discards under the top card into a new draw pile. If there are still too few cards, draw what is available.

You usually win as soon as you play your last card. A final Skip, Reverse, Draw Two, or Echo Draw Four ends the round without delivering a skip or draw penalty, including when Echo replays one of those effects. Bomb, Echo Battle, Hand Refresh, Draw to Seven, and effects Echo copies can delay or prevent a win as described below.

#### Standard cards

- **Numbers 0–9.** Match the active color or the displayed number. Numbers count at face value in Echo Battle. They can form Sequence runs or fuel a Bomb of the same color.
- **Reverse.** Flip play direction. In a duel, you take another turn unless the opponent blocks the skip with a Shield. A block gives them the turn while direction still flips. An opening Reverse starts with the dealer in the opposite direction. Power Surge does not boost Reverse.
- **Skip.** The next player loses their turn. Power Surge can skip multiple opponents, up to everyone else at the table. The first of those players to block with a Shield gets the turn and stops the chain. Earlier skips still count. An opening Skip targets Player 1.
- **Draw Two.** The next player draws two and loses their turn. Power Surge multiplies the draw. A block cancels the draw and restores the defender’s turn. An opening Draw Two targets Player 1.
- **Standard Echo.** Play on any discard, choose the active color, and pass play to the next player. If it opens the round, Player 1 chooses the starting color.
- **Echo Draw Four.** Play on any discard and choose the active color. The next player draws four and loses their turn. Power Surge multiplies the draw. A colored Shield must match the chosen color. A block cancels both effects and restores the defender’s turn.

#### Sequences and Bombs

When building a combo, selected cards lift above your hand. Click the lead card again or press **Esc** to cancel. For a Sequence, clicking a selected companion removes it and every card selected after it. For a Bomb, clicking selected fuel removes just that card.

- **Color Sequence.** Play when its color is active or when either kind of Sequence is the actual top discard. If the previous Sequence ended in a run, its last card is on top. If you have no legal run, clicking the Sequence plays it immediately. Otherwise, choose a run or click the discard pile with no companions to play alone. A solo play sets the active color to the Sequence’s printed color.
- **Echo Sequence.** Play on any discard. Click the discard pile without selecting companions to play alone and choose a color, or build a run in any mix of colors from the first card onward.
- **Building a run.** Select at least two consecutive ranks in one direction, with no wrap between 9 and 0. For a Color Sequence, the first card must be a number or Mimic of the Sequence’s printed color. Every later card can be any color. Mimics can fill missing ranks. After clicking the discard pile to confirm, the last card sets both the color and rank to match next. A final Mimic may prompt for its rank if several values fit.
- **Bomb.** Match its color or symbol. Select one to three cards of its printed color or wild cards as fuel and click the discard pile. The fuel goes underneath the Bomb without performing its actions.
- **Countering a Bomb.** Any Bomb can be played alone on a Bomb still on top. The player who placed the previous Bomb draws two cards per fuel card they used, or two if they used no fuel. A draw or pass does not move the target to a different player. Each new Bomb can be countered in the same way. Power Surge multiplies the detonation draw.
- **Blocking or finishing on a Bomb.** The original bomber can block the detonation with a Shield matching the countering Bomb’s color or with Echo Shield. The Shield covers the Bomb and ends the chain. The countering player then draws one. If a Bomb empties your hand, the next player can counter to keep the round going. You win if they have no Bomb or click the draw pile to let your Bomb stand.
- **Echo Bomb.** Hold a red, blue, green, and yellow Bomb at the same time. On your turn, click one Bomb of each color in any order. Click a selected Bomb to take it back or press Esc to clear the selection. Once all four are raised, click the discard pile to fuse them. Click the hovering **Echo Bomb** to release it. Your remaining cards discard one at a time without firing their effects, then the Echo Bomb slams into the pile and a four-color shockwave ends the round. You win even if the four Bombs were your whole hand. The combo needs no match or fuel and cannot be blocked or countered. You cannot use it to avoid a forced draw or respond to an opponent’s final Bomb. If your voluntary draw supplies the missing Bomb color, you can play it that turn.

#### Replays and hand effects

- **Echo (colored).** Match its color or symbol and click to commit. Search backward through the discard pile, including cards discarded as Bomb fuel. Pass over numbers, colored Echo cards, Bombs, and both Sequences. Standard Echo and Echo Shield can be copied. The original eligible card moves to the top and stays there. It sets the active match and follows its regular rules, including Shields, Power Surge, and finishing. For a replay that needs a color, choose it after the animation, or after seeing the new hand if the replay is Hand Refresh. A copied Shield can defuse Hot Potato at one. A copied Mimic restores its previous rank, or uses zero if it was discarded as fuel. If there is no eligible action, the colored Echo stays on top and play continues on its color.
- **Mimic.** When its printed color is active, choose any number from 0 to 9. On another color, it can match only a number or numbered Mimic on top and copies that rank. Its own color and chosen rank are the next match. It can fill a missing Sequence rank, counts as zero in Echo Battle, and can fuel a Bomb of its color. A Mimic returns to its original face when recycled.
- **Echo Battle.** Choose the active color and challenge the next player. They can block before the totals are revealed. Otherwise, compare the sum of ordinary number cards remaining in both hands. Mimics and actions are worth zero. The lower total draws four, multiplied by Power Surge. A tie draws nothing and leaves the boost available. The challenged player keeps their regular turn. The Battle resolves before a win is checked, so playing it as your last card leaves you with zero points and can make you draw.
- **Hand Refresh.** Return the rest of your hand to the bottom of the draw pile, then draw the same number. If it was your last card, draw one and stay in the round. Choose the active color after seeing your new hand, then pass play to the next player. The draw counts once toward Hot Potato.
- **Draw to Seven.** Choose the active color. The next player draws until they hold seven cards, then loses their turn. Players holding seven or more still lose their turn. A block cancels the draw and skip, gives the defender the turn, and makes the attacker draw one, including if it was their last card. Power Surge does not change the target of seven or get spent by this effect. The draw can still trigger Hot Potato.

#### Hot Potato, Power Surge, and Shields

- **Hot Potato.** Choose the active color and start or reset the countdown to five. A voluntary draw, forced draw, Hand Refresh exchange, or Shield retaliation counts once if cards are drawn. Discarding and passing do not advance the count. On the fifth draw, the player takes three extra cards on top of the original draw. An active Power Surge multiplies the extra cards and is spent. If the original draw penalty already used the boost, the extras are three. Play a Shield on your own turn at one to defuse Hot Potato, or play another Hot Potato to reset the count.
- **Power Surge.** Start at ×2. Another Surge while one is active doubles the multiplier and refreshes the duration, even if other cards intervened. Any player can use it. The boost lasts through the latest Surge player’s next turn and the turn immediately after it. It boosts the next Skip, Draw Two, Echo Draw Four, Bomb detonation, Echo Battle, or Hot Potato detonation. Echo uses the rule of the action it replays. A blocked eligible effect still spends the boost. An unblocked Battle tie leaves it active, as do Reverse, Draw to Seven, and ordinary draws that do not detonate Hot Potato.
- **Shield.** On your turn, match the active color or play on any colored Shield. To block Skip, a two-player Reverse skip, Draw Two, Echo Draw Four, Draw to Seven, Echo Battle, or a Bomb detonation, match the attack color, the color chosen for a wild attack, or the countering Bomb’s color. A successful block puts your Shield on top, cancels the attack, and gives you your turn back if it would have been skipped. The attacker draws one, which counts toward Hot Potato. An opening attack has no attacker to punish. Blocking with your last Shield wins the round.
- **Echo Shield.** Blocks the same attacks in any color. The attack color stays active after the block. On your own turn, play it on any discard and choose a color. Both Shields can defuse Hot Potato when played on your turn at a count of one. Using a Shield to react to an attack does not defuse an active countdown.
- **Choosing to block.** When Skip or a two-player Reverse would skip you, an eligible Shield rises from your hand with a green check and a red X over the card. Click the check to block before the next card is played, or click X to accept the skip. If both Shield types qualify, you can switch between them. Other attacks show a choice to block or take the effect.
