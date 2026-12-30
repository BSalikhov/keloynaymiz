import { useEffect, useState } from 'react';

import { HelpButton } from '@/shared/HelpButton';
import { useText } from '@/shared/i18n';
import { load, remove } from '@/shared/storage';
import { Page } from '@/shared/ui';

import { saveKey } from '../types';
import { LevelList } from './LevelList';
import { Play } from './Play';
import { GAME_ID, loadStars, saveStars, SAVE_VERSION, withResult, type Stars } from './progress';
import { isState, newLevel, type State } from './rules';

/** `fresh`: no move made yet, so nothing is saved. `run` tells one try from the next. */
type Current = { state: State; fresh: boolean; run: number };

export function Screen() {
  const t = useText();
  const [stars, setStars] = useState<Stars | null>(null);
  const [current, setCurrent] = useState<Current | null>(null);

  useEffect(() => {
    void Promise.all([load(saveKey(GAME_ID), SAVE_VERSION, isState), loadStars()]).then(([saved, loaded]) => {
      if (saved) setCurrent({ state: saved, fresh: false, run: 0 });
      setStars(loaded);
    });
  }, []);

  const start = (level: number) =>
    setCurrent((c) => ({ state: newLevel(level, Math.random), fresh: true, run: (c?.run ?? 0) + 1 }));

  const leave = () => {
    void remove(saveKey(GAME_ID));
    setCurrent(null);
  };

  const finish = (level: number, won: number) => {
    const next = withResult(stars ?? [], level, won);
    setStars(next);
    void saveStars(next);
  };

  return (
    <Page
      title={current ? `${t('stage')} ${current.state.level}` : t('colors')}
      scroll={!current}
      right={<HelpButton gameId={GAME_ID} />}>
      {stars === null ? null : current ? (
        <Play key={current.run} initial={current.state} fresh={current.fresh} onStart={start} onLeave={leave} onFinish={finish} />
      ) : (
        <LevelList stars={stars} onPick={start} />
      )}
    </Page>
  );
}
