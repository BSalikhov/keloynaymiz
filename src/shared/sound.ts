import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

const players = new Map<number, AudioPlayer>();
let modeSet = false;

/** Plays a bundled sound from the start. */
export async function playSound(source: number) {
  if (!modeSet) {
    modeSet = true;
    // Play alongside the person's own music, and respect the silent switch.
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
  }
  const player = players.get(source) ?? createAudioPlayer(source);
  players.set(source, player);
  await player.seekTo(0);
  player.play();
}

/** The players load quickly enough by themselves; only the web needs this. */
export function prepareSounds(_sources: number[]) {}
