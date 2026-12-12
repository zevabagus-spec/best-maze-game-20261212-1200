// Every sound is synthesised with WebAudio — no audio files, no network.
let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === "suspended") context.resume();
  return context;
}

function tone(freq, seconds, type, gainValue, slideTo) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  gain.gain.setValueAtTime(gainValue, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

export function playStep() { tone(180 + Math.random() * 40, 0.05, "triangle", 0.015); }
export function playBump() { tone(90, 0.09, "square", 0.03, 60); }
export function playGem() { tone(880, 0.14, "sine", 0.06, 1320); }
export function playKey() {
  tone(660, 0.16, "sine", 0.07);
  setTimeout(() => tone(990, 0.22, "sine", 0.07), 110);
}
export function playChalk() { tone(1400, 0.06, "triangle", 0.025, 900); }
export function playFlare() { tone(420, 0.4, "sawtooth", 0.035, 1180); }
export function playWisp() { tone(520, 0.3, "sine", 0.07, 190); }
export function playWin() {
  [523, 659, 784, 1047].forEach((freq, i) => {
    setTimeout(() => tone(freq, 0.32, "triangle", 0.08), i * 130);
  });
}
export function playClick() { tone(740, 0.06, "triangle", 0.04); }
