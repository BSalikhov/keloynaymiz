import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { useSettings } from './settings';

export type Cue = 'move' | 'capture' | 'win' | 'lose';

const SOUNDS: Record<Cue, number> = {
  move: require('@/assets/sounds/move.wav'),
  capture: require('@/assets/sounds/capture.wav'),
  win: require('@/assets/sounds/win.wav'),
  lose: require('@/assets/sounds/lose.wav'),
};
const BUZZ_MS: Record<Cue, number> = { move: 10, capture: 25, win: 80, lose: 80 };

export const canVibrate =
  Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function');

const players: Partial<Record<Cue, AudioPlayer>> = {};
let modeSet = false;

async function playSound(cue: Cue) {
  if (!modeSet) {
    modeSet = true;
    // Play alongside the person's own music, and respect the silent switch.
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
  }
  const player = (players[cue] ??= createAudioPlayer(SOUNDS[cue]));
  await player.seekTo(0);
  await player.play();
}

function vibrate(cue: Cue) {
  if (Platform.OS === 'web') {
    navigator.vibrate(BUZZ_MS[cue]);
    return;
  }
  const { ImpactFeedbackStyle: Impact, NotificationFeedbackType: Note } = Haptics;
  const done =
    cue === 'move'
      ? Haptics.impactAsync(Impact.Light)
      : cue === 'capture'
        ? Haptics.impactAsync(Impact.Medium)
        : Haptics.notificationAsync(cue === 'win' ? Note.Success : Note.Warning);
  done.catch(() => {});
}

export function useFeedback(): (cue: Cue) => void {
  const { settings } = useSettings();
  return (cue) => {
    if (settings.sound) playSound(cue).catch(() => {}); // sound is a nicety; never break the game over it
    if (settings.vibration && canVibrate) vibrate(cue);
  };
}
