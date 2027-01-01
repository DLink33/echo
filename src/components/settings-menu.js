import { checkName } from '../multiplayer/settings.js';
import { colorblindMode, setColorblindMode } from './colorblind-mode.js';
import { previewCardSound, setSoundEffects } from './card-sounds.js';

export function setupSettings(profile, showHelp) {
  const dialog = document.querySelector('#settings-dialog');
  const form = document.querySelector('#player-name-form');
  const name = document.querySelector('#preferred-name');
  const status = document.querySelector('#name-status');
  const sound = document.querySelector('#sound-effects');
  const slow = document.querySelector('#solo-slow-play');
  const colorblind = document.querySelector('#settings-colorblind');

  function nameHint() {
    name.setAttribute('aria-invalid', 'false');
    status.textContent =
      'Use 1–12 letters, digits, spaces, underscores or hyphens.';
  }

  document.querySelector('#settings-button').addEventListener('click', () => {
    const preferences = profile.preferences;
    name.value = preferences.preferredName;
    nameHint();
    sound.checked = preferences.soundEffects;
    slow.checked = preferences.slowPlay;
    colorblind.checked = colorblindMode;
    dialog.showModal();
  });
  document.querySelector('#how-to-play').addEventListener('click', showHelp);
  document.querySelector('#help-dialog').addEventListener('close', () => {
    colorblind.checked = colorblindMode;
  });

  name.addEventListener('input', nameHint);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const result = name.value.trim() ? checkName(name.value) : { name: '' };
    if (result.error) {
      name.setAttribute('aria-invalid', 'true');
      status.textContent = result.error;
      name.focus();
      return;
    }
    const saved = profile.save({
      ...profile.preferences,
      preferredName: result.name,
    });
    name.value = result.name;
    name.setAttribute('aria-invalid', 'false');
    status.textContent = saved
      ? result.name
        ? 'Name saved.'
        : 'Default name restored.'
      : 'Name updated for this session only.';
  });

  setSoundEffects(profile.preferences.soundEffects);
  sound.addEventListener('change', () => {
    profile.save({ ...profile.preferences, soundEffects: sound.checked });
    setSoundEffects(sound.checked);
    if (sound.checked) previewCardSound();
  });
  slow.addEventListener('change', () => {
    profile.save({ ...profile.preferences, slowPlay: slow.checked });
  });
  colorblind.addEventListener('change', () =>
    setColorblindMode(colorblind.checked)
  );
}
