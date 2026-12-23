Card Game for the Regem Ludos Arcade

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

After dealing, click a matching card in your hand when your edge of the table glows. Click the draw pile if you have no match or owe a draw penalty. If you have a match, you can draw one card to pass your turn. The other players play and draw automatically in the main game.

## Echo cards

The 122-card standard deck includes these Echo cards. If an Echo card would be the opening discard, it goes back into the deck and another card opens play.

- **Wild Sequence (1)** plays on any discard with at least two consecutive number cards from your hand, in either direction and across any colors. Click the numbers in order. The last number sets the next match.
- **Color Sequence (4, one per color)** requires its printed color to be active. Play it with at least two consecutive numbers of that color, in either direction. The last number sets the next match.
- **Bomb (4, one per color)** matches by color or symbol and takes one to three other cards of its color or Wilds. The Bomb goes on top and the other cards have no effect. Before playing or drawing, the next player can play a Bomb of any color by itself to make you draw six. A counter ends the exchange. If you emptied your hand with a Bomb, you win unless the next player counters, in which case they win instead. A player offered that final counter can click the draw pile to let your win stand.
- **Wild Battle (2)** compares the sum of the number cards remaining in your hand with the next player's. The lower total draws four and ties draw nothing. The next player keeps their turn.
- **Hand Refresh (2)** returns the rest of your hand to the bottom of the draw pile, then draws the same number of cards. If you play it as your last card, draw one card and pass the turn.
- **Draw to Seven (1)** makes the next player draw until they have seven cards, then take their normal turn. Players already holding seven or more draw nothing.

Wild Battle, Hand Refresh, and Draw to Seven let you choose the active color. Battle resolves before the game checks for a win.
