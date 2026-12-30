import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from 'obscenity';
import { PERSONALITIES } from '../components/personalities.js';

export const CPUs = Object.freeze({ ...PERSONALITIES, random: 'Random' });
export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'elimination',
  startingPoints: 100,
  carryover: 0,
  slowPlay: false,
  timer: 60,
  misses: 3,
});

export function validSettings(settings) {
  if (
    !settings ||
    !['quick', 'elimination'].includes(settings.mode) ||
    !Number.isSafeInteger(settings.startingPoints) ||
    settings.startingPoints < 1 ||
    (settings.carryover !== 'all' &&
      (!Number.isInteger(settings.carryover) ||
        settings.carryover < 0 ||
        settings.carryover > 178)) ||
    typeof settings.slowPlay !== 'boolean' ||
    ![0, 30, 60, 90].includes(settings.timer) ||
    !Number.isInteger(settings.misses) ||
    settings.misses < 1 ||
    settings.misses > 5
  )
    return null;

  return Object.fromEntries(
    Object.keys(DEFAULT_SETTINGS).map(key => [key, settings[key]])
  );
}

const profanity = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});
const exceptions = new Set(['scunthorpe', 'dickens', 'cass', 'peniston']);
const reserved = new Set(Object.values(CPUs).map(name => name.toLowerCase()));

export function checkName(input) {
  if (typeof input !== 'string' || !/^[A-Za-z0-9 _-]+$/.test(input))
    return {
      error: 'Use only ASCII letters, digits, spaces, underscores or hyphens.',
    };
  const name = input.trim().replace(/ +/g, ' ');
  if (name.length < 1 || name.length > 12 || !/[a-z0-9]/i.test(name))
    return { error: 'Use 1–12 characters and include a letter or digit.' };
  const normalized = name.toLowerCase();
  if (
    /^cpu(?:[ _-]*[0-9]+)?$/.test(normalized) ||
    reserved.has(normalized.replace(/[_-]+/g, ' '))
  )
    return { error: 'That name is reserved for CPUs.' };
  if (
    !exceptions.has(normalized) &&
    (profanity.hasMatch(normalized) ||
      profanity.hasMatch(normalized.replace(/[ _-]+/g, '')))
  )
    return { error: 'Choose a different display name.' };
  return { name };
}
