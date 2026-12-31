import { useEffect, useState, type ComponentType } from 'react';

import { canPlayWithFriends, Friends, hasParty } from '@/shared/friends/Friends';
import type { BoardProps } from '@/shared/friends/party';
import { useInvited } from '@/shared/friends/useInvited';
import { HelpButton } from '@/shared/HelpButton';
import { useText, type TextKey } from '@/shared/i18n';
import { load, remove, save } from '@/shared/storage';
import { Page } from '@/shared/ui';

import { saveKey } from '../types';
import type { MatchProps } from './MatchFrame';
import type { Mode, Save, Side } from './mode';
import { duelParty, type DuelRules, type Update } from './party';
import { Play } from './Play';
import { Setup } from './Setup';

/** Makes the whole screen of a board game for two: setup, playing on this phone, and friends on their own. */
export function duelScreen<State extends { turn: Side }, Move>(game: {
  title: TextKey;
  rules: DuelRules<State, Move>;
  saveVersion: number;
  isSave(x: unknown): x is Save<State>;
  Match: ComponentType<MatchProps<Update<State, Move>, Move>>;
}) {
  const { title, rules, saveVersion, isSave, Match } = game;
  const KEY = saveKey(rules.id);

  /** Against a friend on another phone. */
  function FriendsMatch({ nameOf, dealt: _dealt, ...board }: BoardProps<Update<State, Move>, Move>) {
    const t = useText();
    const other = 1 - board.source.current().me;
    return <Match {...board} waitText={t('theirTurn').replace('{name}', nameOf(other))} />;
  }
  const party = { ...duelParty(rules), Board: FriendsMatch };

  return function Screen() {
    const t = useText();
    const [saved, setSaved] = useState<Save<State> | null | 'loading'>('loading');
    const invited = useInvited() !== null;
    const [friends, setFriends] = useState(() => hasParty(rules.id) || invited);

    useEffect(() => {
      void load(KEY, saveVersion, isSave).then(setSaved);
    }, []);

    const start = (mode: Mode) => {
      const next = { state: rules.newGame(), mode };
      void save(KEY, saveVersion, next);
      setSaved(next);
    };
    const leave = () => {
      void remove(KEY);
      setSaved(null);
    };

    return (
      <Page title={t(title)} scroll={saved === null && !friends} right={<HelpButton gameId={rules.id} />}>
        {friends ? (
          <Friends game={party} onClose={() => setFriends(false)} />
        ) : saved === 'loading' ? null : saved ? (
          <Play rules={rules} saveVersion={saveVersion} Match={Match} initial={saved} onNewGame={leave} />
        ) : (
          <Setup sideLabel={rules.sideLabel} onStart={start} onFriends={canPlayWithFriends() ? () => setFriends(true) : null} />
        )}
      </Page>
    );
  };
}
