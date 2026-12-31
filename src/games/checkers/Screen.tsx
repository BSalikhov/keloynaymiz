import { duelScreen } from '../duel/duelScreen';
import { Match } from './Match';
import { checkersRules } from './party';
import { isSave, SAVE_VERSION } from './save';

export const { Screen, party } = duelScreen({ title: 'checkers', rules: checkersRules, saveVersion: SAVE_VERSION, isSave, Match });
