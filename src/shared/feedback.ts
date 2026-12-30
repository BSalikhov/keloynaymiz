import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useSettings } from './settings';
import { playSound, prepareSounds } from './sound';

export type Cue = 'move' | 'capture' | 'win' | 'lose' | ColorsCue;
/** Color match has a voice of its own. */
type ColorsCue =
  | 'pick'
  | 'refuse'
  | 'deal'
  | 'land'
  | 'chime1'
  | 'chime2'
  | 'chime3'
  | 'chime4'
  | 'chime5'
  | 'chime6'
  | 'forge'
  | 'fire'
  | 'bolt'
  | 'prism'
  | 'star'
  | 'rocket'
  | 'shell';

const SOUNDS: Record<Cue, number> = {
  move: require('@/assets/sounds/move.wav'),
  capture: require('@/assets/sounds/capture.wav'),
  pick: require('@/assets/sounds/pick.wav'),
  refuse: require('@/assets/sounds/refuse.wav'),
  deal: require('@/assets/sounds/deal.wav'),
  land: require('@/assets/sounds/land.wav'),
  chime1: require('@/assets/sounds/chime1.wav'),
  chime2: require('@/assets/sounds/chime2.wav'),
  chime3: require('@/assets/sounds/chime3.wav'),
  chime4: require('@/assets/sounds/chime4.wav'),
  chime5: require('@/assets/sounds/chime5.wav'),
  chime6: require('@/assets/sounds/chime6.wav'),
  forge: require('@/assets/sounds/forge.wav'),
  fire: require('@/assets/sounds/fire.wav'),
  bolt: require('@/assets/sounds/bolt.wav'),
  prism: require('@/assets/sounds/prism.wav'),
  star: require('@/assets/sounds/star.wav'),
  rocket: require('@/assets/sounds/rocket.wav'),
  shell: require('@/assets/sounds/shell.wav'),
  win: require('@/assets/sounds/win.wav'),
  lose: require('@/assets/sounds/lose.wav'),
};
/** How long to vibrate; what is not here is only heard. */
const BUZZ_MS: Partial<Record<Cue, number>> = { move: 10, capture: 25, refuse: 15, chime1: 20, forge: 35, fire: 60, bolt: 45, prism: 60, shell: 20, win: 80, lose: 80 };

export const canVibrate =
  Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function');

function vibrate(cue: Cue) {
  const ms = BUZZ_MS[cue];
  if (!ms) return;
  if (Platform.OS === 'web') {
    navigator.vibrate(ms);
    return;
  }
  const { ImpactFeedbackStyle: Impact, NotificationFeedbackType: Note } = Haptics;
  const done =
    cue === 'win' || cue === 'lose'
      ? Haptics.notificationAsync(cue === 'win' ? Note.Success : Note.Warning)
      : Haptics.impactAsync(ms < 20 ? Impact.Light : ms < 40 ? Impact.Medium : Impact.Heavy);
  done.catch(() => {});
}

export function useFeedback(): (cue: Cue) => void {
  const { settings } = useSettings();
  return (cue) => {
    if (settings.sound) playSound(SOUNDS[cue]).catch(() => {}); // sound is a nicety; never break the game over it
    if (settings.vibration && canVibrate) vibrate(cue);
  };
}

/** Fetches every sound beforehand, for a game where the first one must not come late. */
export function usePrepared() {
  const { settings } = useSettings();
  useEffect(() => {
    if (settings.sound) prepareSounds(Object.values(SOUNDS));
  }, [settings.sound]);
}
