import { load, remove, save } from '@/shared/storage';

import { isPlace, type HostPlace, type Place } from './online';
import type { AnyRules, Level, PartyRules, Person } from './party';

export type Kind = 'host' | 'friend' | 'computer';

/** The game that a host's phone was running, so that a closed app can go on with it. */
export type SavedGame<State = unknown> = {
  plays: string;
  state: State;
  level: Level;
  /** By seat. A friend whose seat the computer has taken over keeps their id, so they can come back. */
  players: (Person & { kind: Kind })[];
  online?: HostPlace;
};

const GAME = 'friends';
const PLACE = 'online';
const VERSION = 1;
// The previous version had a connection for each game, and saved each of them.
const oldGame = (id: string) => `friends:${id}`;
const oldPlace = (id: string) => `online:${id}`;

export const isSavedGame =
  <State>(game: Pick<PartyRules<State, never, unknown>, 'isState' | 'seats'>) =>
  (x: unknown): x is Omit<SavedGame<State>, 'plays'> => {
    const r = x as SavedGame<State> | null;
    return (
      typeof r === 'object' &&
      r !== null &&
      game.isState(r.state) &&
      ['easy', 'medium', 'hard'].includes(r.level) &&
      (r.online === undefined || (isPlace(r.online) && !!r.online.key)) &&
      Array.isArray(r.players) &&
      r.players.length === game.seats(r.state) &&
      r.players.every(
        (p) => typeof p?.id === 'string' && typeof p.name === 'string' && ['host', 'friend', 'computer'].includes(p.kind),
      )
    );
  };

export const saveGame = (game: SavedGame) => save(GAME, VERSION, game);
export const forgetGame = () => remove(GAME);
/** Where the last group over the internet is, so that a closed app can find its way back. */
export const savePlace = (place: Place) => save(PLACE, VERSION, place);
export const forgetPlace = () => remove(PLACE);

export type Last = { saved: SavedGame | null; place: Place | null };

/** What was going on when the app was closed. `first` is the game to look for first among those of the previous version. */
export async function loadLast(games: AnyRules[], first?: string): Promise<Last> {
  const isKnown = (x: unknown): x is SavedGame => {
    const rules = games.find((g) => g.id === (x as SavedGame | null)?.plays);
    return !!rules && isSavedGame(rules)(x);
  };
  const [saved, place] = await Promise.all([load(GAME, VERSION, isKnown), load(PLACE, VERSION, isPlace)]);
  if (saved || place) return { saved, place };

  for (const rules of [...games].sort((a, b) => Number(b.id === first) - Number(a.id === first))) {
    const [game, where] = await Promise.all([
      load(oldGame(rules.id), VERSION, isSavedGame(rules)),
      load(oldPlace(rules.id), VERSION, isPlace),
    ]);
    if (!game && !where) continue;
    // It moves to where this version looks. Others stay, and are found once this one is over.
    const moved = game && { ...game, plays: rules.id };
    if (moved) void saveGame(moved);
    if (where) void savePlace(where);
    void remove(oldGame(rules.id));
    void remove(oldPlace(rules.id));
    return { saved: moved, place: where };
  }
  return { saved: null, place: null };
}
