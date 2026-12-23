![ECHO](src/assets/echo-readme-banner.png)

### Card Game for the Regem Ludos Arcade

Start a local server from the project directory.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

- [Game](http://127.0.0.1:8000/) opens the standard four-player game.
- [Game debugger](http://127.0.0.1:8000/deal-tester.html) lets you configure the table, inspect the piles and turn state, and step through opponent actions with automatic play turned off.

Scroll up in the game log below the board to see earlier actions in the current round. Click **Undo last action** to step back through a play, draw, or pass. Undo pauses automatic opponent turns so you can inspect the restored table or step forward manually.

In the game, press **Enter** to deal. In the tester, use **Deal hands** or **Deal full deck** to start a deal. Press **R** on either page or use **Reset deck** in the tester to restore the starting pile and empty the hands.

On a standard deal, Player 1 usually starts. An opening Skip skips that player, Reverse starts with the dealer in the opposite direction, and Draw Two makes Player 1 draw two and lose their turn. For an opening Wild, Player 1 chooses the starting color. An opening Wild Draw Four is shuffled back into the draw pile and replaced.

Press **S** on either page to switch your hand between color-first and number-first sorting.

In the tester, use **Shuffle deck** before dealing. The cards wash around the draw pile and return to their shuffled slots. The next deal uses that order.

After dealing, click a matching card in your hand when your edge of the table glows. You can click the draw pile to draw one card even if you already have a match. If the drawn card is playable, it lifts above your hand. Click it to play, or click the draw pile again to pass. If the card is unplayable or you drew a penalty, your turn ends automatically. The other players play and draw automatically in the main game.

### Standard deck

| Card | Per color | Wild copies | Total |
| --- | ---: | ---: | ---: |
| Number 0 | 1 | 0 | 4 |
| Numbers 1–9 | 18 (2 of each number) | 0 | 72 |
| Reverse | 2 | 0 | 8 |
| Skip | 2 | 0 | 8 |
| Draw Two | 2 | 0 | 8 |
| Bomb | 1 | 0 | 4 |
| Color Sequence | 1 | 0 | 4 |
| Echo | 1 | 0 | 4 |
| Mimic | 1 | 0 | 4 |
| Power Surge | 1 | 0 | 4 |
| Wild | 0 | 4 | 4 |
| Wild Draw Four | 0 | 4 | 4 |
| Wild Sequence | 0 | 1 | 1 |
| Wild Battle | 0 | 2 | 2 |
| Hand Refresh | 0 | 2 | 2 |
| Draw to Seven | 0 | 1 | 1 |
| Hot Potato | 0 | 2 | 2 |
| **Total** | **30** | **16** | **136** |

### Echo cards

If an Echo card would be the opening discard, it goes back into the deck and another card opens play.

- **Wild Sequence (1)** plays on any discard with at least two consecutive number cards from your hand, in either direction and across any colors. Click the numbers in order. The last number sets the next match.
- **Color Sequence (4, one per color)** can be played alone when its color is active, even as your last card. If you have two or more consecutive numbers of that color, choose **Play alone** or add the numbers in ascending or descending order. The last number sets the next match.
- **Bomb (4, one per color)** matches by color or symbol and takes one to three other cards of its color or Wilds. The Bomb goes on top and the other cards have no effect. While that Bomb stays on top, another player can counter it with a Bomb of any color by itself. The original bomber draws six, even if players passed in between. A counter ends the exchange. If you emptied your hand with a Bomb, you win unless the next player counters, in which case they win instead. A player offered that final counter can click the draw pile to let your win stand.
- **Wild Battle (2)** compares the sum of the number cards remaining in your hand with the next player's. The lower total draws four and ties draw nothing. The next player keeps their turn.
- **Hand Refresh (2)** returns the rest of your hand to the bottom of the draw pile, then draws the same number of cards. If you play it as your last card, draw one card and pass the turn.
- **Draw to Seven (1)** makes the next player draw until they have seven cards, then take their normal turn. Players already holding seven or more draw nothing.

- **Echo (4, one per color)** copies the most recent Skip, Reverse, or Draw Two still in the discard pile, including cards discarded under a Bomb. It keeps its printed color. With no eligible action, Echo plays as an ordinary colored discard.
- **Mimic (4, one per color)** represents a number from 0 to 9 in its printed color. Pick a number when its color is active, or match a number already on top. Mimic can fill a position in either kind of Sequence, counts as zero in Wild Battle, and can fuel a Bomb of its color.
- **Hot Potato (2)** starts a public countdown at three. Each subsequent play counts once, including a Sequence or Bomb with companions. Drawing and passing leave the countdown alone. The player who reaches zero draws four before the game checks for a win. A second Hot Potato counts as a play before starting a fresh countdown.
- **Power Surge (4, one per color)** doubles the next eligible effect. Skip skips up to two other players, Draw Two becomes Draw Four, Wild Draw Four becomes Draw Eight, Bomb detonation becomes Draw Twelve, and Wild Battle makes the loser draw eight. Echo can apply the boost to copied Skip and Draw Two effects. The boost expires when it is used or the player who armed it starts their next turn. A new Power Surge replaces the existing boost.

Wild Battle, Hand Refresh, Draw to Seven, and Hot Potato let you choose the active color. Battle resolves before the game checks for a win.
