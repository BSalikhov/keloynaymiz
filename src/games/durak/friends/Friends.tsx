import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { loadIdentity, saveIdentity, type Identity } from '@/shared/friends/identity';
import { InviteFriend, JoinHost } from '@/shared/friends/Pairing';
import { useAwake } from '@/shared/friends/useAwake';
import { useText } from '@/shared/i18n';
import { load } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Button, Choice, Field, IconButton } from '@/shared/ui';

import type { Level } from '../ai';
import { Round } from '../Round';
import { Guest } from './guest';
import { HostRoom, isSavedRoom, ROOM_KEY, type SavedRoom } from './host';
import type { Changing, Names } from './messages';

/** Kept outside the screen, so that looking elsewhere in the app does not end the game. */
let party: { room: HostRoom } | { guest: Guest } | null = null;
export const hasParty = () => party !== null;

const useChanging = (thing: Changing) => useSyncExternalStore(thing.watch, thing.version, thing.version);

function useNameOf(names: Names) {
  const t = useText();
  const short = names.length > 4; // five names leave little room
  return (seat: number) => names[seat] ?? (short ? `🤖 ${seat}` : `${t('computer')} ${seat}`);
}

export function Friends({ onClose }: { onClose(): void }) {
  const [, setCount] = useState(0);
  const set = (next: typeof party) => {
    party = next;
    setCount((n) => n + 1);
  };
  const close = () => {
    party = null;
    onClose();
  };
  if (party && 'room' in party) return <Host room={party.room} onClose={close} />;
  if (party) return <Joined guest={party.guest} onGuest={(guest) => set({ guest })} onClose={close} />;
  return <Door onRoom={(room) => set({ room })} onGuest={(guest) => set({ guest })} onClose={onClose} />;
}

/** Name, then create or join. */
function Door(props: { onRoom(room: HostRoom): void; onGuest(guest: Guest): void; onClose(): void }) {
  const t = useText();
  const [me, setMe] = useState<Identity | null>(null);
  const [saved, setSaved] = useState<SavedRoom | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    void loadIdentity().then(setMe);
    void load(ROOM_KEY, 1, isSavedRoom).then(setSaved);
  }, []);

  if (!me) return null;
  if (joining) {
    return (
      <Scroll>
        <JoinHost onWire={(wire) => props.onGuest(new Guest(wire, me))} onCancel={() => setJoining(false)} />
      </Scroll>
    );
  }
  const ready = me.name.trim() !== '';
  const go = (then: () => void) => {
    void saveIdentity(me);
    then();
  };
  return (
    <Scroll>
      <Body muted>{t('friendsHint')}</Body>
      <Field testID="my-name" label={t('yourName')} value={me.name} maxLength={12} onChange={(name) => setMe({ ...me, name })} />
      {saved && (
        <Button
          testID="continue-friends"
          label={t('continueFriends')}
          disabled={!ready}
          onPress={() => go(() => props.onRoom(HostRoom.resume(saved, me)))}
        />
      )}
      <Button
        quiet={!!saved}
        testID="create-game"
        label={t('createGame')}
        disabled={!ready}
        onPress={() => go(() => props.onRoom(new HostRoom(me)))}
      />
      <Button quiet testID="join-game" label={t('joinGame')} disabled={!ready} onPress={() => go(() => setJoining(true))} />
      <Button quiet testID="close-friends" label={t('back')} onPress={props.onClose} />
    </Scroll>
  );
}

const Scroll = ({ children }: { children: ReactNode }) => (
  <ScrollView contentContainerStyle={styles.scroll}>{children}</ScrollView>
);

function People({ names, onRemove }: { names: Names; onRemove?(seat: number): void }) {
  const t = useText();
  const { colors } = useTheme();
  const nameOf = useNameOf(names);
  return (
    <View testID="people" style={styles.people}>
      <Body muted>{t('players')}</Body>
      {names.map((_, seat) => (
        <View key={seat} style={[styles.person, { backgroundColor: colors.surface }]}>
          <Body testID={`person-${seat}`}>{nameOf(seat)}</Body>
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

function Host({ room, onClose }: { room: HostRoom; onClose(): void }) {
  'use no memo'; // the room changes by itself; the compiler would keep old names
  useChanging(room);
  useAwake(true);
  const t = useText();
  const [inviting, setInviting] = useState(false);
  const [level, setLevel] = useState<Level>(room.level);
  const nameOf = useNameOf(room.names());
  const end = () => {
    room.end();
    onClose();
  };
  const invite = (
    <InviteFriend
      onWire={(wire) => {
        room.welcome(wire);
        setInviting(false);
      }}
      onCancel={() => setInviting(false)}
    />
  );

  if (!room.engine) {
    if (inviting) return <Scroll>{invite}</Scroll>;
    return (
      <Scroll>
        <People names={room.names()} onRemove={(seat) => room.removePlayer(seat)} />
        {!room.isFull() && (
          <>
            <Button
              testID="add-friend"
              quiet={room.names().length > 1}
              label={t('addFriend')}
              onPress={() => setInviting(true)}
            />
            <Button quiet testID="add-computer" label={t('addComputer')} onPress={() => room.addComputer()} />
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
        <Button testID="start" label={t('start')} disabled={room.names().length < 2} onPress={() => room.start(level)} />
        <Button quiet testID="close-friends" label={t('back')} onPress={end} />
      </Scroll>
    );
  }

  const missing = room.missing();
  return (
    <Round
      key={room.game}
      source={room.source}
      nameOf={nameOf}
      dealt={room.dealt}
      quit={{ label: t('endGame'), question: t('endAsk'), confirm: t('endGame'), run: end }}
      again={() => room.again()}
      exit={{ label: t('endGame'), run: end }}
      pause={
        missing.length > 0 && (
          <Pause>
            {inviting ? (
              invite
            ) : (
              <>
                <Body testID="waiting">{t('waitingFor').replace('{name}', missing.join(', '))}</Body>
                <Button testID="connect-again" label={t('connectAgain')} onPress={() => setInviting(true)} />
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

function Joined({ guest, onGuest, onClose }: { guest: Guest; onGuest(guest: Guest): void; onClose(): void }) {
  'use no memo'; // as above
  useChanging(guest);
  useAwake(true);
  const t = useText();
  const [scanning, setScanning] = useState(false);
  const nameOf = useNameOf(guest.names);
  const leave = () => {
    guest.leave();
    onClose();
  };

  if (guest.stage === 'full' || guest.stage === 'over') {
    return (
      <Scroll>
        <Body testID="party-over">{t(guest.stage === 'full' ? 'roomFull' : 'roomOver')}</Body>
        <Button testID="close-friends" label={t('back')} onPress={onClose} />
      </Scroll>
    );
  }

  const lost = guest.stage === 'lost' && (
    <>
      {scanning ? (
        <JoinHost
          onWire={(wire) => void loadIdentity().then((me) => onGuest(new Guest(wire, me)))}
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
            <Button quiet testID="leave" label={t('leaveGame')} onPress={leave} />
          </>
        )}
      </Scroll>
    );
  }
  return (
    <Round
      key={guest.game}
      source={guest.source}
      nameOf={nameOf}
      dealt
      quit={{ label: t('leaveGame'), question: t('leaveAsk'), confirm: t('leaveGame'), run: leave }}
      again={null}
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
  pause: { flex: 1, borderRadius: 16 },
  pauseBody: { flexGrow: 1, justifyContent: 'center' },
  pauseCard: { gap: 12, padding: 16, borderWidth: 2, borderRadius: 20 },
});
