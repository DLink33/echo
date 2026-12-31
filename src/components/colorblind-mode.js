import { button } from './match-ui.js';

const PREFERENCE_KEY = 'echo.colorblind';

export let colorblindMode = false;

export function loadColorblindMode() {
  try {
    colorblindMode =
      globalThis.localStorage?.getItem(PREFERENCE_KEY) === 'true';
  } catch {
    colorblindMode = false;
  }
}

export function colorblindToggle(onChange) {
  const toggle = button('Colorblind Mode', () => {
    colorblindMode = !colorblindMode;
    try {
      globalThis.localStorage?.setItem(PREFERENCE_KEY, String(colorblindMode));
    } catch {
      // Keep the session preference when browser storage is unavailable.
    }
    refresh();
    onChange?.();
  });
  function refresh() {
    toggle.setAttribute('aria-pressed', String(colorblindMode));
  }
  toggle.className = 'colorblind-toggle';
  refresh();
  return toggle;
}
