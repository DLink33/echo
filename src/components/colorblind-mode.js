import { button } from './match-ui.js';

const PREFERENCE_KEY = 'echo.colorblind';
export const COLOR_MARKS = { red: '●', blue: '◆', yellow: '▲', green: '■' };

export let colorblindMode = false;

function applyColorblindMode(enabled) {
  colorblindMode = enabled;
  document.documentElement?.toggleAttribute('data-colorblind', enabled);
}

export function loadColorblindMode() {
  try {
    applyColorblindMode(
      globalThis.localStorage?.getItem(PREFERENCE_KEY) === 'true'
    );
  } catch {
    applyColorblindMode(false);
  }
}

export function colorblindToggle(onChange) {
  const toggle = button('Colorblind Mode', () => {
    applyColorblindMode(!colorblindMode);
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
