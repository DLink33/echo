Card Game for the Regem Ludos Arcade

Start a local server from the project directory.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

- [Game](http://127.0.0.1:8000/) opens the standard four-player game.
- [Deal tester](http://127.0.0.1:8000/deal-tester.html) opens the separate page for experimenting with decks, hand sizes, seating, and card visibility.

In the game, press **Enter** to deal and **R** to reset the deck. In the tester, use **Deal hands** or **Deal full deck** to start a deal. **Reset deck** restores the starting pile and empties the hands.

Press **S** on either page to switch your hand between color-first and number-first sorting.
