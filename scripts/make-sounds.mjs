// Generates assets/sounds/*.wav: mono, 16-bit, 22 kHz. Run: node scripts/make-sounds.mjs
import { writeFileSync } from 'node:fs';

const RATE = 22050;

/** notes: [start seconds, frequency, length seconds, decay speed] */
function render(notes) {
  const total = Math.max(...notes.map(([at, , length]) => at + length));
  const samples = new Float64Array(Math.ceil(total * RATE));
  for (const [at, freq, length, decay] of notes) {
    for (let i = 0; i < length * RATE; i++) {
      const t = i / RATE;
      const envelope = Math.min(1, t / 0.003) * Math.exp(-decay * t) * Math.min(1, (length - t) / 0.01);
      const wave = Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * freq * 2.7 * t) * Math.exp(-60 * t);
      const index = Math.floor(at * RATE) + i;
      if (index < samples.length) samples[index] += 0.3 * envelope * wave;
    }
  }
  return wav(samples);
}

function wav(samples) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + samples.length * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  return data;
}

const sounds = {
  move: [[0, 320, 0.09, 45]],
  capture: [[0, 420, 0.09, 40], [0.06, 240, 0.12, 35]],
  win: [[0, 523, 0.2, 10], [0.12, 659, 0.2, 10], [0.24, 784, 0.34, 8]],
  lose: [[0, 330, 0.25, 9], [0.2, 247, 0.38, 7]],
};
for (const [name, notes] of Object.entries(sounds)) {
  writeFileSync(new URL(`../assets/sounds/${name}.wav`, import.meta.url), render(notes));
}

// Color match: struck glass for the stones, a frame drum for blasts, and air for rockets.
let seed = 7;
const hiss = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824) - 1; // the same noise on every run
const swell = (t, length, attack = 0.002) => Math.min(1, t / attack) * Math.min(1, (length - t) / 0.02);

/** Every voice gives the sound at `t` seconds after it starts. */
const glass = (freq, decay = 7) => () => (t) =>
  0.5 * Math.sin(2 * Math.PI * freq * t) * Math.exp(-decay * t) +
  0.22 * Math.sin(2 * Math.PI * freq * 2.76 * t) * Math.exp(-decay * 2.2 * t) +
  0.1 * Math.sin(2 * Math.PI * freq * 5.4 * t) * Math.exp(-decay * 5 * t);
const drum = (from, to, decay = 9) => () => {
  let phase = 0;
  return (t) => {
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-28 * t))) / RATE;
    return 0.95 * Math.sin(phase) * Math.exp(-decay * t) + 0.35 * hiss() * Math.exp(-70 * t);
  };
};
/** Noise with the sharpness taken off: `soft` from 0 (bright) to 1 (dull). */
const air = (soft, shape) => () => {
  let last = 0;
  return (t) => (last = last * soft + hiss() * (1 - soft)) * shape(t);
};
const slide = (from, to, length, shape) => () => {
  let phase = 0;
  return (t) => {
    phase += (2 * Math.PI * from * (to / from) ** (t / length)) / RATE;
    return Math.sin(phase) * shape(t);
  };
};

/** parts: [start, length, voice, loudness] */
function compose(parts) {
  const samples = new Float64Array(Math.ceil(Math.max(...parts.map(([at, length]) => at + length)) * RATE));
  for (const [at, length, voice, loud = 1] of parts) {
    const sound = voice();
    for (let i = 0; i < length * RATE; i++) {
      const index = Math.floor(at * RATE) + i;
      if (index < samples.length) samples[index] += loud * swell(i / RATE, length) * sound(i / RATE);
    }
  }
  const loudest = samples.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
  return wav(loudest > 0.9 ? samples.map((s) => (s * 0.9) / loudest) : samples);
}

const SCALE = [523.25, 587.33, 698.46, 783.99, 880, 1046.5]; // C D F G A C: any two sound well together
const spread = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const voices = {
  pick: [[0, 0.09, glass(1568, 40), 0.35]],
  refuse: [[0, 0.12, drum(300, 215, 26), 0.4], [0.1, 0.16, drum(240, 165, 22), 0.45]],
  deal: spread(9, (i) => [i * 0.055, 0.16, glass(SCALE[(i * 2) % 6] * (i > 5 ? 2 : 1), 26), 0.3]),
  land: spread(4, (i) => [i * 0.018, 0.07, drum(420 - i * 45, 260 - i * 20, 60), 0.2]),
  ...Object.fromEntries(SCALE.map((freq, i) => [`chime${i + 1}`, [[0, 0.5, glass(freq * 1.5, 9), 0.55], [0.045, 0.45, glass(freq * 2, 10), 0.4]]])),
  forge: [[0, 0.3, slide(300, 1250, 0.3, (t) => 0.22 * Math.min(1, t * 8))], [0.27, 0.6, glass(1318.5, 6), 0.7], [0.32, 0.55, glass(1975.5, 7), 0.45]],
  fire: [[0, 0.55, drum(330, 125, 7)], [0, 0.6, air(0.86, (t) => 1.5 * Math.exp(-6 * t))], [0.05, 0.5, air(0.3, (t) => (hiss() > 0.93 ? 0.5 : 0) * Math.exp(-4 * t))]],
  bolt: [[0, 0.32, air(0.1, (t) => 0.55 * Math.exp(-9 * t) * (Math.sin(2 * Math.PI * 47 * t) > -0.2 ? 1 : 0.1))], [0, 0.3, slide(2600, 180, 0.3, (t) => 0.3 * Math.exp(-7 * t))], [0.04, 0.4, drum(260, 140, 9), 0.6]],
  prism: [...spread(10, (i) => [i * 0.04, 0.5, glass(SCALE[i % 6] * (i > 5 ? 3 : 1.5), 8), 0.32]), [0, 0.5, drum(240, 130, 7), 0.4]],
  star: [[0, 0.7, glass(1046.5, 5), 0.6], [0.07, 0.65, glass(1568, 5), 0.55], [0.14, 0.7, glass(2093, 5), 0.4]],
  rocket: [[0, 0.46, slide(520, 1900, 0.46, (t) => 0.12 * Math.min(1, t * 6) * (1 + 0.4 * Math.sin(2 * Math.PI * 24 * t)))], [0, 0.46, air(0.5, (t) => 0.22 * (1 - t))]],
  shell: [[0, 0.45, drum(320, 135, 10), 0.8], [0, 0.4, air(0.75, (t) => 1.1 * Math.exp(-11 * t))], [0.18, 0.75, air(0.05, (t) => (hiss() > 0.955 ? 0.55 : 0) * Math.exp(-3.5 * t))]],
};
for (const [name, parts] of Object.entries(voices)) {
  writeFileSync(new URL(`../assets/sounds/${name}.wav`, import.meta.url), compose(parts));
}
