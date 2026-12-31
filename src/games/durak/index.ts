import type { Game } from '../types';
import { Icon } from './Icon';
import { durakParty } from './party';
import { Round } from './Round';
import { GAME_ID, isSave, SAVE_VERSION } from './save';
import { Screen } from './Screen';

export const durak: Game = {
  id: GAME_ID,
  title: 'durak',
  help: 'durakHelp',
  saveVersion: SAVE_VERSION,
  isSave,
  summary: (stats) => ({ label: 'wins', value: stats.won }),
  Icon,
  Screen,
  party: { ...durakParty, Board: Round },
};
