import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { useSettings } from './settings';
import { playSound } from './sound';

export type Cue = 'move' | 'capture' | 'forge' | 'blast' | 'win' | 'lose';

const SOUNDS: Record<Cue, number> = {
  move: require('@/assets/sounds/move.wav'),
  capture: require('@/assets/sounds/capture.wav'),
  forge: require('@/assets/sounds/forge.wav'),
  blast: require('@/assets/sounds/blast.wav'),
  win: require('@/assets/sounds/win.wav'),
  lose: require('@/assets/sounds/lose.wav'),
};
const BUZZ_MS: Record<Cue, number> = { move: 10, capture: 25, forge: 35, blast: 60, win: 80, lose: 80 };

export const canVibrate =
  Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function');

function vibrate(cue: Cue) {
  if (Platform.OS === 'web') {
    navigator.vibrate(BUZZ_MS[cue]);
    return;
  }
  const { ImpactFeedbackStyle: Impact, NotificationFeedbackType: Note } = Haptics;
  const done =
    cue === 'move'
      ? Haptics.impactAsync(Impact.Light)
      : cue === 'blast'
        ? Haptics.impactAsync(Impact.Heavy)
        : cue === 'capture' || cue === 'forge'
          ? Haptics.impactAsync(Impact.Medium)
          : Haptics.notificationAsync(cue === 'win' ? Note.Success : Note.Warning);
  done.catch(() => {});
}

export function useFeedback(): (cue: Cue) => void {
  const { settings } = useSettings();
  return (cue) => {
    if (settings.sound) playSound(SOUNDS[cue]).catch(() => {}); // sound is a nicety; never break the game over it
    if (settings.vibration && canVibrate) vibrate(cue);
  };
}
