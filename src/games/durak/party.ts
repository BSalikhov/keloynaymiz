import type { PartyRules } from '@/shared/friends/party';

import { Engine, still, updateFor, type Update } from './engine';
import { isState, MOST_PLAYERS, newGame, outcome, type Action, type State } from './rules';
import { GAME_ID } from './save';

export const durakParty: PartyRules<State, Action, Update> = {
  id: GAME_ID,
  most: MOST_PLAYERS,
  computers: true,
  choices: [
    {
      id: 'attackers',
      label: 'whoAttacks',
      from: 4,
      options: [
        { value: 'sides', label: 'sides' },
        { value: 'all', label: 'everyone' },
      ],
    },
    {
      id: 'passing',
      label: 'passing',
      options: [
        { value: 'on', label: 'on' },
        { value: 'off', label: 'off' },
      ],
    },
  ],
  // A room picked up again no longer knows what was chosen, but its last game does.
  deal: (players, picked, before) =>
    newGame(players, Math.random, before ?? { passing: picked.passing !== 'off', neighbours: picked.attackers !== 'all' }),
  isState,
  seats: (state) => state.hands.length,
  isOver: (state) => outcome(state) !== null,
  run: (setup) => new Engine(setup),
  still,
  updateFor,
  atRest: (update) => ({ ...update, by: null, closing: null }),
};
