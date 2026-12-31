import { duelScreen } from '../duel/duelScreen';
import { Match } from './Match';
import { chessRules } from './party';
import { isSave, SAVE_VERSION } from './save';

export const Screen = duelScreen({ title: 'chess', rules: chessRules, saveVersion: SAVE_VERSION, isSave, Match });
