import { useEffect, useState } from 'react';

import { canPlayWithFriends, Friends, hasParty } from '@/shared/friends/Friends';
import { usual, type Picked } from '@/shared/friends/party';
import { Settings } from '@/shared/friends/Settings';
import { useInvited } from '@/shared/friends/useInvited';
import { HelpButton } from '@/shared/HelpButton';
import { useText } from '@/shared/i18n';
import { load, remove, save } from '@/shared/storage';
import { Button, Choice, Page } from '@/shared/ui';

import { saveKey } from '../types';
import type { Level } from './ai';
import { durakParty } from './party';
import { Play } from './Play';
import { Round } from './Round';
import { MOST_PLAYERS, type State } from './rules';
import { GAME_ID, isSave, SAVE_VERSION, type Save } from './save';

const PARTY = { ...durakParty, Board: Round };
const KEY = saveKey(GAME_ID);
const SIZES = Array.from({ length: MOST_PLAYERS - 1 }, (_, i) => String(i + 2));

export function Screen() {
  const t = useText();
  const [game, setGame] = useState<Save | null | 'loading'>('loading');
  const invited = useInvited() !== null;
  const [friends, setFriends] = useState(() => hasParty(GAME_ID) || invited);
  const [deal, setDeal] = useState(0); // tells one game from the next; 0 is a saved one

  useEffect(() => {
    void load(KEY, SAVE_VERSION, isSave).then(setGame);
  }, []);

  const start = (players: number, level: Level, picked: Picked, before: State | null = null) => {
    const next = { state: durakParty.deal(players, picked, before), level };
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
          onAgain={() => start(game.state.hands.length, game.level, {}, game.state)}
        />
      ) : (
        <Setup onStart={start} onFriends={canPlayWithFriends() ? () => setFriends(true) : null} />
      )}
    </Page>
  );
}

function Setup(props: { onStart(players: number, level: Level, picked: Picked): void; onFriends: (() => void) | null }) {
  const { onStart, onFriends } = props;
  const t = useText();
  const [players, setPlayers] = useState('2');
  const [picked, setPicked] = useState(() => usual(durakParty.choices));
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
      <Settings settings={durakParty.choices} players={Number(players)} picked={picked} onPick={setPicked} />
      <Button testID="start" label={t('start')} onPress={() => onStart(Number(players), level, picked)} />
      {onFriends && <Button quiet testID="friends" label={t('friendsPlay')} onPress={onFriends} />}
    </>
  );
}
