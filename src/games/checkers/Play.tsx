import { useEffect, useState } from 'react';

import type { Source } from '@/shared/friends/party';
import { useText } from '@/shared/i18n';
import { recordStats, remove, save } from '@/shared/storage';

import { saveKey } from '../types';
import { Match } from './Match';
import { checkersParty, CheckersRunner, type Update } from './party';
import { result, type Move, type State } from './rules';
import { GAME_ID, SAVE_VERSION, type Mode, type Save } from './save';

const KEY = saveKey(GAME_ID);
const ME = 0;

/** Saves the position right away, before it is animated. */
function store(state: State, mode: Mode) {
  const end = result(state);
  if (end === null) return void save(KEY, SAVE_VERSION, { state, mode });
  void remove(KEY);
  if (mode.kind === 'computer') void recordStats(GAME_ID, { played: 1, won: end === mode.human ? 1 : 0 });
}

/** A game on this phone, against the computer or a friend beside you. */
function localGame({ state, mode }: Save) {
  const shows = new Set<(update: Update) => void>();
  const alone = mode.kind === 'computer';
  const runner = new CheckersRunner({
    state: { board: state, white: alone && mode.human === 'b' ? 1 : 0 },
    level: alone ? mode.level : 'easy',
    isComputer: (seat) => alone && seat !== ME,
    onMove: (before, move, after, by) => {
      store(after.board, mode);
      shows.forEach((show) => show(checkersParty.updateFor(ME, before, move, after, by)));
    },
  });
  const source: Source<Update, Move> = {
    current: () => checkersParty.still(ME, runner.state),
    listen: (show) => {
      shows.add(show);
      return () => {
        shows.delete(show);
      };
    },
    act: (move) => void runner.play(alone || runner.state.board.turn === 'w' ? ME : 1, move),
  };
  return { runner, source };
}

export function Play({ initial, onNewGame }: { initial: Save; onNewGame(): void }) {
  const t = useText();
  const [{ runner, source }] = useState(() => localGame(initial));

  useEffect(() => {
    runner.start();
    return () => runner.stop();
  }, [runner]);

  return (
    <Match
      source={source}
      shared={initial.mode.kind === 'friend'}
      waitText={t('thinking')}
      quit={{ label: t('newGame'), question: t('newGameAsk'), confirm: t('startOver'), run: onNewGame }}
      exit={{ label: t('newGame'), run: onNewGame }}
    />
  );
}
