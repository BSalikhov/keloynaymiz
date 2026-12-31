import { isSaveOf } from '../duel/mode';
import { isState } from './rules';

export const GAME_ID = 'checkers';
export const SAVE_VERSION = 1;
export const isSave = isSaveOf(isState);
