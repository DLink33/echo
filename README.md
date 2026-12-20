Card Game for the Regem Ludos Arcade

Start a local server from the project directory.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

- [Game](http://127.0.0.1:8000/) opens the standard four-player game.
- [Deal tester](http://127.0.0.1:8000/deal-tester.html) opens the separate page for experimenting with decks, hand sizes, seating, and card visibility.

In the game, press **Enter** to deal. In the tester, use **Deal hands** or **Deal full deck** to start a deal. Press **R** on either page or use **Reset deck** in the tester to restore the starting pile and empty the hands.

Press **S** on either page to switch your hand between color-first and number-first sorting.

In the tester, use **Shuffle deck** before dealing. The cards wash around the draw pile and return to their shuffled slots. The next deal uses that order.

After dealing, click a card in your hand when your edge of the table glows. The other players play automatically.
