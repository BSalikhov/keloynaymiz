import type { Game } from '../types';
import { Icon } from './Icon';
import { LEVELS } from './levels';
import { GAME_ID, SAVE_VERSION } from './progress';
import { isState } from './rules';
import { Screen } from './Screen';

export const colors: Game = {
  id: GAME_ID,
  title: 'colors',
  help: 'colorsHelp',
  saveVersion: SAVE_VERSION,
  isSave: isState,
  // `best` is the highest level won, so the next one is up.
  summary: (stats) => ({ label: 'stage', value: Math.min(stats.best + 1, LEVELS.length) }),
  Icon,
  Screen,
};
