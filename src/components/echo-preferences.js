import { personalityId } from './personalities.js';
import { DEFAULT_MATCH_SETTINGS } from './match.js';

const PREFERENCES_KEY = 'echo.preferences';
const TICKET_PREFIX = 'echo.tickets.';

const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

export function normalizePreferences(saved = {}) {
  const defaults = DEFAULT_MATCH_SETTINGS;
  return {
    mode: ['quick', 'elimination'].includes(saved.mode)
      ? saved.mode
      : defaults.mode,
    startingPoints: positiveInteger(saved.startingPoints)
      ? saved.startingPoints
      : defaults.startingPoints,
    carryover:
      saved.carryover === 'all' ||
      (Number.isInteger(saved.carryover) &&
        saved.carryover >= 0 &&
        saved.carryover <= 178)
        ? saved.carryover
        : defaults.carryover,
    opponents: [1, 2, 3].includes(saved.opponents)
      ? saved.opponents
      : defaults.opponents,
    personalities: defaults.personalities.map((fallback, index) => {
      const choice = saved.personalities?.[index] ?? saved.difficulty;
      return choice === 'random' ? choice : (personalityId(choice) ?? fallback);
    }),
    showHands:
      typeof saved.showHands === 'boolean'
        ? saved.showHands
        : defaults.showHands,
    sortByValue:
      typeof saved.sortByValue === 'boolean'
        ? saved.sortByValue
        : defaults.sortByValue,
    slowPlay: saved.slowPlay === true,
  };
}

export class EchoPreferences {
  constructor(warn) {
    this.warn = warn;
    this.preferences = { ...DEFAULT_MATCH_SETTINGS };
    this.rewards = new Map();
    try {
      this.storage = globalThis.localStorage;
      if (!this.storage) throw new Error('Local storage unavailable');
      const saved = this.storage.getItem(PREFERENCES_KEY);
      if (saved)
        this.preferences = normalizePreferences(JSON.parse(saved) ?? {});
      this.readRewards();
    } catch {
      this.warn();
    }
  }

  readRewards() {
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (!key?.startsWith(TICKET_PREFIX)) continue;
      const tickets = Number(this.storage.getItem(key));
      if (positiveInteger(tickets))
        this.rewards.set(key, Math.max(tickets, this.rewards.get(key) ?? 0));
    }
  }

  get lifetimeTickets() {
    try {
      if (this.storage) this.readRewards();
    } catch {
      this.warn();
    }
    return [...this.rewards.values()].reduce(
      (sum, tickets) => sum + tickets,
      0
    );
  }

  save(preferences) {
    this.preferences = normalizePreferences(preferences);
    this.set(PREFERENCES_KEY, JSON.stringify(this.preferences));
  }

  award(matchId, tickets) {
    const key = TICKET_PREFIX + matchId;
    if (tickets <= (this.rewards.get(key) ?? 0)) return;
    this.rewards.set(key, tickets);
    // Each match owns its entry, so simultaneous matches in separate tabs can both pay out.
    this.set(key, String(tickets));
  }

  set(key, value) {
    try {
      if (!this.storage) throw new Error('Local storage unavailable');
      this.storage.setItem(key, value);
    } catch {
      this.warn();
    }
  }
}
