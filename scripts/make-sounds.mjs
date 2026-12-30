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
  forge: [[0, 660, 0.12, 22], [0.06, 990, 0.14, 18], [0.12, 1320, 0.3, 12]],
  blast: [[0, 92, 0.4, 8], [0, 61, 0.45, 7], [0.02, 185, 0.25, 14], [0.05, 740, 0.12, 30]],
  win: [[0, 523, 0.2, 10], [0.12, 659, 0.2, 10], [0.24, 784, 0.34, 8]],
  lose: [[0, 330, 0.25, 9], [0.2, 247, 0.38, 7]],
};
for (const [name, notes] of Object.entries(sounds)) {
  writeFileSync(new URL(`../assets/sounds/${name}.wav`, import.meta.url), render(notes));
}
