import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button, Choice, Toggle } from '@/shared/ui';

import { useCallBack } from './callBack';
import type { Group } from './group';
import { Invite, LineState } from './Invite';
import type { HostLine } from './online';
import { InviteFriend } from './Pairing';
import { NOTHING, useChanging } from './parties';
import { CallBack, Heading, NowPlaying, Pause, People, Scroll, useAddress, useNameOf, votesText, type Frame, type GroupGame } from './parts';
import { forgetPlace } from './saved';
import { Settings } from './Settings';
import { useAwake } from './useAwake';

type Props = { games: GroupGame[]; group: Group; line?: HostLine };

/** On the phone of the host, who connects everyone and picks the games. */
export function HostScreen({ games, group, line, Frame, onClose }: Props & { Frame: Frame; onClose(): void }) {
  'use no memo'; // the group changes by itself; the compiler would keep old names
  useChanging(group);
  useChanging(line ?? NOTHING);
  useAddress(line?.place.code);
  useAwake(true);
  const t = useText();
  const { table } = group;
  const game = table && games.find((g) => g.party.id === table.rules.id);
  const allow = useCallBack(line, game ? t(game.title) : null, line?.place.code);
  const [inviting, setInviting] = useState(false);
  const nameOf = useNameOf(table?.names() ?? []);

  if (line?.elsewhere) {
    const leave = () => {
      table?.stop();
      onClose();
    };
    return (
      <Frame>
        <Scroll>
          <Body testID="party-over">{t('elsewhere')}</Body>
          <Button testID="close-friends" label={t('back')} onPress={leave} />
        </Scroll>
      </Frame>
    );
  }

  const invite = (
    <InviteFriend
      onWire={(wire) => {
        group.welcome(wire);
        setInviting(false);
      }}
      onCancel={() => setInviting(false)}
    />
  );
  const byInternet =
    line && (line.open ? <Invite code={line.place.code} quiet={group.names().length > 1} again={!!table || group.names().length > 1} /> : <LineState line={line} />);

  const outdated = group.outdated && <Body testID="outdated">{t('oldFriend').replace('{name}', group.outdated)}</Body>;

  if (!table || !game) {
    const end = () => {
      group.end();
      line?.end();
      if (line) void forgetPlace();
      onClose();
    };
    return (
      <Frame>
        <Scroll>
          {inviting ? (
            invite
          ) : (
            <>
              {!group.isFull() && byInternet}
              {allow && line?.open && <CallBack onAllow={allow} />}
              {outdated}
              <People names={group.names()} away={group.away()} onRemove={(i) => group.remove(i)} />
              {!group.isFull() && !line && (
                <Button testID="add-friend" quiet={group.names().length > 1} label={t('addFriend')} onPress={() => setInviting(true)} />
              )}
              <NextGame games={games} group={group} />
              <Close alone={group.names().length < 2} onClose={end} />
            </>
          )}
        </Scroll>
      </Frame>
    );
  }

  const toList = () => {
    setInviting(false);
    group.toList();
  };
  const missing = table.missing();
  const whoIsMissing = inviting ? (
    invite
  ) : (
    <>
      <Body testID="waiting">{t('waitingFor').replace('{name}', missing.join(', '))}</Body>
      {outdated}
      {byInternet || <Button testID="connect-again" label={t('connectAgain')} onPress={() => setInviting(true)} />}
      {table.missingSeats().map((seat, i) => (
        <Button
          key={seat}
          quiet
          testID={`take-over-${seat}`}
          label={t('letComputer').replace('{name}', missing[i])}
          onPress={() => group.takeOver(seat)}
        />
      ))}
    </>
  );
  const votes = votesText(t, table.votes(table.mine));

  if (!table.source) {
    const over = table.isOver();
    return (
      <Frame>
        <Scroll>
          <Heading>{t(game.title)}</Heading>
          {over ? <Body testID="game-over">{t('gameIsOver')}</Body> : <NowPlaying names={table.names()} />}
          {over && votes.status && <Body testID="again-status">{votes.status}</Body>}
          {!over && missing.length > 0 && whoIsMissing}
          {over && <Button testID="start-now" label={t('playAgain')} onPress={() => group.again()} />}
          {over ? <Button quiet testID="new-game" label={t('anotherGame')} onPress={toList} /> : <EndGame onEnd={toList} />}
        </Scroll>
      </Frame>
    );
  }
  const { Board } = game.party;
  return (
    <Frame game={game}>
      <Board
        key={table.game}
        source={table.source}
        nameOf={nameOf}
        dealt={table.dealt}
        quit={{ label: t('endGame'), question: t('endAsk'), confirm: t('endGame'), run: toList }}
        again={{ ...votes, ask: () => table.wantAgain(table.mine), now: () => group.again() }}
        exit={{ label: t('anotherGame'), run: toList }}
        pause={
          missing.length > 0 && (
            <Pause>
              {whoIsMissing}
              {!inviting && <Button quiet testID="end-paused" label={t('endGame')} onPress={toList} />}
            </Pause>
          )
        }
      />
    </Frame>
  );
}

/** A button that asks before it does something. */
function Asks(props: { name: string; label: string; question: string; stay: string; onYes(): void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button quiet testID={props.name} label={props.label} onPress={() => setAsking(true)} />;
  return (
    <View style={styles.ask}>
      <Body testID={`${props.name}-question`}>{props.question}</Body>
      <View style={styles.row}>
        <Button quiet testID={`${props.name}-no`} label={props.stay} onPress={() => setAsking(false)} style={styles.half} />
        <Button testID={`${props.name}-yes`} label={props.label} onPress={props.onYes} style={styles.half} />
      </View>
    </View>
  );
}

function EndGame({ onEnd }: { onEnd(): void }) {
  const t = useText();
  return <Asks name="end-game" label={t('endGame')} question={t('endAsk')} stay={t('back')} onYes={onEnd} />;
}

function Close({ alone, onClose }: { alone: boolean; onClose(): void }) {
  const t = useText();
  if (alone) return <Button quiet testID="close-friends" label={t('back')} onPress={onClose} />;
  return <Asks name="close-group" label={t('closeGroup')} question={t('closeGroupAsk')} stay={t('back')} onYes={onClose} />;
}

/** What to play next, by whom, and how. */
function NextGame({ games, group }: Pick<Props, 'games' | 'group'>) {
  'use no memo'; // as above
  const t = useText();
  const { colors, radius } = useTheme();
  const { picked } = group;
  const playing = group.playing();
  const people = playing.filter(Boolean).length;
  const first = group.names()[playing.indexOf(true)];
  return (
    <>
      <View style={styles.group}>
        <Body muted>{t('pickGame')}</Body>
        <View role="radiogroup" aria-label={t('pickGame')} style={styles.games}>
          {games.map(({ title, Icon, party }) => {
            const on = party === picked;
            return (
              <Pressable
                key={party.id}
                testID={`pick-${party.id}`}
                role="radio"
                aria-checked={on}
                onPress={() => group.pick(party)}
                style={[styles.game, { backgroundColor: on ? colors.accent : colors.surface, borderColor: on ? colors.accent : colors.surface, borderRadius: radius }]}
              >
                <View style={[styles.picture, { borderRadius: radius - 4 }]}>
                  <Icon />
                </View>
                <Text style={[styles.title, { color: on ? colors.onAccent : colors.text }]}>{t(title)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {picked && group.mustChoose() && (
        <View testID="who-plays" style={styles.group}>
          <Body muted>{t('whoPlays').replace('{n}', String(picked.most))}</Body>
          {group.names().map((name, i) => (
            <Toggle key={i} testID={`plays-${i}`} label={name} value={playing[i]} onChange={() => group.toggle(i)} />
          ))}
        </View>
      )}
      {picked?.computers && (
        <>
          <Choice
            name="players"
            label={t('howMany')}
            value={String(group.size())}
            onChange={(v) => group.setSize(Number(v))}
            options={Array.from({ length: picked.most - 1 }, (_, i) => String(i + 2))
              .filter((n) => Number(n) >= people)
              .map((n) => ({ value: n, label: n }))}
          />
          <Body muted>{t('playersHint')}</Body>
        </>
      )}
      {group.hasComputer() && (
        <Choice
          name="level"
          label={t('level')}
          value={group.level}
          onChange={(v) => group.setLevel(v)}
          options={[
            { value: 'easy', label: t('easy') },
            { value: 'medium', label: t('medium') },
            { value: 'hard', label: t('hard') },
          ]}
        />
      )}
      {picked && (
        <Settings
          settings={picked.choices}
          players={group.size()}
          picked={group.choices}
          onPick={(choices) => group.setChoices(choices)}
          first={playing[0] ? undefined : first}
        />
      )}
      <Button testID="start" label={t('start')} disabled={!group.canStart()} onPress={() => group.start()} />
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  games: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  game: { flexGrow: 1, flexBasis: '30%', maxWidth: '50%', borderWidth: 3, overflow: 'hidden' },
  picture: { overflow: 'hidden' },
  title: { fontSize: 15, lineHeight: 22, fontWeight: '600', textAlign: 'center', paddingHorizontal: 2, paddingVertical: 6 },
  ask: { gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, paddingHorizontal: 8 },
});
