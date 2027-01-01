# TODO

### Gameplay

- [ ] Come up with more special Echo cards and their effects

- [x] Perform a study to see if making it so you don't have to have one of each color but simply 4 of a kind to make the special echo cards instead of 1 of each color. Or having 3 of different colors of the same kind. Create a probabiliy study for the bomb cards with and without the demolition expert to test this.
- [x] Verify the power surge skip and reverse mechanics (I feel like the skip X4 doesn't work right)
- [ ] Remove the shield or echo shield defuse of the trap on the last turn (when the countdown reaches 1) because it is useless If the card is playable then it will "disarm" automatically. Instead, allow for the shield card to "disarm" the trap at any point in the trap's lifecycle
- [x] Add the sequence cards back to the list of action cards the echo card can replay from the discard pile. If a player echo's a sequence card back to the top of the discard pile, they should be able to play a sequence from their hand if it is available to them.
- [x] Let's remove the restriction of exposed sequence cards on top of the discard pile. Instead of the sequence having to be all of the same color, have the behavior be the same as if playing a colored sequence card from the hand. That being, the first number card has to be the same color, but after that, any color card can be played in sequential order either incrementing or decrementing in value.
- [x] Ensure that if a player goes out on a full sequence, the remaining players perform the DRAW 4 before the round concludes. This obviously does not matter if it is the final round in an elimination game.

### CPU Players

- [x] Make the demolition expert smarter when it comes to tracking bomb cards in the discard pile and in the draw pile/player's hands. If the demolition expert konws all of the types of bombs it needs are in the discard pile then it should try to survive to the nextround.
- [x] Just give the demolition expert the locations of all bomb cards at all times (but only the positions of the bomb cards and no other cards). In this manner, it can make better decisions in realtime about whether it wants to extend rounds, draw as many cards as possible, make other players draw cards, end rounds as quick as possible, get rid of its cards, etc. After making changes to its behavior, run another set of game studies that show the difference between the success rate of the demolition expert before and after these changes.
- [x] The demolition expert should not block if it is trying to draw cards. this decision will be based on where it knows the bomb cards to be located at.

### UI

- [x] The number pad for the mimic selection should be centered in the middle of the canvas play area
- [x] The play aread should be centered in the middle of the web page document
- [x] Create a Settings Menu after clicking the initial "Start". It should go under the Solo and Multiplayer buttons but above the "back" button. The settings should have the following options:
  - How to Play (The how to play screen)
  - Player Prefered Name [Save] (THis should replace "Player 1" in solo play, and be the default name onscreen in multiplayer)
  - Sound Effects [On/Off]
  - Solo Slow Play Speed [On/Off]
  - Colorblind Mode [On/Off]
- [x] Add the lifetime ticket reset to the settings menu and remove the ticket reset and colorblind setting from the help menu
- [x] A human-written Help menu.
  - [x] Make it easier to edit the help menu text somehow.
  - [x] Have a higher-end model audit the human-written text to ensure it is accurate to the game rules and logic
  - [x] Move the "Touch Controls" section to a better spot within the How to Play screen. I don't like how it starts with Touch Controls on a touch screen.
- [x] Implement Colorblind mode with the requisite assests marked as such. It should be a toggle in the menu during the game.
- [x] Hand refresh should not reveal the discarded cards to anyone. Just ensure this is the case.
- [x] Remove the "Keep None" button. It is useless.
- [x] Make the "Defuse" for the trap "Disarm" instead.
- [x] Add a "Tap to Play" under the discard pile for touch screens, so when a card is selected, there is an indication that the discard pile must be tapped again. This should obviously apply to both the single player and the multiplayer.
- [x] Add the ability to reset lifetime tickets in the help menu at the bottom withe a confirmation modal. Display lifetime tickets with a small number just above the upper right corner of the canvas instead of the menu screen. Have it only display once entered into the Solo Play menu.
- [ ] There are still visual bugs when clicking the menu during card play. Clicking teh menus should not attempt to stop the animations and instead only block the move of the current player from happening. This is ofourse for solo play again the computer. IT will be different for multipler where the menu shouldn;t block anything.
- [ ] Make a better indicator for whose turn it is
- [x] Add a collapsable and scrollable move log below the player summary table that can be referenced for prior moves made in the game
- [ ] Remove the power surge multiplier from the move log banner
- [ ] When a player wins the game with an echo bomb, the log should read they won the "game" and not just the "round". Techinically, they won the round **and** the game. So both messages should be printed to the log.

### Sound / Audio

- [ ] Ahhh! Sound effects. Need to review / find royalty-free sound effects boards and sites to download.
  - Cards being delt, draw, discarded, etc.
  - Wash shuffle
  - action card sound effects played with the effect messages:
    - Skip
    - Reverse
    - Mimic
    - Sequence
      - decrementing
      - incrementing
    - Bomb Armed
    - Bomb Detonated
    - Shield Block
    - Counter Block
    - Echo Bomb Explosion
  - Round win
  - Game over
  - Menu
    - selection (button or enter)
    - back (esc or button)
    - toggle

### Networking / Multiplayer

- [x] The host of a game should have the ability to end the game in their menu and bring the players back to the lobby.
- [x] The way the draw/deal cards animations work is different in the multiplayer. It use to go into the hand before then sorting. But in the multiplayer it seems to have changed. To going to the appropriate parts of the hand first. I would like this sorting animation implemented for the single player as well if it isnt already. They should reference the same method in the code. Please don't make redundant methods for this.
- [x] Remove the Sort button from the side menu for non-mobile user. Only mobile users should see that option.
- [x] Where the players are placed around the canvas are not correct. If we are from the persepctive of player 1, and player 2 is on the left side of the canvas, then from the perspective of player 2, player 1 should be on the right side of the canvas. Right now it is opposite.
- [x] Lobbies that are in the middle of a match should still be viewable from the list of lobbies. Instead of labeling all of the lobbies as "Open Lobbies" just have a table of lobbies, where there is a status of number of players. If the lobby is full, then it is full and not joinable, if it is in a match it is not joinable.
- [x] After a player wins a round, the "PLAYER X WINS!" effect message should be displayed just like in the single player mode.
- [x] The lobby UI doesn't appear to be centered in the middle of the browser doc. please center it. Similarily, align the table summary with the top of the canvas when it is draw next to it on the left side.
- [x] The mimic animation for the mimic card from the single player doesn't work in the multiplayer. It should be using the same methods as the single player.
- [x] I am not seeing the refresh hand discard and draw animation that exists in the single player for the oppenents

### Testing

- [ ] Need a way of constructing a custom specific hand / top of discard pile in the debugger / tester to test certain combinations of actions more specifically

### Publishing

- [ ] An audit of the npm packages needs to be performed by a highend model with the lastest news and information pertaining to the integrity of said packages
- [ ] Make game hostable on https.primitia.net/echo
- [ ] I would like to start a versioning schema for the game and have it displayed in the lower left corner of the canvas on the main menu.
- [ ] I would liket a releasing methodology for the game (branching/tagging etc.)
