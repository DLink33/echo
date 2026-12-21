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
