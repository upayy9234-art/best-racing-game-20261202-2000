// Procedural sound with WebAudio: an engine hum that follows revs, tyre
// skid noise, countdown beeps and a finish jingle. No audio files needed.
// Browsers require a user gesture first, so the context starts lazily.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let skidGain = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 900;
  engineOsc.connect(lowpass).connect(engineGain).connect(ctx.destination);
  engineOsc.start();

  // Looping noise buffer for tyre skid.
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1400;
  skidGain = ctx.createGain();
  skidGain.gain.value = 0;
  noise.connect(band).connect(skidGain).connect(ctx.destination);
  noise.start();
}

export function updateEngine(speedRatio, drifting, racing) {
  if (!ctx || !engineOsc) return;
  const now = ctx.currentTime;
  const revs = racing ? 55 + speedRatio * 220 : 0;
  engineOsc.frequency.setTargetAtTime(revs, now, 0.05);
  engineGain.gain.setTargetAtTime(muted || !racing ? 0 : 0.05 + speedRatio * 0.05, now, 0.08);
  skidGain.gain.setTargetAtTime(muted || !drifting ? 0 : 0.09, now, 0.05);
}

function beep(freq, seconds, gainValue) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(gainValue, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

export function countdownBeep(final) {
  beep(final ? 880 : 440, final ? 0.5 : 0.18, 0.16);
}

export function finishJingle() {
  if (!ctx || muted) return;
  [523, 659, 784, 1047].forEach((f, i) => {
    setTimeout(() => beep(f, 0.28, 0.14), i * 130);
  });
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
