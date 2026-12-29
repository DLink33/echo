# Echo computer personality study

**Strategist won 31.07% of matches against three Ethical opponents.** The original Hard bot won 27.11% in the same seat against three Easy opponents. Ethical uses Easy’s play policy. The gain was 3.96 percentage points, with an approximate paired 95% interval of +2.81 to +5.11 points.

## Comparing Strategist with Hard

The original lineup of Dumb, Easy, Medium and Hard won 0%, 31.46%, 32.00% and 36.54% respectively across 10,000 matches. To isolate the change from Hard to Strategist, I used three identical opponents and randomized seats in each match.

With seeds 1–10,000, Hard won 27.32%. An initial version of Strategist that emphasized predicting the next response won 26.45%. The revised version put more weight on retaining Shields and flexible wilds, avoiding losing Battles, and anticipating Bomb counters. It won 31.19%.

I checked the revised bot on fresh seeds 20,001–30,000. The same starting seat, dealer and shuffle were used in both versions for each seed. Strategist alone won 1,929 pairs and Hard alone won 1,533. The interval above uses the standard error of the paired win differences. Strategist used 14,911 defensive Shields across these matches, up from 10,214 for Hard. The comparison measures the combined strategy changes.

## Six personalities at mixed tables

Each column covers 15,000 four-player Elimination matches, 1,000 per distinct lineup. Each personality appeared in 10,000 matches per column. Rates use that personality’s appearances as the denominator. All 60,000 mixed matches in the table finished. The one-card and two-card limits were run with the same seeds, 1–1,000 per lineup. The two-card rerun reproduced the original win counts.

| Personality | No carryover | Keep up to one | Keep up to two | Entire hand allowed |
| --- | ---: | ---: | ---: | ---: |
| Strategist | 47.32% | 46.84% | 46.05% | 46.99% |
| Ethical | 37.13% | 36.95% | 37.37% | 36.75% |
| Bully | 34.51% | 34.01% | 33.95% | 33.97% |
| Collector | 25.70% | 26.03% | 25.86% | 25.13% |
| Demolition Expert | 5.33% | 6.17% | 6.77% | 7.16% |
| Dumb | 0.01% | 0.00% | 0.00% | 0.00% |

Demolition Expert won every one of its matches by Echo Bomb. It detonated 617 times with the one-card limit and 677 times with the two-card limit, each out of 10,000 appearances. Across all personalities, 783 of 15,000 matches (5.22%) ended in an Echo Bomb with the one-card limit and 834 of 15,000 (5.56%) with the two-card limit.

Unlimited carryover raised Demolition Expert’s win rate by 1.83 percentage points over no carryover. It averaged fewer than two rounds per match, so surviving the opening round mattered. With no carryover, Bully made 29% more attacks per round than Ethical. Collector played 31% more runs per round than Ethical and averaged slightly longer runs.

### No-carryover results

Round wins use rounds entered. Place averages tied positions for simultaneous eliminations and for surviving runners-up when an Echo Bomb ends a match. The final two columns count matches with at least one legal Echo Bomb opportunity and matches won by detonation.

| Personality | Round wins | Mean place | Rounds played per match | Available | Detonated |
| --- | ---: | ---: | ---: | ---: | ---: |
| Strategist | 44.91% | 1.81 | 5.28 | 43 | 43 |
| Ethical | 42.70% | 2.02 | 5.08 | 20 | 20 |
| Bully | 39.45% | 2.01 | 5.21 | 32 | 32 |
| Collector | 35.61% | 2.22 | 4.88 | 35 | 35 |
| Demolition Expert | 3.38% | 3.74 | 1.58 | 533 | 533 |
| Dumb | 0.35% | 3.21 | 3.05 | 84 | 0 |

The first four measures below are averages per round entered. Draws exclude the initial deal and Hand Refresh exchanges. Attacks count plays of draw attacks, Skip, Battle, Bomb and Trap, including Echo replays and blocked attempts. Shields count defensive uses. Run length counts companion cards. Timing samples one in 16 action selections in headless Node, excluding Echo Bomb plays and effect resolution. Timings vary by machine and load.

| Personality | Cards drawn | Attacks | Shields | Sequence runs | Mean run length | Decision µs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Strategist | 12.18 | 3.92 | 0.44 | 0.57 | 2.73 | 10.12 |
| Ethical | 11.53 | 3.31 | 0.27 | 0.51 | 2.74 | 0.57 |
| Bully | 12.72 | 4.27 | 0.31 | 0.54 | 2.83 | 0.78 |
| Collector | 12.49 | 3.43 | 0.26 | 0.67 | 2.91 | 1.05 |
| Demolition Expert | 25.33 | 4.38 | 0.79 | 1.62 | 4.10 | 10.95 |
| Dumb | 13.22 | 2.73 | 0.00 | 0.03 | 2.59 | 3.16 |

## Reproduction

The study used the standard 178 cards, 100 starting points and seven-card hands. Each lineup uses the same set of seeds with shuffled seating. Bots choose their own carryover. A stalled action or a round exceeding 6,000 actions is recorded as unfinished. The script reports raw totals, so divide by the appropriate number of appearances, rounds, runs or decision samples.

```sh
npm run study:personalities -- 1000 0
npm run study:personalities -- 1000 1
npm run study:personalities -- 1000 2
npm run study:personalities -- 1000 all
ECHO_FIRST_SEED=20001 npm run study:personalities -- 10000 0 strategist ethical ethical ethical
```

The original results used a snapshot of the pre-change engine. The current game maps legacy Hard to Strategist and Medium to Ethical. The mixed tables include opponents that deliberately sacrifice ordinary wins, so the win rates depend on who else is at the table.
