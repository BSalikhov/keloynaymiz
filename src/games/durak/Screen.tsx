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
import { MOST_PLAYERS, newGame } from './rules';
import { GAME_ID, isSave, SAVE_VERSION, type Save } from './save';

const PARTY = { ...durakParty, Board: Round };
const KEY = saveKey(GAME_ID);
const SIZES = Array.from({ length: MOST_PLAYERS - 1 }, (_, i) => String(i + 2));

export function Screen() {
  const t = useText();
  const [game, setGame] = useState<Save | null | 'loading'>('loading');
  const [friends, setFriends] = useState(() => hasParty(GAME_ID));
  const [deal, setDeal] = useState(0); // tells one game from the next; 0 is a saved one

  useEffect(() => {
    void load(KEY, SAVE_VERSION, isSave).then(setGame);
  }, []);

  const start = (players: number, level: Level, passing: boolean) => {
    const next = { state: newGame(players, Math.random, passing), level };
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
          onAgain={() => start(game.state.hands.length, game.level, game.state.passing !== false)}
        />
      ) : (
        <Setup onStart={start} onFriends={canConnect() ? () => setFriends(true) : null} />
      )}
    </Page>
  );
}

function Setup(props: { onStart(players: number, level: Level, passing: boolean): void; onFriends: (() => void) | null }) {
  const { onStart, onFriends } = props;
  const t = useText();
  const [players, setPlayers] = useState('2');
  const [passing, setPassing] = useState<'on' | 'off'>('on');
  const [level, setLevel] = useState<Level>('easy');
  return (
    <>
      <Choice
        name="players"
        label={t('howMany')}
        value={players}
        onChange={(v) => setPlayers(v)}
        options={SIZES.map((n) => ({ value: n, label: n }))}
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
      <Choice
        name="passing"
        label={t('passing')}
        value={passing}
        onChange={(v) => setPassing(v)}
        options={[
          { value: 'on', label: t('on') },
          { value: 'off', label: t('off') },
        ]}
      />
      <Button testID="start" label={t('start')} onPress={() => onStart(Number(players), level, passing === 'on')} />
      {onFriends && <Button quiet testID="friends" label={t('friendsPlay')} onPress={onFriends} />}
    </>
  );
}
