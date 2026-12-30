import type { Game } from '../types';
import { Icon } from './Icon';
import { isState } from './rules';
import { GAME_ID, SAVE_VERSION, Screen } from './Screen';

export const game2048: Game = {
  id: GAME_ID,
  title: 'title2048',
  help: 'help2048',
  saveVersion: SAVE_VERSION,
  isSave: isState,
  summary: (stats) => ({ label: 'best', value: stats.best }),
  Icon,
  Screen,
};
