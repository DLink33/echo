export const VERSION = 1;
export const MAX_MESSAGE = 8192;
export const RECOVERY_MS = 30_000;
export const IDLE_MS = 15 * 60_000;
export const IDLE_WARNING_MS = 60_000;
export const REMOVAL_MS = 10_000;

export function modeName(mode) {
  return mode === 'quick' ? 'Quick Game' : 'Elimination';
}
