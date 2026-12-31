import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useText } from '@/shared/i18n';
import { load, save } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Button, Choice, Field, IconButton } from '@/shared/ui';

import { useCallBack } from './callBack';
import { canConnect } from './connection';
import { Guest } from './guest';
import { loadIdentity, saveIdentity, type Identity } from './identity';
import { EnterCode, Invite, LineState } from './Invite';
import { canPlayOnline, forgetPlace, GuestLine, HostLine, loadPlace, savePlace, type HostPlace, type Place } from './online';
import { InviteFriend, JoinHost } from './Pairing';
import { Changing, type Level, type Names, type PartyGame, type Votes } from './party';
import { HostRoom, isSavedRoom, ROOM_VERSION, roomKey, type SavedRoom } from './room';
import { Settings } from './Settings';
import { useAwake } from './useAwake';
import { useInvited, useSetInvited } from './useInvited';

// These screens never look inside a game, so its types do not matter here.
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyGame = PartyGame<any, any, any>;
type AnyRoom = HostRoom<any, any, any>;
type AnyGuest = Guest<any, any, any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

/** By game. Kept outside the screen, so that looking elsewhere in the app does not end it. */
type Party = { room: AnyRoom; line?: HostLine } | { guest: AnyGuest; line?: GuestLine };
const parties = new Map<string, Party>();
export const hasParty = (gameId: string) => parties.has(gameId);
export const canPlayWithFriends = () => canConnect() || canPlayOnline();

function hostOnline(room: AnyRoom, place: HostPlace | null): Party {
  const line = new HostLine(
    place,
    (wire) => room.welcome(wire),
    (now) => {
      room.online = now;
      void savePlace(room.rules.id, now);
    },
  );
  return { room, line };
}

function joinOnline(game: AnyGame, code: string, me: Identity): Party {
  const line = new GuestLine(code);
  void savePlace(game.id, { code });
  return { guest: new Guest(game, line.wire, me), line };
}

const NOTHING = new Changing();

const useChanging = (thing: Changing) => useSyncExternalStore(thing.watch, thing.version, thing.version);

function useNameOf(names: Names) {
  const t = useText();
  const short = names.length > 4; // five names leave little room
  return (seat: number) => names[seat] ?? (short ? `🤖 ${seat}` : `${t('computer')} ${seat}`);
}

export function Friends({ game, onClose }: { game: AnyGame; onClose(): void }) {
  const [party, setParty] = useState(() => parties.get(game.id) ?? null);
  const invited = useInvited();
  const setInvited = useSetInvited();
  const set = (next: NonNullable<typeof party>) => {
    parties.set(game.id, next);
    setParty(next);
  };
  const close = () => {
    parties.delete(game.id);
    if (invited) setInvited(undefined);
    onClose();
  };
  if (party && 'room' in party) return <Host game={game} room={party.room} line={party.line} onClose={close} />;
  if (party) return <Joined game={game} guest={party.guest} line={party.line} onGuest={(guest) => set({ guest })} onClose={close} />;
  return <Door game={game} invited={invited} onParty={set} onClose={close} />;
}

type Where = 'nearby' | 'internet';
const isWhere = (x: unknown): x is Where => x === 'nearby' || x === 'internet';

/** Name, then create or join. */
function Door(props: { game: AnyGame; invited: string | null; onParty(party: Party): void; onClose(): void }) {
  const { game, invited, onParty } = props;
  const t = useText();
  const [me, setMe] = useState<Identity | null>(null);
  const [saved, setSaved] = useState<SavedRoom<unknown> | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [where, setWhere] = useState<Where>('nearby');
  const [joining, setJoining] = useState(false);
  const both = canConnect() && canPlayOnline();
  const online = both ? where === 'internet' : canPlayOnline();

  const goOn = (who: Identity, room: SavedRoom<unknown> | null, last: Place | null) => {
    if (last && !last.key) return onParty(joinOnline(game, last.code, who));
    const hosted = last as HostPlace | null;
    // Between two games nothing is saved but the place, and the friends still wait there.
    if (hosted && room?.online?.code !== hosted.code) return onParty(hostOnline(new HostRoom(game, who), hosted));
    const again = HostRoom.resume(game, room!, who);
    onParty(again.online ? hostOnline(again, again.online) : { room: again });
  };
  /** The game a link leads to; it may be this phone's own. */
  const accept = (code: string, who: Identity, room: SavedRoom<unknown> | null, last: Place | null) =>
    goOn(who, room, [last, room?.online].find((p) => p?.key && p.code === code) ?? { code });

  useEffect(() => {
    let here = true;
    void Promise.all([
      loadIdentity(),
      load(roomKey(game.id), ROOM_VERSION, isSavedRoom<unknown>(game)),
      canPlayOnline() ? loadPlace(game.id) : null,
      load('friends-where', 1, isWhere),
    ]).then(([who, room, last, usually]) => {
      if (!here) return;
      if (invited && who.name.trim()) return accept(invited, who, room, last);
      setMe(who);
      setSaved(room?.online && !canPlayOnline() ? null : room);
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
  const name = <Field testID="my-name" label={t('yourName')} value={me.name} maxLength={12} onChange={(n) => setMe({ ...me, name: n })} />;

  if (invited) {
    return (
      <Scroll>
        <Body>{t('invited')}</Body>
        {name}
        <Button testID="accept-invite" label={t('joinGame')} disabled={!ready} onPress={() => go(() => accept(invited, me, saved, place))} />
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
          <JoinHost onWire={(wire) => onParty({ guest: new Guest(game, wire, me) })} onCancel={cancel} />
        )}
      </Scroll>
    );
  }
  const create = () => {
    const room = new HostRoom(game, me);
    if (!online) void forgetPlace(game.id);
    onParty(online ? hostOnline(room, null) : { room });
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
          label={t('continueFriends')}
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

/** Keeps the code in the page's address while the game goes on. */
function useAddress(code: string | undefined) {
  const invited = useInvited();
  const setInvited = useSetInvited();
  useEffect(() => {
    if (code && code !== invited) setInvited(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
}

const Scroll = ({ children }: { children: ReactNode }) => (
  <ScrollView contentContainerStyle={styles.scroll}>{children}</ScrollView>
);

function People({ names, away = [], onRemove }: { names: Names; away?: number[]; onRemove?(seat: number): void }) {
  const t = useText();
  const { colors } = useTheme();
  const nameOf = useNameOf(names);
  return (
    <View testID="people" style={styles.people}>
      <Body muted>{t('players')}</Body>
      {names.map((_, seat) => (
        <View key={seat} style={[styles.person, { backgroundColor: colors.surface }]}>
          <View style={styles.name}>
            <Body testID={`person-${seat}`}>{nameOf(seat)}</Body>
            {away.includes(seat) && (
              <Body muted testID={`away-${seat}`}>
                {t('away')}
              </Body>
            )}
          </View>
          {onRemove && seat > 0 && (
            <IconButton
              testID={`remove-${seat}`}
              label={`${t('removePlayer')}: ${nameOf(seat)}`}
              symbol="×"
              onPress={() => onRemove(seat)}
            />
          )}
        </View>
      ))}
    </View>
  );
}

function CallBack({ onAllow }: { onAllow(): void }) {
  const t = useText();
  return (
    <>
      <Body muted>{t('callBackWhy')}</Body>
      <Button quiet testID="call-back" label={t('callBackAllow')} onPress={onAllow} />
    </>
  );
}

/** Who wants another game: before a yes, those who are ready; after it, those still to answer. */
function votesText(t: ReturnType<typeof useText>, votes: Votes | null) {
  const names = (votes?.asked ? votes.waiting : votes?.ready) ?? [];
  return {
    asked: !!votes?.asked,
    status: names.length ? t(votes?.asked ? 'waitingFor' : 'readyAgain').replace('{name}', names.join(', ')) : null,
  };
}

function Host({ game, room, line, onClose }: { game: AnyGame; room: AnyRoom; line?: HostLine; onClose(): void }) {
  'use no memo'; // the room changes by itself; the compiler would keep old names
  useChanging(room);
  useChanging(line ?? NOTHING);
  useAddress(line?.place.code);
  const allow = useCallBack(line, game.id, line?.place.code);
  useAwake(true);
  const t = useText();
  const [inviting, setInviting] = useState(false);
  const [level, setLevel] = useState<Level>(room.level);
  const [picked, setPicked] = useState(room.picked);
  const { Board, choices, computers } = game;
  const sizes = Array.from({ length: game.most - 1 }, (_, i) => i + 2).filter((n) => n >= room.people());
  const nameOf = useNameOf(room.names());
  const end = () => {
    room.end();
    line?.end();
    if (line) void forgetPlace(game.id);
    onClose();
  };
  const leave = () => {
    room.engine?.stop();
    onClose();
  };
  const byInternet = line && (line.open ? <Invite gameId={game.id} code={line.place.code} quiet={room.people() > 1} again={!!room.engine} /> : <LineState line={line} />);
  const invite = (
    <InviteFriend
      onWire={(wire) => {
        room.welcome(wire);
        setInviting(false);
      }}
      onCancel={() => setInviting(false)}
    />
  );

  if (line?.elsewhere) {
    return (
      <Scroll>
        <Body testID="party-over">{t('elsewhere')}</Body>
        <Button testID="close-friends" label={t('back')} onPress={leave} />
      </Scroll>
    );
  }

  if (!room.engine) {
    if (inviting) return <Scroll>{invite}</Scroll>;
    return (
      <Scroll>
        {!room.isFull() && byInternet}
        {allow && line?.open && <CallBack onAllow={allow} />}
        <People names={room.names()} away={room.missingSeats()} onRemove={(seat) => room.removePlayer(seat)} />
        {!room.isFull() && !line && (
          <Button testID="add-friend" quiet={room.people() > 1} label={t('addFriend')} onPress={() => setInviting(true)} />
        )}
        {computers && (
          <>
            <Choice
              name="players"
              label={t('howMany')}
              value={String(room.names().length)}
              onChange={(v) => room.setSize(Number(v))}
              options={sizes.map((n) => ({ value: String(n), label: String(n) }))}
            />
            <Body muted>{t('playersHint')}</Body>
          </>
        )}
        {room.hasComputer() && (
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
        )}
        <Settings settings={choices} players={room.names().length} picked={picked} onPick={setPicked} />
        <Button testID="start" label={t('start')} disabled={room.names().length < 2} onPress={() => room.start(level, picked)} />
        <Button quiet testID="close-friends" label={t('back')} onPress={end} />
      </Scroll>
    );
  }

  const missing = room.missing();
  return (
    <Board
      key={room.game}
      source={room.source}
      nameOf={nameOf}
      dealt={room.dealt}
      quit={{ label: t('endGame'), question: t('endAsk'), confirm: t('endGame'), run: end }}
      again={{ ...votesText(t, room.votes(0)), ask: () => room.wantAgain(0), now: () => room.again() }}
      exit={{ label: t('endGame'), run: end }}
      pause={
        missing.length > 0 && (
          <Pause>
            {inviting ? (
              invite
            ) : (
              <>
                <Body testID="waiting">{t('waitingFor').replace('{name}', missing.join(', '))}</Body>
                {byInternet || <Button testID="connect-again" label={t('connectAgain')} onPress={() => setInviting(true)} />}
                {room.missingSeats().map((seat, i) => (
                  <Button
                    key={seat}
                    quiet
                    testID={`take-over-${seat}`}
                    label={t('letComputer').replace('{name}', missing[i])}
                    onPress={() => room.takeOver(seat)}
                  />
                ))}
                <Button quiet testID="end-paused" label={t('endGame')} onPress={end} />
              </>
            )}
          </Pause>
        )
      }
    />
  );
}

function Joined({
  game,
  guest,
  line,
  onGuest,
  onClose,
}: {
  game: AnyGame;
  guest: AnyGuest;
  line?: GuestLine;
  onGuest(guest: AnyGuest): void;
  onClose(): void;
}) {
  'use no memo'; // as above
  useChanging(guest);
  useChanging(line ?? NOTHING);
  useAddress(line?.code);
  const allow = useCallBack(line, game.id, line?.code);
  useAwake(true);
  const t = useText();
  const [scanning, setScanning] = useState(false);
  const { Board } = game;
  const nameOf = useNameOf(guest.names);
  const over = guest.isDone();
  // Another window that took over still needs the place.
  const finished = !!line && over && guest.stage !== 'elsewhere';
  useEffect(() => {
    if (finished) void forgetPlace(game.id);
  }, [finished, game.id]);
  const leave = () => {
    guest.leave();
    if (line) void forgetPlace(game.id);
    onClose();
  };

  if (over) {
    const never = line && guest.names.length === 0;
    return (
      <Scroll>
        <Body testID="party-over">
          {t(guest.stage === 'full' ? 'roomFull' : guest.stage === 'other' ? 'otherGame' : guest.stage === 'elsewhere' ? 'elsewhere' : never ? 'noRoom' : 'roomOver')}
        </Body>
        <Button testID="close-friends" label={t('back')} onPress={onClose} />
      </Scroll>
    );
  }

  const apart = guest.stage === 'lost' || (!!line && guest.names.length === 0); // over the internet it starts apart
  const lost = apart && (
    <>
      {line ? (
        <>
          <LineState line={line} />
          <Button quiet testID="leave" label={t('leaveGame')} onPress={leave} />
        </>
      ) : scanning ? (
        <JoinHost
          onWire={(wire) => void loadIdentity().then((me) => onGuest(new Guest(game, wire, me)))}
          onCancel={() => setScanning(false)}
        />
      ) : (
        <>
          <Body testID="lost">{t('lineLost')}</Body>
          <Button testID="scan-again" label={t('scanAgain')} onPress={() => setScanning(true)} />
          <Button quiet testID="leave" label={t('leaveGame')} onPress={leave} />
        </>
      )}
    </>
  );

  if (guest.game === 0) {
    return (
      <Scroll>
        {lost || (
          <>
            <People names={guest.names} />
            <Body testID="wait-start">{t('waitStart')}</Body>
            {allow && <CallBack onAllow={allow} />}
            <Button quiet testID="leave" label={t('leaveGame')} onPress={leave} />
          </>
        )}
      </Scroll>
    );
  }
  return (
    <Board
      key={guest.sitting}
      source={guest.source}
      nameOf={nameOf}
      dealt={guest.dealt}
      quit={{ label: t('leaveGame'), question: t('leaveAsk'), confirm: t('leaveGame'), run: leave }}
      again={{ ...votesText(t, guest.votes), ask: () => guest.again() }}
      exit={{ label: t('leaveGame'), run: leave }}
      pause={
        lost ? (
          <Pause>{lost}</Pause>
        ) : guest.missing.length ? (
          <Pause>
            <Body testID="waiting">{t('waitingFor').replace('{name}', guest.missing.join(', '))}</Body>
          </Pause>
        ) : null
      }
    />
  );
}

function Pause({ children }: { children: ReactNode }) {
  const { colors, dark } = useTheme();
  return (
    <ScrollView
      style={[styles.pause, { backgroundColor: dark ? 'rgba(15,24,20,0.94)' : 'rgba(233,239,232,0.94)' }]}
      contentContainerStyle={styles.pauseBody}
    >
      <View style={[styles.pauseCard, { borderColor: colors.accent, backgroundColor: colors.background }]}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: 12, paddingBottom: 24 },
  people: { gap: 8 },
  person: {
    minHeight: 52,
    borderRadius: 16,
    paddingLeft: 16,
    paddingRight: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: { flexShrink: 1, paddingVertical: 6 },
  pause: { flex: 1, borderRadius: 16 },
  pauseBody: { flexGrow: 1, justifyContent: 'center' },
  pauseCard: { gap: 12, padding: 16, borderWidth: 2, borderRadius: 20 },
});
