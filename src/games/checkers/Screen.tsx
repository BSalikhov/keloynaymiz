import { useEffect, useState } from 'react';

import { canConnect } from '@/shared/friends/connection';
import { Friends, hasParty } from '@/shared/friends/Friends';
import type { BoardProps } from '@/shared/friends/party';
import { HelpButton } from '@/shared/HelpButton';
import { useText } from '@/shared/i18n';
import { load, remove, save } from '@/shared/storage';
import { Page } from '@/shared/ui';

import { saveKey } from '../types';
import { Match } from './Match';
import { checkersParty, type Update } from './party';
import { Play } from './Play';
import { newGame, type Move } from './rules';
import { GAME_ID, isSave, SAVE_VERSION, type Mode, type Save } from './save';
import { Setup } from './Setup';

const KEY = saveKey(GAME_ID);

/** Against a friend on another phone. */
function FriendsMatch({ nameOf, dealt: _dealt, ...board }: BoardProps<Update, Move>) {
  const t = useText();
  const other = 1 - board.source.current().me;
  return <Match {...board} waitText={t('theirTurn').replace('{name}', nameOf(other))} />;
}

const PARTY = { ...checkersParty, Board: FriendsMatch };

export function Screen() {
  const t = useText();
  const [game, setGame] = useState<Save | null | 'loading'>('loading');
  const [friends, setFriends] = useState(() => hasParty(GAME_ID));

  useEffect(() => {
    void load(KEY, SAVE_VERSION, isSave).then(setGame);
  }, []);

  const start = (mode: Mode) => {
    const next = { state: newGame(), mode };
    void save(KEY, SAVE_VERSION, next);
    setGame(next);
  };
  const leave = () => {
    void remove(KEY);
    setGame(null);
  };

  return (
    <Page title={t('checkers')} scroll={game === null && !friends} right={<HelpButton gameId={GAME_ID} />}>
      {friends ? (
        <Friends game={PARTY} onClose={() => setFriends(false)} />
      ) : game === 'loading' ? null : game ? (
        <Play initial={game} onNewGame={leave} />
      ) : (
        <Setup onStart={start} onFriends={canConnect() ? () => setFriends(true) : null} />
      )}
    </Page>
  );
}
