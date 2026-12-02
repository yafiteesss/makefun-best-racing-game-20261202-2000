// Sound, synthesised live with WebAudio — no audio files, nothing to load.
// An engine hum that rises with speed, a beep for the lights, a chime for a
// lap. Everything here is best-effort: no AudioContext, no sound, no crash.
let ctx = null;
let engineOsc = null;
let engineGain = null;
let skidSource = null;
let skidGain = null;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Call once from a user gesture (or the start button) to unlock audio. */
export function unlockAudio() {
  const audio = ensure();
  if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
}

/** Engine pitch follows the car's speed; silent on the menus. */
export function engineSound(speed, racing) {
  const audio = ensure();
  if (!audio || !engineOsc || !engineGain) return;
  const target = racing ? 0.045 + Math.min(0.05, speed / 9000) : 0;
  engineGain.gain.setTargetAtTime(target, audio.currentTime, 0.1);
  engineOsc.frequency.setTargetAtTime(55 + speed * 0.16, audio.currentTime, 0.08);
}

function beep(freq, ms, when = 0) {
  const audio = ensure();
  if (!audio) return;
  const t = audio.currentTime + when;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(t);
  osc.stop(t + ms / 1000 + 0.02);
}

export function countdownBeep(step) {
  beep(step === 0 ? 880 : 440, step === 0 ? 420 : 160);
}

export function lapChime() {
  beep(660, 140);
  beep(880, 200, 0.12);
}

export function finishFanfare() {
  beep(523, 160);
  beep(659, 160, 0.14);
  beep(784, 320, 0.28);
}

/** Skid noise while drifting; call every frame with a 0..1 amount. */
export function skidSound(amount) {
  const audio = ensure();
  if (!audio) return;
  if (amount > 0.05 && !skidSource) {
    const length = audio.sampleRate * 0.5;
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    skidSource = audio.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    skidGain = audio.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(filter);
    filter.connect(skidGain);
    skidGain.connect(audio.destination);
    skidSource.start();
  }
  if (skidGain) skidGain.gain.setTargetAtTime(amount * 0.06, audio.currentTime, 0.05);
  if (amount <= 0.05 && skidSource) {
    try {
      skidSource.stop();
    } catch {
      // Already stopped.
    }
    skidSource = null;
    skidGain = null;
  }
}
