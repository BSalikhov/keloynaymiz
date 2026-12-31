import { useEffect, useState } from 'react';

import { HelpButton } from '@/shared/HelpButton';
import { useText } from '@/shared/i18n';
import { Page } from '@/shared/ui';

import { Door } from './Door';
import { GuestScreen } from './GuestScreen';
import { HostScreen } from './HostScreen';
import { connection, useParty } from './parties';
import type { Frame, GroupGame } from './parts';
import { useInvited } from './useInvited';

const InPage: Frame = ({ game, children }) => {
  const t = useText();
  return (
    <Page title={t(game?.title ?? 'withFriends')} scroll={false} right={game && <HelpButton gameId={game.party.id} />}>
      {children}
    </Page>
  );
};

/** Everything about playing with friends: connecting, choosing a game, and the games themselves. */
export function Friends({ games, first, onClose }: { games: GroupGame[]; first?: string; onClose(): void }) {
  'use no memo'; // the party changes by itself
  const party = useParty();
  const invited = useInvited();
  const rules = games.map((g) => g.party);
  const wanted = rules.find((g) => g.id === first);
  const [closed, setClosed] = useState(false);
  const close = () => {
    setClosed(true); // or the door would see the code in the address and join again
    connection.set(null);
    onClose();
  };

  // Coming from a game with a group already there: that game is picked.
  useEffect(() => {
    if (wanted && party && 'group' in party && !party.group.table) party.group.pick(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (closed) return null;
  if (!party)
    return (
      <InPage>
        <Door games={rules} first={wanted} invited={invited} onParty={(next) => connection.set(next)} onClose={close} />
      </InPage>
    );
  if ('group' in party) return <HostScreen games={games} group={party.group} line={party.line} Frame={InPage} onClose={close} />;
  return (
    <GuestScreen
      games={games}
      guest={party.guest}
      line={party.line}
      Frame={InPage}
      onGuest={(guest) => connection.set({ guest })}
      onClose={close}
    />
  );
}
