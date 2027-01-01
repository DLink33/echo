import { personalityId } from './personalities.js';
import { DEFAULT_MATCH_SETTINGS } from './match.js';
import { checkName } from '../multiplayer/settings.js';

const PREFERENCES_KEY = 'echo.preferences';
const TICKET_PREFIX = 'echo.tickets.';
const TICKET_RESET_KEY = 'echo.ticket-reset';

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
    preferredName: checkName(saved.preferredName).name ?? '',
    soundEffects: saved.soundEffects === true,
  };
}

export class EchoPreferences {
  constructor(warn) {
    this.warn = warn;
    this.preferences = normalizePreferences();
    this.rewards = new Map();
    this.awardedTotals = new Map();
    this.resetBaselines = new Map();
    this.ticketGeneration = '';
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
    this.useTicketGeneration(this.storage.getItem(TICKET_RESET_KEY) ?? '');
    const prefix = this.ticketPrefix;
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const tickets = Number(this.storage.getItem(key));
      if (positiveInteger(tickets))
        this.rewards.set(key, Math.max(tickets, this.rewards.get(key) ?? 0));
    }
  }

  get ticketPrefix() {
    return this.ticketGeneration
      ? 'echo.tickets-generation.' + this.ticketGeneration + '.'
      : TICKET_PREFIX;
  }

  useTicketGeneration(generation) {
    if (generation === this.ticketGeneration) return;
    this.ticketGeneration = generation;
    this.rewards.clear();
    this.resetBaselines = new Map(this.awardedTotals);
  }

  resetLifetimeTickets() {
    const generation =
      globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random();
    const previousPrefix = this.ticketPrefix;
    try {
      this.storage?.setItem(TICKET_RESET_KEY, generation);
    } catch {
      this.warn();
      return false;
    }
    this.useTicketGeneration(generation);
    try {
      for (let i = (this.storage?.length ?? 0) - 1; i >= 0; i--) {
        const key = this.storage.key(i);
        if (key?.startsWith(previousPrefix)) this.storage.removeItem(key);
      }
    } catch {
      this.warn();
    }
    return true;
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
    return this.set(PREFERENCES_KEY, JSON.stringify(this.preferences));
  }

  award(matchId, tickets) {
    try {
      if (this.storage)
        this.useTicketGeneration(this.storage.getItem(TICKET_RESET_KEY) ?? '');
    } catch {
      this.warn();
    }
    this.awardedTotals.set(
      matchId,
      Math.max(tickets, this.awardedTotals.get(matchId) ?? 0)
    );
    tickets -= this.resetBaselines.get(matchId) ?? 0;
    const key = this.ticketPrefix + matchId;
    if (tickets <= (this.rewards.get(key) ?? 0)) return;
    this.rewards.set(key, tickets);
    // Each match owns its entry, so simultaneous matches in separate tabs can both pay out.
    this.set(key, String(tickets));
  }

  set(key, value) {
    try {
      if (!this.storage) throw new Error('Local storage unavailable');
      this.storage.setItem(key, value);
      return true;
    } catch {
      this.warn();
      return false;
    }
  }
}
