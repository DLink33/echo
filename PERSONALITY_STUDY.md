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

## Demolition Expert with live Bomb locations

For each carryover setting, Demolition Expert played 10,000 four-player Elimination matches against Ethical, Collector, and Strategist before the change and 10,000 after it. Each pair used the same seed, seating, opening shuffle, and game rules. These runs used seeds 20,001–30,000, the standard deck, and 100 starting points. All 60,000 simulated matches finished.

| Carryover | Match wins before | Match wins after | Change in win rate | Echo Bomb wins before | Echo Bomb wins after |
| --- | ---: | ---: | ---: | ---: | ---: |
| None | 162 (1.62%) | 688 (6.88%) | +5.26 pp | 96 (0.96%) | 116 (1.16%) |
| Up to two | 207 (2.07%) | 715 (7.15%) | +5.08 pp | 120 (1.20%) | 142 (1.42%) |
| Entire hand | 212 (2.12%) | 736 (7.36%) | +5.24 pp | 132 (1.32%) | 164 (1.64%) |

The approximate paired 95% intervals for the win-rate changes were +4.72 to +5.80 percentage points with no carryover, +4.51 to +5.65 with up to two cards, and +4.67 to +5.81 with unlimited carryover. Most of the additional wins came from ordinary Elimination scoring. With no carryover, Demolition Expert entered 4.10 rounds per match on average, up from 2.76. It played 0.33 defensive Shields per round, down from 0.40.

Run the same commands with each version of the Demolition Expert strategy to reproduce the comparison.

```sh
ECHO_FIRST_SEED=20001 npm run study:personalities -- 10000 0 demolition ethical collector strategist
ECHO_FIRST_SEED=20001 npm run study:personalities -- 10000 2 demolition ethical collector strategist
ECHO_FIRST_SEED=20001 npm run study:personalities -- 10000 all demolition ethical collector strategist
```

## Demolition Expert pursuing Echo Bomb victories

The revised bot won 17.75% of four-player Elimination matches with three-card carryover. It detonated an Echo Bomb in 17.69% of matches. The largest increase between adjacent settings came from raising the limit from two cards to three, which lets the Expert carry a nearly complete set into the next round.

Each row compares 10,000 matches per version against Ethical, Collector and Strategist. Seeds 80,001–90,000 determined seating, dealer and shuffles. The baseline used the preceding strategy with live Bomb locations. The revised strategy used the same information and the selective stalemate rule described below. All 80,000 matches finished. Each rate in this table uses all matches in that cell as its denominator.

| Carryover | Echo Bomb wins before → after | Change, percentage points (paired 95% interval) | All match wins before → after | Ordinary match wins before → after |
| --- | ---: | ---: | ---: | ---: |
| 0 | 1.03% → 7.40% | +6.37 (+5.83 to +6.91) | 6.45% → 7.48% | 542 → 8 |
| 1 | 1.31% → 8.27% | +6.96 (+6.38 to +7.54) | 6.80% → 8.36% | 549 → 9 |
| 2 | 1.55% → 12.78% | +11.23 (+10.54 to +11.92) | 7.14% → 12.81% | 559 → 3 |
| 3 | 1.75% → 17.69% | +15.94 (+15.16 to +16.72) | 7.21% → 17.75% | 546 → 6 |

The paired intervals use the sample standard error of the per-seed differences in detonation outcomes. A replay of all 26 revised ordinary match wins showed that 19 deciding rounds started with three active players and seven started with four. Each eliminated all opponents simultaneously. The bot knows the opponents’ Bomb locations, so it can avoid a finish if known Bomb costs alone guarantee the championship. Other hand values remain hidden.

The Expert won fewer ordinary rounds and generally survived fewer rounds per match. The tradeoff favored Echo Bomb wins at every carryover setting. Draws exclude the deal and Hand Refresh. Refills count complete draw-pile recycling events during rounds the Expert entered. Finishing place averages tied positions.

| Carryover | Round win rate | Rounds entered per match | Mean place | Draws per round | Defensive Shields per round | Total refills |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 14.75% → 4.52% | 4.11 → 3.80 | 3.11 → 3.23 | 11.86 → 11.20 | 0.318 → 0.275 | 650 → 738 |
| 1 | 14.90% → 4.58% | 4.10 → 3.60 | 3.10 → 3.26 | 12.19 → 11.31 | 0.318 → 0.259 | 631 → 752 |
| 2 | 15.34% → 5.56% | 4.09 → 3.44 | 3.09 → 3.19 | 12.32 → 11.35 | 0.321 → 0.250 | 660 → 689 |
| 3 | 15.40% → 7.18% | 4.12 → 3.37 | 3.08 → 3.07 | 12.35 → 11.17 | 0.326 → 0.246 | 640 → 628 |

The comparison used this command for each version, replacing the carryover argument with 0, 1, 2 and 3. The prior strategy was captured in a local snapshot before implementation.

```sh
ECHO_FIRST_SEED=80001 node scripts/study-personalities.mjs 10000 0 demolition ethical collector strategist
```

### Two Demolition Experts and the 500-turn limit

Two Experts played each other on seeds 90,001–100,000 in each mode. The study stopped any unfinished game after turn 500 and credited neither player. A draw followed by a play or pass counts as one turn. A replayed Sequence and its follow-up also share a turn. A Skip that gives the same player another turn starts a new turn. The 500-turn limit applies only to this study.

The bot counts computer actions across both seats, including follow-ups. After 300 actions it can exchange its collection or spend a unique Bomb to invite a counter. The first version did this regardless of what was in stock. It sometimes broke up collections repeatedly after recycling the deck. A pilot on 1,000 separate Elimination seeds (120,001–121,000) favored doing this only when at least one missing color was absent from stock. The final version rechecks that condition on each decision.

| Mode | Seeds per policy | Reached 300 actions and continued | Timeouts with rule off | Timeouts with unconditional rule | Timeouts with selective rule | Echo Bomb wins with selective rule |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Elimination | 10,000 | 1,558 | 1,395 | 168 | 6 | 9,994 |
| Quick Game | 10,000 | 1,586 | 1,420 | 220 | 3 | 9,997 |

All 19,991 completed duels with the selective rule ended by Echo Bomb. Of the 2,815 paired seeds that timed out with the rule disabled, 2,806 finished with the selective rule. Every seed that finished with the rule disabled also finished with it enabled. The remaining nine timeouts show the limit of this strategy. They could have resolved later, but the study stopped at 500.

| Mode, selective rule | Median turns to finish | 95th percentile | Longest finish | Total draw pile refills |
| --- | ---: | ---: | ---: | ---: |
| Elimination | 98 | 266 | 490 | 12,688 |
| Quick Game | 101 | 266 | 500 | 12,550 |

Turn statistics include completed duels only. Refill counts include capped games. The Elimination timeout seeds were 90075, 94122, 98400, 98456, 99035 and 99224. The Quick Game timeout seeds were 91592, 93313 and 99050.

The duel script compares the selective rule to a control with escalation disabled. The results are identical until the threshold, so only seeds reaching another action after 300 need a second simulation. The middle column of timeout results came from the earlier unconditional version. To replay a timeout, set the first seed to the desired value and the game count to 1.

```sh
ECHO_FIRST_SEED=90001 node scripts/study-demolition-duels.mjs 10000 elimination
ECHO_FIRST_SEED=90001 node scripts/study-demolition-duels.mjs 10000 quick
```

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
