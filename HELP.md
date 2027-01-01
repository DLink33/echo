# How to play Echo

## Editing Help

For example, edit the run instructions under **Color Sequence** to update both the guide and the tooltip. Keep card headings and placeholders such as `{{printedColor}}` intact. Add general rules before **Card Guide**. Use headings, paragraphs, bullets, numbered lists, and **bold** for player-facing text. Shared card wording is defined at the bottom of this file.

## Modes

There are two modes to play in Echo.

1. The first is a point-based Elimination mode with multiple rounds.
2. The second is Quick Game, which is played in a single round.

In Solo Play, either mode can be played with up to three computer-controlled opponents. In online multiplayer, human and computer-controlled players can share the same table.

### Elimination

Elimination is the default mode for Echo. It is a round-based game where players start with 100 points by default. That number can be changed before the game starts.

At the end of an ordinary round, each player other than the winner loses points equal to the total value of the cards remaining in their hand.

- Number cards cost their face value (0 through 9 points)
- Colored action cards cost 8 points
- Wild cards cost 12 points

If a player's point total reaches zero or less at the end of a round, they are eliminated from the game.

The player who wins the round keeps their points and earns **one ticket**. If carryover is enabled, surviving players may keep some or all of their remaining cards, depending on the setting. The next deal tops up hands below seven cards. If you carry over three cards, you are dealt four. If you carry over seven or more, you receive no new cards.

The game continues until only one player remains or someone detonates an Echo Bomb. An Echo Bomb wins the match immediately. The Elimination winner earns **five additional tickets**, for a total of **six tickets** when they also win the deciding round. In multiplayer, a win by forfeit earns only the five match tickets.

#### Options

There are several options for an Elimination game that can be configured before game start:

- Number of starting points
- Number of CPU opponents in Solo Play
- Whether to allow card carry over
- Whether to limit how many cards a player can carry over or let them keep their entire hand

### Quick Game

Quick Game is a single round. The first player to discard their entire hand or detonate an Echo Bomb wins the game and earns **one ticket**. There is no point system or card carryover.

## Objective and Game Start

The objective of Echo is to be the first player in the round to discard their entire hand. You can also win the game by detonating an Echo Bomb.

The game starts by shuffling the 178-card deck. In Solo Play, click or tap the draw pile after the shuffle to start dealing. In multiplayer the deal starts automatically. Each player starts the first round with **seven** cards. The remaining cards form the face-down draw pile. An eligible card from the draw pile is turned face up beside it to start the discard pile.

In Quick Game, Player 1 usually goes first. In Elimination, the first dealer is chosen at random. The next surviving player clockwise from the dealer is due to go first, and the dealer moves clockwise among the survivors between rounds.

Only a number, Skip, Draw Two, Reverse, or Standard Echo can open a round. An opening Skip skips the first player, and an opening Draw Two makes them draw two and lose their turn. Either can be blocked with a matching Shield or Echo Shield. An opening Reverse changes direction and who starts. In Elimination, that gives the dealer the first turn. An opening Standard Echo lets the first player choose the active color.

To see just the game board, click or tap the panels button just outside the board’s bottom-left corner, or press **B**. Do the same again to bring back the round summary and move log. Play continues while they're hidden.

## A Turn

On your turn, you can start by doing one of two things.

1. Discard one or more cards from your hand according to the card rules.
2. Draw a card from the draw pile, even if you have a legal play.

**NOTE:** You can choose to draw and end your turn even when you have a legal play. Other players can see that you drew a card. Your reason for drawing stays private.

On your turn, match the active color or the rank or symbol of a colored card on top of the discard pile. To play a card, click the card in your hand you wish to play. If a play requires multiple cards, click the action card first, then the cards you wish to play with it. Finally, click the discard pile to play them all at once. Wild cards can be played on any color.

Click the draw pile to draw. Your turn continues if the card you drew can be played, completes an Echo Bomb, or fits a run on the Sequence showing on the discard pile. You can make any legal play available to you or click the draw pile again to pass. If the card you drew opens none of those plays, your turn ends automatically.

A draw penalty shows a **DRAW X** banner when there are cards to draw. Once it finishes, click the draw pile when prompted, even during another player's turn. Computer players take penalties automatically. The Hand Refresh card exchanges cards automatically.

A matching Shield or Echo Shield can block the attacks listed under those cards in the Card Guide. A Full Sequence's draw penalty bypasses Shields. A regular draw, a penalty draw, or a Hand Refresh can trip a Trap. To block the Trap's extra cards, use a matching Shield or Echo Shield you just drew.

Most legal final cards win without their effects. A final Bomb counter resolves the detonation, any Shield and all draws before victory is checked.

## Touch Controls

On a touchscreen, tap the draw pile to deal in Solo Play. Multiplayer deals automatically. Tap the draw pile to draw or pass during play. Tap a card to select it, then tap the discard pile to play the selected card. Tap the same card again to deselect it, or tap another card to change your selection. With a selection, the first tap on the draw pile cancels it. Hold a face-up card for details. Swipe across a crowded hand to browse it. The Sort button switches between sorting by color and sorting by value. The Menu button launches the menu.

For a Bomb or Sequence, select the lead, then tap the fuel cards or build the run in order. Tap a selected fuel or run card again to remove just that card. Fill any gap before playing a Sequence. Tap the discard pile to confirm, or tap elsewhere outside your hand to cancel. For Shields, tap ✓ to block, × to decline, or ↔ to switch.

For an Echo Bomb, select one Bomb of each color from your hand. If the top discard is a Bomb, you may select it and use one Bomb of each other color from your hand. Once all four are selected, tap the discard pile to fuse them, then tap the hovering Bomb to detonate it.

## Computer Personalities

Choose a personality for each computer opponent. Random picks one at the start of a match and keeps it across rounds.

- **Ethical** favors Bombs and Sequences, saving wilds for later.
- **Dumb** avoids winning, turns down Shields and keeps expensive cards.
- **Strategist** tracks passes and discards, weighs counters and plans several plays ahead.
- **Demolition Expert** knows every Bomb’s location. It may accept a draw penalty to collect a missing color or play a spare Bomb to provoke a counter. In Quick Game and heads-up Elimination it pursues only Echo Bomb victories. With more players it can also win a round when a needed color is stuck in the discard pile.
- **Bully** spends attacks early to make opponents draw or miss turns.
- **Collector** saves numbers and Mimics for long Sequences until someone threatens to go out.

## Card Guide

### Number cards (0–9)

Match {{numberMatch}}. {{numberScore}} and can join a Sequence or fuel {{numberBomb}}.

### Reverse

{{matchAction}}

Reverse play direction. With two players or an active Power Surge, take one extra turn. A Reverse spends the Surge, even when stacked. The opponent who is next in the new direction can block the extra turn.

On a block, direction still reverses, the blocker takes the turn, and you draw one if you do not counter. An opening Reverse starts with the dealer. {{finish}}

### Skip

{{matchAction}}

Skip the next player. Power Surge can skip up to every opponent. The first player to block takes the turn and you draw one. Earlier skips stand.

An opening Skip targets the first player. {{finish}}

### Draw Two

{{matchAction}}

The next player draws two and loses their turn. Power Surge multiplies the draw. {{blockedDraw}}

An opening Draw Two targets the first player. {{finish}}

### Bomb

{{matchAction}}

Select one to three fuel cards of this color or any wilds, then {{click}} the discard pile. Fuel goes under the Bomb without taking effect.

Counter an exposed Bomb with any single Bomb, without fuel. The previous bomber draws two per fuel card, or two for an unfueled Bomb. Power Surge multiplies the draw. A Shield matching the counter’s color or an Echo Shield ends the chain and sends the draw penalty to the countering player.

If arming a Bomb with fuel empties your hand, you win unless the next player counters. They may {{click}} the draw pile to concede. A counter with your last card resolves the detonation, any Shield and all draws before checking for a winner. If you counter your own Bomb, you take the detonation penalty.

{{echoBombFusion}}

{{echoBombDetonation}}

### Color Sequence

Play on {{printedColor}} or on any exposed Sequence. Only the first card of your run must {{sequenceAnchor}}. Played alone, this sets the active color to {{printedColor}}.

{{sequenceRun}}

{{fullSequence}}

On the discard pile, {{click}} this Sequence, start with {{sequenceStarter}}, then use any colors to continue the run. {{Click}} the Sequence again to play.

{{colorSequenceConfirm}}

### Echo

{{matchAction}}

Replay the most recent action in the discard pile. Skip numbers, Mimics, colored Echoes, and Bombs. Eligible Bomb fuel counts.

The original action moves to the top and follows its usual rules. Choose any required color after the reveal, or after seeing your new hand for Hand Refresh. With no eligible action, this Echo stays on top.

If Echo replays a Sequence and you can build a run, select the exposed Sequence and play the run this turn. {{Click}} the draw pile to pass.

Use Echo to block an attack of its color if the replay finds a matching Shield or Echo Shield. For this response, look past the incoming attack.

### Mimic

On this color, choose a rank from 0 to 9. On another color, copy the rank of an exposed number or numbered Mimic. Your printed color and new rank set the next match.

In a Sequence, fill one rank and follow the run’s color rules. If several ranks fit a final Mimic, choose one. Mimic scores zero in Battle and cannot be replayed by a colored Echo.

### Power Surge

{{matchAction}}

#### Guide

Power Surge starts at ×2. Stacking restarts its duration. {{surgeDuration}}

#### Tooltip

Start at ×2. Multiply the number of players skipped by Skip or the cards drawn for Draw Two, Echo Draw Four, Draw to Seven, a Bomb detonation, a Battle loss, or a triggered Trap. Another Surge doubles the current multiplier and restarts its duration.

{{surgeDuration}}

### Shield

Play on {{printedColor}} or any colored Shield. To block, {{printedColor}} must match the attack color, including the chosen color of a wild attack or the color of a countering Bomb.

{{shieldEffect}}

### Standard Echo

{{playWild}}

The next player takes their turn. If this opens the round, the first player chooses the color.

{{finish}}

### Echo Draw Four

{{playWild}}

The next player draws four and loses their turn. Power Surge multiplies the draw. {{blockedDraw}}

A colored Shield must match your chosen color. {{finish}}

### Echo Sequence

Play on any color. Play alone to choose the active color, or start a run in any mix of colors.

{{sequenceRun}}

{{fullSequence}}

On the discard pile, {{click}} this Sequence, select a run in any colors, then {{click}} it again to play.

{{sequenceConfirm}}

### Echo Battle

{{playWild}}

Challenge the next player. Add up the ordinary numbers left in each hand. All other cards score zero. The lower total draws four, multiplied by Power Surge. A tie draws nothing and preserves the boost.

The defender may block before totals are shown. A block spends the boost. If the defender would have lost, you draw their full penalty. Otherwise you draw one. The defender keeps their normal turn.

{{finish}}

### Hand Refresh

Play on any color. Put the rest of your hand under the draw pile and automatically draw that many cards. The exchange counts as one draw for Trap.

Choose the active color after seeing your new hand.

{{finish}}

### Draw to Seven

{{playWild}}

The next player draws the number of cards missing from seven and loses their turn. Power Surge multiplies that number. At seven or more cards, the player draws zero and still loses their turn.

{{blockedDraw}}

{{finish}}

### Trap

{{playWild}}

Start or reset the countdown to five. Each draw counts once, regardless of size, including Hand Refresh and a Shield penalty. On the fifth draw, that player draws three extra cards.

Block the extra draw with a matching Shield or an Echo Shield you just drew. On a voluntary draw, blocking ends your turn.

An unspent Power Surge multiplies the three extra cards. At one, either Shield played on its owner’s turn defuses the Trap.

### Echo Shield

Play on any color, or block an attack of any color. In either case, choose the new active color. When blocking, choose after the Shield lands.

{{shieldEffect}}

### Echo Bomb

{{echoBombDetonation}}

{{echoBombFusion}}

## Power Surge

### Caption

Power Surge effects

### Scroll label

Power Surge effects by multiplier

### Column label

Action

### Skip

Skip (opponents)

Up to {{multiplier}}

All

### Reverse

Reverse

Reverse direction and take one extra turn

### Draw Two

Draw Two

### Echo Draw Four

Echo Draw Four

### Draw to Seven

Draw to Seven

{{multiplier}} × d

### Echo Battle

Echo Battle

### Bomb

Bomb detonation

### Trap

Trap triggers

### Power Surge

Another Power Surge

### Colored Echo

Colored Echo

Follows the replayed action

### Other wilds

Standard Echo, Mimic, Hand Refresh

Usual effect

### Sequence

Color Sequence / Echo Sequence

Usual effect. Full run draws {{fullSequencePenalty}} per opponent.

### Shield

Shield / Echo Shield

Redirects the boosted draw. Blocking Skip or Reverse sends 1 card back.

### Echo Bomb

Echo Bomb

Wins immediately

### Notes

Skip counts each opponent at most once. If everyone is skipped, you take the next turn.

For Draw to Seven, d is the number of cards the target is short of seven. Draw Two, Echo Draw Four, and Draw to Seven skip one player, even if they draw zero. The Battle loser takes the listed draw.

Bomb numbers are for 1, 2, or 3 fuel cards on the Bomb being detonated. An unfueled Bomb uses the 1-fuel amount. Arming a Bomb or setting a Trap leaves the boost available.

Draw amounts depend on the cards available. If the draw that trips a Trap already spent the boost, the Trap adds the usual {{trapPenalty}} cards.

## Shared card wording

### matchAction

Match the active color or the same symbol if the top discard is colored.

### playWild

Play on any color and choose the active color.

### blockedDraw

A matching Shield cancels the skip and sends the draw penalty back to you, including any Power Surge boost. The defender takes their turn if the penalty stays with you.

### finish

If this is your only card, a legal play wins without resolving its effect.

### echoBombFusion

On your turn, select one Bomb of each color from your hand. If the top discard is a Bomb, you can select it as one of the four and select one Bomb of each other color from your hand. {{ClickOrTap}} the discard pile once all four are selected to fuse them.

### echoBombDetonation

{{ClickOrTap}} the hovering Echo Bomb to detonate it and win immediately. Discard the rest of your hand without triggering its effects. In Elimination, everyone keeps their current points. No opponent can block or counter the Echo Bomb.

### sequenceRun

For a run, select at least two consecutive ranks going up or down. Mimics fill one rank each. Runs stop at 0 or 9. The final card sets the color and rank to match.

### fullSequence

A Full Sequence covers all ten ranks. Every other player in the round draws four cards before play continues or the round ends. If you go out in Elimination and the cards opponents already hold would eliminate all of them, skip the draws.

### shieldEffect

Block Skip, a Reverse that grants another turn, Draw Two, Echo Draw Four, Draw to Seven, Echo Battle, or a Bomb detonation. {{Click}} ✓ to block, × to take the effect, or ↔ to switch Shields. For Skip or a Reverse that grants another turn, respond before the next card is played.

Your Shield becomes the top discard. You recover any turn the attack would skip. The attacker draws the cards you would have drawn, including any Power Surge boost. If the blocked effect did not require you to draw, the attacker draws one. Opening attacks have no attacker.

To counter a block, use a Shield of any color or an Echo Shield. Each counter sends the same draw penalty back. If the penalty returns to the original defender, the original attack’s turn order applies. Check for a winner after all responses and required draws.

Playing a Shield on your turn defuses the Trap at one. When you block, the attacker’s draw can trip the Trap.

### surgeDuration

A block spends the boost. A Battle tie preserves it. If unused, the boost expires after the turn following the latest Surge player’s next turn.

## Guide wording

### numberMatch

the active color or the same rank

### numberScore

Number cards score their face value in Battle

### numberBomb

a Bomb of their color

### printedColor

its printed color

### sequenceAnchor

match its printed color

### sequenceStarter

a number or Mimic of its printed color

## Tooltip wording

### numberMatch

{{color}} or a number or Mimic showing {{rank}}

### numberScore

This card scores {{rank}} in Echo Battle

### numberBomb

a {{color}} Bomb

### printedColor

{{color}}

### sequenceAnchor

be {{color}}

### sequenceStarter

a {{color}} number or Mimic

## Mouse wording

### click

click

### Click

Click

### ClickOrTap

Click or tap

### sequenceConfirm

From your hand, click the discard pile to confirm a run or a solo play. Esc cancels selection.

### colorSequenceConfirm

{{sequenceConfirm}} With no available run, clicking this card plays it immediately.

## Touch wording

### click

tap

### Click

Tap

### ClickOrTap

Tap

### sequenceConfirm

From your hand, tap the discard pile to confirm a run or a solo play. Tap empty space to cancel.

### colorSequenceConfirm

{{sequenceConfirm}}
