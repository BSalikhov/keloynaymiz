import type { Game } from '../types';
import { Icon } from './Icon';
import { GAME_ID, isSave, SAVE_VERSION } from './save';
import { party, Screen } from './Screen';

export const chess: Game = {
  id: GAME_ID,
  title: 'chess',
  help: 'chessHelp',
  saveVersion: SAVE_VERSION,
  isSave,
  summary: (stats) => ({ label: 'wins', value: stats.won }),
  Icon,
  Screen,
  party,
};
