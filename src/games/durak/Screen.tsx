import { useEffect, useState } from 'react';

import { HelpButton } from '@/shared/HelpButton';
import { useText } from '@/shared/i18n';
import { load, remove, save } from '@/shared/storage';
import { Button, Choice, Page } from '@/shared/ui';

import { saveKey } from '../types';
import type { Level } from './ai';
import { Play } from './Play';
import { newGame } from './rules';
import { GAME_ID, isSave, SAVE_VERSION, type Save } from './save';

const KEY = saveKey(GAME_ID);

export function Screen() {
  const t = useText();
  const [game, setGame] = useState<Save | null | 'loading'>('loading');
  const [deal, setDeal] = useState(0); // tells one game from the next; 0 is a saved one

  useEffect(() => {
    void load(KEY, SAVE_VERSION, isSave).then(setGame);
  }, []);

  const start = (opponents: number, level: Level) => {
    const next = { state: newGame(opponents + 1, Math.random), level };
    void save(KEY, SAVE_VERSION, next);
    setGame(next);
    setDeal((n) => n + 1);
  };
  const leave = () => {
    void remove(KEY);
    setGame(null);
  };

  return (
    <Page title={t('durak')} scroll={game === null} right={<HelpButton gameId={GAME_ID} />}>
      {game === 'loading' ? null : game ? (
        <Play
          key={deal}
          initial={game}
          dealt={deal > 0}
          onNewGame={leave}
          onAgain={() => start(game.state.hands.length - 1, game.level)}
        />
      ) : <Setup onStart={start} />}
    </Page>
  );
}

function Setup({ onStart }: { onStart(opponents: number, level: Level): void }) {
  const t = useText();
  const [opponents, setOpponents] = useState<'1' | '2' | '3'>('1');
  const [level, setLevel] = useState<Level>('easy');
  return (
    <>
      <Choice
        name="opponents"
        label={t('opponents')}
        value={opponents}
        onChange={(v) => setOpponents(v)}
        options={[
          { value: '1', label: '1' },
          { value: '2', label: '2' },
          { value: '3', label: '3' },
        ]}
      />
      <Choice
        name="level"
        label={t('level')}
        value={level}
        onChange={(v) => setLevel(v)}
        options={[
          { value: 'easy', label: t('easy') },
          { value: 'medium', label: t('medium') },
          { value: 'hard', label: t('hard') },
        ]}
      />
      <Button testID="start" label={t('start')} onPress={() => onStart(Number(opponents), level)} />
    </>
  );
}
