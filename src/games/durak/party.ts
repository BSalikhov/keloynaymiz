import type { PartyRules } from '@/shared/friends/party';

import { Engine, still, updateFor, type Update } from './engine';
import { isState, MOST_PLAYERS, newGame, outcome, type Action, type State } from './rules';
import { GAME_ID } from './save';

export const durakParty: PartyRules<State, Action, Update> = {
  id: GAME_ID,
  most: MOST_PLAYERS,
  computers: true,
  deal: (players) => newGame(players, Math.random),
  isState,
  seats: (state) => state.hands.length,
  isOver: (state) => outcome(state) !== null,
  run: (setup) => new Engine(setup),
  still,
  updateFor,
  atRest: (update) => ({ ...update, by: null, closing: null }),
};
