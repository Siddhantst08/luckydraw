// Synthesised sound effects (Web Audio API): no audio files to ship or license. Browser-only.
// Browsers only allow audio after a user gesture, so call unlockAudio() inside the SPIN click handler.
// Every play* function is a silent no-op when muted or when the browser hasn't allowed audio yet.
const KEY = "ld_muted";
let ctx: AudioContext | null = null;
let muted = false;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { muted = localStorage.getItem(KEY) === "1"; } catch { /* storage blocked: stay unmuted */ }
}
export function isMuted() { load(); return muted; }
export function setMuted(v: boolean) {
  load(); muted = v;
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* ignore */ }
  listeners.forEach((f) => f());
}
export function subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** Create/resume the audio context. Must run synchronously inside a click/tap handler. */
export function unlockAudio() {
  if (isMuted() || typeof window === "undefined") return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
}

const live = () => (!isMuted() && ctx && ctx.state === "running" ? ctx : null);

function tone(c: AudioContext, freq: number, start: number, dur: number, peak: number, type: OscillatorType = "triangle") {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(c.destination);
  o.start(start); o.stop(start + dur + 0.02);
}

/** Wheel peg click. `speed` 0..1 (fast..slow wheel) raises the pitch a little; `pitch` separates the two wheels. */
export function playTick(speed = 0.5, pitch = 1, volume = 1) {
  const c = live(); if (!c) return;
  tone(c, (900 + speed * 500) * pitch, c.currentTime, 0.045, 0.16 * volume, "square");
}

/** Rising air sweep when SPIN is pressed. */
export function playWhoosh() {
  const c = live(); if (!c) return;
  const len = Math.floor(c.sampleRate * 0.6);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "bandpass"; f.Q.value = 1.2;
  f.frequency.setValueAtTime(250, c.currentTime);
  f.frequency.exponentialRampToValueAtTime(2200, c.currentTime + 0.55);
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.35, c.currentTime + 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.6);
  src.connect(f).connect(g).connect(c.destination);
  src.start();
}

/** Short celebration when the result is revealed: rising arpeggio, a bright chord and sparkles. */
let lastFanfare = 0;
export function playFanfare() {
  const c = live(); if (!c) return;
  if (c.currentTime - lastFanfare < 1.5) return; // React dev (StrictMode) runs effects twice: never stack two fanfares
  lastFanfare = c.currentTime;
  const t = c.currentTime + 0.02;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, f, t + i * 0.11, 0.35, 0.22));
  const end = t + 0.5;
  [523.25, 659.25, 783.99, 1046.5].forEach((f) => tone(c, f, end, 0.9, 0.12));
  for (let i = 0; i < 7; i++) tone(c, 1800 + Math.random() * 1800, end + 0.05 + i * 0.09, 0.18, 0.05, "sine");
}
