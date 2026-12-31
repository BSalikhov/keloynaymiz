import { useEffect, useState } from 'react';

import { useText } from '@/shared/i18n';
import { load, save } from '@/shared/storage';
import { Body, Button, Choice, Field } from '@/shared/ui';

import { canConnect } from './connection';
import { Group } from './group';
import { Guest } from './guest';
import { loadIdentity, saveIdentity, type Identity } from './identity';
import { EnterCode } from './Invite';
import { canPlayOnline, type HostPlace, type Place } from './online';
import { JoinHost } from './Pairing';
import { hostOnline, joinOnline, type Party } from './parties';
import { Scroll } from './parts';
import type { AnyRules } from './party';
import { forgetPlace, loadLast, type SavedGame } from './saved';

type Where = 'nearby' | 'internet';
const isWhere = (x: unknown): x is Where => x === 'nearby' || x === 'internet';

/** Name, then create or join. */
export function Door(props: {
  games: AnyRules[];
  /** The game that people came from. */
  first?: AnyRules;
  invited: string | null;
  onParty(party: Party): void;
  onClose(): void;
}) {
  const { games, first, invited, onParty } = props;
  const t = useText();
  const [me, setMe] = useState<Identity | null>(null);
  const [saved, setSaved] = useState<SavedGame | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [where, setWhere] = useState<Where>('nearby');
  const [joining, setJoining] = useState(false);
  const both = canConnect() && canPlayOnline();
  const online = both ? where === 'internet' : canPlayOnline();

  const find = (id: string) => games.find((g) => g.id === id);
  const newGroup = (who: Identity) => {
    const group = new Group(who);
    if (first) group.pick(first);
    return group;
  };
  /** The people of the last group over the internet are still there, but no game was going on. */
  const between = (game: SavedGame | null, last: Place | null) => !!last && (!last.key || game?.online?.code !== last.code);
  const goOn = (who: Identity, game: SavedGame | null, last: Place | null) => {
    if (last && !last.key) return onParty(joinOnline(find, last.code, who));
    if (between(game, last)) return onParty(hostOnline(newGroup(who), last as HostPlace));
    const group = Group.resume(find(game!.plays)!, game!, who);
    onParty(group.online ? hostOnline(group, group.online) : { group });
  };
  /** The group a link leads to; it may be this phone's own. */
  const accept = (code: string, who: Identity, game: SavedGame | null, last: Place | null) =>
    goOn(who, game, [last, game?.online].find((p) => p?.key && p.code === code) ?? { code });

  useEffect(() => {
    let here = true;
    void Promise.all([
      loadIdentity(),
      loadLast(games, first?.id),
      load('friends-where', 1, isWhere),
    ]).then(([who, { saved: game, place }, usually]) => {
      if (!here) return;
      const last = canPlayOnline() ? place : null;
      if (invited && who.name.trim()) return accept(invited, who, game, last);
      setMe(who);
      setSaved(game?.online && !canPlayOnline() ? null : game);
      setPlace(last);
      if (usually) setWhere(usually);
    });
    return () => {
      here = false;
    };
    // Once, when the door opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!me) return null;
  const ready = me.name.trim() !== '';
  const go = (then: () => void) => {
    void saveIdentity(me);
    then();
  };
  const name = (
    <Field testID="my-name" label={t('yourName')} value={me.name} maxLength={12} onChange={(n) => setMe({ ...me, name: n })} />
  );

  if (invited) {
    return (
      <Scroll>
        <Body>{t('invited')}</Body>
        {name}
        <Button
          testID="accept-invite"
          label={t('joinGame')}
          disabled={!ready}
          onPress={() => go(() => accept(invited, me, saved, place))}
        />
        <Button quiet testID="close-friends" label={t('back')} onPress={props.onClose} />
      </Scroll>
    );
  }
  if (joining) {
    const cancel = () => setJoining(false);
    return (
      <Scroll>
        {online ? (
          <EnterCode onCode={(code) => accept(code, me, saved, place)} onCancel={cancel} />
        ) : (
          <JoinHost onWire={(wire) => onParty({ guest: new Guest(find, wire, me) })} onCancel={cancel} />
        )}
      </Scroll>
    );
  }
  const create = () => {
    if (!online) void forgetPlace();
    onParty(online ? hostOnline(newGroup(me), null) : { group: newGroup(me) });
  };
  const last = !!(saved || place);
  return (
    <Scroll>
      {both && (
        <Choice
          name="where"
          label={t('where')}
          value={where}
          onChange={(now) => {
            setWhere(now);
            void save('friends-where', 1, now);
          }}
          options={[
            { value: 'nearby', label: t('nearby') },
            { value: 'internet', label: t('byInternet') },
          ]}
        />
      )}
      <Body muted>{t(online ? 'internetHint' : 'friendsHint')}</Body>
      {name}
      {last && (
        <Button
          testID="continue-friends"
          label={t(between(saved, place) ? 'returnFriends' : 'continueFriends')}
          disabled={!ready}
          onPress={() => go(() => goOn(me, saved, place))}
        />
      )}
      <Button quiet={last} testID="create-game" label={t('createGame')} disabled={!ready} onPress={() => go(create)} />
      <Button quiet testID="join-game" label={t('joinGame')} disabled={!ready} onPress={() => go(() => setJoining(true))} />
      <Button quiet testID="close-friends" label={t('back')} onPress={props.onClose} />
    </Scroll>
  );
}
