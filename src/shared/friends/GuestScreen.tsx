import { useEffect, useState } from 'react';

import { useText } from '@/shared/i18n';
import { Body, Button } from '@/shared/ui';

import { useCallBack } from './callBack';
import { Guest } from './guest';
import { loadIdentity } from './identity';
import { LineState } from './Invite';
import type { GuestLine } from './online';
import { JoinHost } from './Pairing';
import { NOTHING, useChanging } from './parties';
import {
  CallBack,
  Heading,
  NowPlaying,
  Pause,
  People,
  Scroll,
  useAddress,
  useNameOf,
  votesText,
  type Frame,
  type GroupGame,
} from './parts';
import { forgetPlace } from './saved';
import { useAwake } from './useAwake';

/** On a friend's phone. */
export function GuestScreen(props: {
  games: GroupGame[];
  guest: Guest;
  line?: GuestLine;
  Frame: Frame;
  onGuest(guest: Guest): void;
  onClose(): void;
}) {
  'use no memo'; // the guest changes by itself; the compiler would keep an old state
  const { games, guest, line, Frame, onGuest, onClose } = props;
  useChanging(guest);
  useChanging(line ?? NOTHING);
  useAddress(line?.code);
  const t = useText();
  const find = (id: string) => games.find((g) => g.party.id === id)?.party;
  const game = games.find((g) => g.party.id === guest.plays);
  const allow = useCallBack(line, game ? t(game.title) : null, line?.code);
  useAwake(true);
  const [scanning, setScanning] = useState(false);
  const nameOf = useNameOf(guest.names);
  const over = guest.isDone();
  // Another window that took over still needs the place.
  const finished = !!line && over && guest.stage !== 'elsewhere';
  useEffect(() => {
    if (finished) void forgetPlace();
  }, [finished]);
  const leave = () => {
    guest.leave();
    if (line) void forgetPlace();
    onClose();
  };

  if (over) {
    const never = line && guest.names.length === 0;
    return (
      <Frame>
        <Scroll>
          <Body testID="party-over">
            {t(
              guest.stage === 'full'
                ? 'roomFull'
                : guest.stage === 'other'
                  ? 'oldApp'
                  : guest.stage === 'elsewhere'
                    ? 'elsewhere'
                    : never
                      ? 'noRoom'
                      : 'roomOver',
            )}
          </Body>
          <Button testID="close-friends" label={t('back')} onPress={onClose} />
        </Scroll>
      </Frame>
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
          onWire={(wire) => void loadIdentity().then((me) => onGuest(new Guest(find, wire, me)))}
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

  if (guest.game === 0 || !game) {
    return (
      <Frame>
        <Scroll>
          {lost || (
            <>
              {guest.stage === 'waits' ? (
                <>
                  {game && <Heading>{t(game.title)}</Heading>}
                  <NowPlaying names={guest.players} />
                  <Body muted>{t('nextTime')}</Body>
                </>
              ) : (
                <Body testID="wait-start">{t('waitStart')}</Body>
              )}
              <People names={guest.names} />
              {allow && <CallBack onAllow={allow} />}
              <Button quiet testID="leave" label={t('leaveGame')} onPress={leave} />
            </>
          )}
        </Scroll>
      </Frame>
    );
  }
  const { Board } = game.party;
  return (
    <Frame game={game}>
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
    </Frame>
  );
}
