import { canOpenRound } from './game-rules.js';

export const MATCH_RULES = Object.freeze({
  actionPoints: 8,
  wildPoints: 12,
  roundTickets: 1,
  matchTickets: 5,
  handSize: 7,
});

export const DEFAULT_MATCH_SETTINGS = Object.freeze({
  mode: 'elimination',
  startingPoints: 100,
  carryover: 0,
  opponents: 3,
  personalities: Object.freeze(['ethical', 'ethical', 'ethical']),
  showHands: true,
  sortByValue: false,
  slowPlay: false,
});

export function handCardPoints(card, rules = MATCH_RULES) {
  if (card.type === 'number') return card.value;
  return card.color === 'all' ? rules.wildPoints : rules.actionPoints;
}

export function handPoints(cards, rules) {
  return cards.reduce((total, card) => total + handCardPoints(card, rules), 0);
}

export function clockwiseDealOrder(seat, seats) {
  return Array.from(
    { length: seats },
    (_, index) => (seat - index - 1 + seats) % seats
  );
}

export function clockwiseSeat(seat, seats, activeSeats) {
  return (
    clockwiseDealOrder(seat, seats).find(next => activeSeats.includes(next)) ??
    null
  );
}

export class Match {
  constructor(settings = {}, { random = Math.random, rules } = {}) {
    this.settings = { ...DEFAULT_MATCH_SETTINGS, ...settings };
    this.rules = { ...MATCH_RULES, ...rules };
    this.random = random;
    this.participants = Array.from(
      { length: this.settings.opponents + 1 },
      (_, seat) => ({
        seat,
        name: 'Player ' + (seat + 1),
        points: this.elimination ? this.settings.startingPoints : null,
        tickets: 0,
        eliminated: false,
      })
    );
    this.round = 1;
    this.dealer = this.elimination
      ? Math.floor(this.random() * this.participants.length)
      : null;
    this.history = [];
    this.kept = this.participants.map(() => []);
    this.phase = 'round';
    this.champion = null;
  }

  get elimination() {
    return this.settings.mode === 'elimination';
  }

  get activeSeats() {
    return this.participants
      .filter(player => !player.eliminated)
      .map(player => player.seat);
  }

  get lastResult() {
    return this.history.at(-1);
  }

  get roundSetup() {
    return {
      roundId: this.round,
      activeSeats: this.activeSeats,
      dealer: this.dealer,
      kept: this.kept,
      handSize: this.rules.handSize,
      publicState: this.elimination
        ? {
            standings: this.standings(),
            carryover: this.settings.carryover,
            rules: this.rules,
          }
        : null,
    };
  }

  standings() {
    return this.participants.map(player => ({ ...player }));
  }

  // A forfeit can decide the championship between rounds.
  awardWin(winnerSeat, { finished, roundWon = true }) {
    if (this.phase === 'finished') return 0;
    if (finished) this.champion = winnerSeat;
    const award =
      (roundWon ? this.rules.roundTickets : 0) +
      (this.elimination && finished ? this.rules.matchTickets : 0);
    this.participants[winnerSeat].tickets += award;
    this.phase = finished ? 'finished' : 'intermission';
    return award;
  }

  settle({ roundId, winnerSeat, reason, hands }) {
    if (
      this.phase !== 'round' ||
      roundId !== this.round ||
      !this.activeSeats.includes(winnerSeat)
    )
      return null;

    const echoBomb = reason === 'echo-bomb';
    const score = this.elimination && !echoBomb;
    const rows = this.participants.map(player => {
      const { seat, eliminated } = player;
      const cards = hands[seat] ?? [];
      const penalty =
        score && !eliminated && seat !== winnerSeat
          ? handPoints(cards, this.rules)
          : 0;
      if (score && !eliminated) {
        player.points -= penalty;
        player.eliminated = player.points <= 0;
      }
      return {
        seat,
        penalty,
        cardCount: cards.length,
        newlyEliminated: !eliminated && player.eliminated,
      };
    });

    const finished =
      !this.elimination || echoBomb || this.activeSeats.length === 1;
    const award = this.awardWin(winnerSeat, { finished });
    const result = {
      roundId,
      winnerSeat,
      reason,
      hands,
      rows,
      award,
      finished,
      standings: this.standings(),
    };
    this.history.push(result);
    this.kept = this.participants.map(() => []);
    return result;
  }

  carryoverLimit(seat) {
    if (this.phase !== 'intermission' || !this.activeSeats.includes(seat))
      return 0;
    const count = this.lastResult.hands[seat].length;
    return this.settings.carryover === 'all'
      ? count
      : Math.min(this.settings.carryover, count);
  }

  selectCarryover(seat, ids) {
    if (this.phase !== 'intermission' || !this.activeSeats.includes(seat))
      return false;
    const hand = this.lastResult.hands[seat];
    if (
      ids.length > this.carryoverLimit(seat) ||
      new Set(ids).size !== ids.length ||
      ids.some(id => !hand.some(card => card.id === id))
    )
      return false;

    this.kept[seat] = [...ids];
    return true;
  }

  fitCarryover(deck) {
    if (!deck || !this.kept.some(ids => ids.length)) return;
    const retained = new Set(this.kept.flat());
    const ownerOf = id => this.kept.findIndex(ids => ids.includes(id));
    const release = (seat, id) => {
      this.kept[seat] = this.kept[seat].filter(kept => kept !== id);
      retained.delete(id);
    };
    if (!deck.some(card => canOpenRound(card) && !retained.has(card.id))) {
      const opening = deck.find(
        card => canOpenRound(card) && retained.has(card.id)
      );
      if (opening) release(ownerOf(opening.id), opening.id);
    }
    const { handSize } = this.rules;
    const needed = this.activeSeats.reduce(
      (sum, seat) => sum + Math.max(handSize, this.kept[seat].length),
      1
    );
    let excess = needed - deck.length;
    // Extreme carryover selections can leave too few cards for other seats.
    // Return extra cards in reverse selection order until everyone can start.
    for (const seat of [...this.activeSeats].reverse()) {
      while (excess > 0 && this.kept[seat].length > handSize) {
        release(seat, this.kept[seat].at(-1));
        excess--;
      }
    }
  }

  nextRound(deck) {
    if (this.phase !== 'intermission') return false;
    this.fitCarryover(deck);
    this.lastResult.keptCounts = this.kept.map(ids => ids.length);
    this.dealer = clockwiseSeat(
      this.dealer,
      this.participants.length,
      this.activeSeats
    );
    this.round++;
    this.phase = 'round';
    return true;
  }
}
