import { useEffect, useState, type ComponentType } from 'react';

import type { Source } from '@/shared/friends/party';
import { useText } from '@/shared/i18n';
import { recordStats, remove, save } from '@/shared/storage';

import { saveKey } from '../types';
import type { MatchProps } from './MatchFrame';
import type { Save, Side } from './mode';
import { duelParty, type DuelRules, type Update } from './party';

const ME = 0;

/** A game on this phone, against the computer or a friend beside you. */
function localGame<State extends { turn: Side }, Move>(rules: DuelRules<State, Move>, saveVersion: number, { state, mode }: Save<State>) {
  const party = duelParty(rules);
  const shows = new Set<(update: Update<State, Move>) => void>();
  const alone = mode.kind === 'computer';

  /** Saves the position right away, before it is animated. */
  const store = (board: State) => {
    const end = rules.result(board);
    if (end === null) return void save(saveKey(rules.id), saveVersion, { state: board, mode });
    void remove(saveKey(rules.id));
    if (alone) void recordStats(rules.id, { played: 1, won: end === mode.human ? 1 : 0 });
  };

  const runner = party.run({
    state: { board: state, white: alone && mode.human === 'b' ? 1 : 0 },
    level: alone ? mode.level : 'easy',
    isComputer: (seat) => alone && seat !== ME,
    onMove: (before, move, after, by) => {
      store(after.board);
      shows.forEach((show) => show(party.updateFor(ME, before, move, after, by)));
    },
  });
  const source: Source<Update<State, Move>, Move> = {
    current: () => party.still(ME, runner.state),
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

export function Play<State extends { turn: Side }, Move>(props: {
  rules: DuelRules<State, Move>;
  saveVersion: number;
  Match: ComponentType<MatchProps<Update<State, Move>, Move>>;
  initial: Save<State>;
  onNewGame(): void;
}) {
  const { rules, saveVersion, Match, initial, onNewGame } = props;
  const t = useText();
  const [{ runner, source }] = useState(() => localGame(rules, saveVersion, initial));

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
