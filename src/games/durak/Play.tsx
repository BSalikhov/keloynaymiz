import { useEffect, useState } from 'react';

import { useText } from '@/shared/i18n';
import { recordStats, remove, save } from '@/shared/storage';

import { saveKey } from '../types';
import { Engine, still, updateFor, type Update } from './engine';
import { Round } from './Round';
import { outcome } from './rules';
import { GAME_ID, ME, SAVE_VERSION, type Save } from './save';

const KEY = saveKey(GAME_ID);

/** One person against computers, on this phone. */
function localGame({ state, level }: Save) {
  const listeners = new Set<(update: Update) => void>();
  const engine = new Engine({
    state,
    level,
    isComputer: (seat) => seat !== ME,
    onMove: (before, action, after, by) => {
      const end = outcome(after);
      if (end === null) {
        void save(KEY, SAVE_VERSION, { state: after, level });
      } else {
        void remove(KEY);
        void recordStats(GAME_ID, { played: 1, won: end !== ME && end !== 'draw' ? 1 : 0 });
      }
      listeners.forEach((show) => show(updateFor(ME, before, action, after, by)));
    },
  });
  return {
    engine,
    source: {
      current: () => still(ME, engine.state),
      listen: (show: (update: Update) => void) => {
        listeners.add(show);
        return () => listeners.delete(show);
      },
      act: (action: Parameters<Engine['play']>[1]) => void engine.play(ME, action),
    },
  };
}

export function Play(props: {
  initial: Save;
  /** A new game, so the first hand is dealt from the deck. */
  dealt: boolean;
  onNewGame(): void;
  onAgain(): void;
}) {
  const { initial, dealt, onNewGame, onAgain } = props;
  const t = useText();
  const [{ engine, source }] = useState(() => localGame(initial));
  const many = initial.state.hands.length > 4; // long names would not fit

  useEffect(() => {
    engine.start();
    return () => engine.stop();
  }, [engine]);

  return (
    <Round
      source={source}
      nameOf={(seat) => (many ? `🤖 ${seat}` : `${t('computer')} ${seat}`)}
      dealt={dealt}
      quit={{ label: t('newGame'), question: t('newGameAsk'), confirm: t('startOver'), run: onNewGame }}
      again={{ ask: onAgain }}
      exit={{ label: t('changeSetup'), run: onNewGame }}
    />
  );
}
