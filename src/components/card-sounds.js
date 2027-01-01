let context;
let paper;

// Browsers require a user gesture before audio can start.
function unlock() {
  if (!window.AudioContext || context?.state === 'running') return;
  try {
    context ??= new window.AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
  } catch {
    // The browser may have audio disabled.
  }
}

export function setSoundEffects(enabled) {
  for (const event of ['pointerup', 'keydown']) {
    if (enabled) document.addEventListener(event, unlock);
    else document.removeEventListener(event, unlock);
  }
  if (!enabled && context) {
    context.close().catch(() => {});
    context = null;
    paper = null;
  }
}

export function previewCardSound() {
  unlock();
  playCardSound('play');
}

export function playCardSound(type) {
  if (!context || context.state !== 'running' || document.hidden) return;
  const drawing = type === 'draw' || type === 'refresh';
  if (!drawing && !['opening', 'play', 'shield'].includes(type)) return;

  // Filter a short burst of noise into a paper slide or a sharper card slap.
  if (!paper) {
    paper = context.createBuffer(
      1,
      Math.ceil(context.sampleRate * 0.15),
      context.sampleRate
    );
    const samples = paper.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const start = context.currentTime;
  const end = start + (drawing ? 0.14 : 0.09);
  const source = context.createBufferSource();
  source.buffer = paper;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(drawing ? 900 : 3200, start);
  filter.frequency.exponentialRampToValueAtTime(drawing ? 3400 : 320, end);
  const volume = context.createGain();
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(0.19, start + (drawing ? 0.04 : 0.004));
  volume.gain.exponentialRampToValueAtTime(0.001, end);
  source.connect(filter).connect(volume).connect(context.destination);
  source.start(start);
  source.stop(end);
}
