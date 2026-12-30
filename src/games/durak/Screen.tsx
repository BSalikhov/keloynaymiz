import { useEffect, useState } from 'react';

import { canConnect } from '@/shared/friends/connection';
import { Friends, hasParty } from '@/shared/friends/Friends';
import { HelpButton } from '@/shared/HelpButton';
import { useText } from '@/shared/i18n';
import { load, remove, save } from '@/shared/storage';
import { Button, Choice, Page } from '@/shared/ui';

import { saveKey } from '../types';
import type { Level } from './ai';
import { durakParty } from './party';
import { Play } from './Play';
import { Round } from './Round';
import { newGame } from './rules';
import { GAME_ID, isSave, SAVE_VERSION, type Save } from './save';

const PARTY = { ...durakParty, Board: Round };
const KEY = saveKey(GAME_ID);

export function Screen() {
  const t = useText();
  const [game, setGame] = useState<Save | null | 'loading'>('loading');
  const [friends, setFriends] = useState(() => hasParty(GAME_ID));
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
    <Page title={t('durak')} scroll={game === null && !friends} right={<HelpButton gameId={GAME_ID} />}>
      {friends ? (
        <Friends game={PARTY} onClose={() => setFriends(false)} />
      ) : game === 'loading' ? null : game ? (
        <Play
          key={deal}
          initial={game}
          dealt={deal > 0}
          onNewGame={leave}
          onAgain={() => start(game.state.hands.length - 1, game.level)}
        />
      ) : (
        <Setup onStart={start} onFriends={canConnect() ? () => setFriends(true) : null} />
      )}
    </Page>
  );
}

function Setup(props: { onStart(opponents: number, level: Level): void; onFriends: (() => void) | null }) {
  const { onStart, onFriends } = props;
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
      {onFriends && <Button quiet testID="friends" label={t('friendsPlay')} onPress={onFriends} />}
    </>
  );
}
