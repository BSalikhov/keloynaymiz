import { isSaveOf } from '../duel/mode';
import { isState } from './rules';

export const GAME_ID = 'chess';
export const SAVE_VERSION = 1;
export const isSave = isSaveOf(isState);
