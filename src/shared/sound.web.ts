import { Asset } from 'expo-asset';

// Web Audio, because Safari cannot play an audio element from the offline cache.
let context: AudioContext | undefined;
const buffers = new Map<number, Promise<AudioBuffer>>();

async function loadBuffer(audio: AudioContext, source: number) {
  const response = await fetch(Asset.fromModule(source).uri);
  return audio.decodeAudioData(await response.arrayBuffer());
}

function bufferOf(audio: AudioContext, source: number) {
  let buffer = buffers.get(source);
  if (!buffer) {
    buffer = loadBuffer(audio, source);
    buffers.set(source, buffer);
    buffer.catch(() => buffers.delete(source));
  }
  return buffer;
}

export function prepareSounds(sources: number[]) {
  if (typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  for (const source of sources) bufferOf(context, source).catch(() => {});
}

/** Plays a bundled sound. Browsers allow this only after the person has tapped something. */
export async function playSound(source: number) {
  context ??= new AudioContext();
  if (context.state !== 'running') void context.resume(); // must happen during the tap itself
  const node = context.createBufferSource();
  node.buffer = await bufferOf(context, source);
  node.connect(context.destination);
  node.start();
}
