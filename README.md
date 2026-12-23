![ECHO](src/assets/echo-readme-banner.png)

### Card Game for the Regem Ludos Arcade

Start a local server from the project directory.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

- [Game](http://127.0.0.1:8000/) opens the standard four-player game.
- [Game debugger](http://127.0.0.1:8000/deal-tester.html) lets you configure the table, inspect the piles and turn state, and step through opponent actions with automatic play turned off.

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
| Wild | 0 | 4 | 4 |
| Wild Draw Four | 0 | 4 | 4 |
| Wild Sequence | 0 | 1 | 1 |
| Wild Battle | 0 | 2 | 2 |
| Hand Refresh | 0 | 2 | 2 |
| Draw to Seven | 0 | 1 | 1 |
| **Total** | **27** | **14** | **122** |

### Echo cards

If an Echo card would be the opening discard, it goes back into the deck and another card opens play.

- **Wild Sequence (1)** plays on any discard with at least two consecutive number cards from your hand, in either direction and across any colors. Click the numbers in order. The last number sets the next match.
- **Color Sequence (4, one per color)** can be played alone when its color is active, even as your last card. If you have two or more consecutive numbers of that color, choose **Play alone** or add the numbers in ascending or descending order. The last number sets the next match.
- **Bomb (4, one per color)** matches by color or symbol and takes one to three other cards of its color or Wilds. The Bomb goes on top and the other cards have no effect. While that Bomb stays on top, another player can counter it with a Bomb of any color by itself. The original bomber draws six, even if players passed in between. A counter ends the exchange. If you emptied your hand with a Bomb, you win unless the next player counters, in which case they win instead. A player offered that final counter can click the draw pile to let your win stand.
- **Wild Battle (2)** compares the sum of the number cards remaining in your hand with the next player's. The lower total draws four and ties draw nothing. The next player keeps their turn.
- **Hand Refresh (2)** returns the rest of your hand to the bottom of the draw pile, then draws the same number of cards. If you play it as your last card, draw one card and pass the turn.
- **Draw to Seven (1)** makes the next player draw until they have seven cards, then take their normal turn. Players already holding seven or more draw nothing.

Wild Battle, Hand Refresh, and Draw to Seven let you choose the active color. Battle resolves before the game checks for a win.
