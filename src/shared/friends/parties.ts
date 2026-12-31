import { usePathname, useRouter } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';

import { canConnect } from './connection';
import type { Group } from './group';
import { Guest } from './guest';
import type { Identity } from './identity';
import { canPlayOnline, GuestLine, HostLine, type HostPlace } from './online';
import { Changing, type AnyRules } from './party';
import { savePlace } from './saved';

/** This phone's connection: as the host of a group, or as a guest in one. */
export type Party = { group: Group; line?: HostLine } | { guest: Guest; line?: GuestLine };

/** Kept outside the screens, so that looking elsewhere in the app does not end it. */
class Connection extends Changing {
  party: Party | null = null;
  set(party: Party | null) {
    this.party = party;
    this.changed();
  }
}
export const connection = new Connection();

export const canPlayWithFriends = () => canConnect() || canPlayOnline();

export const useChanging = (thing: Changing) => useSyncExternalStore(thing.watch, thing.version, thing.version);
export const NOTHING = new Changing();

export function useParty(): Party | null {
  'use no memo'; // it changes by itself; the compiler would keep an old one
  useChanging(connection);
  const { party } = connection;
  useChanging(party ? ('group' in party ? party.group : party.guest) : NOTHING);
  return party;
}

/** Whether there is a group to go back to. */
export const isConnected = (party: Party | null) => !!party && ('group' in party || !party.guest.isDone());

/** The game that this phone is playing with friends right now. */
export function playingNow(): string | null {
  const { party } = connection;
  if (!party) return null;
  if ('group' in party) return party.group.table?.rules.id ?? null;
  return party.guest.isDone() || party.guest.game === 0 ? null : party.guest.plays;
}

export function hostOnline(group: Group, place: HostPlace | null): Party {
  const line = new HostLine(
    place,
    (wire) => group.welcome(wire),
    (now) => {
      group.online = now;
      void savePlace(now);
    },
  );
  return { group, line };
}

export function joinOnline(find: (game: string) => AnyRules | undefined, code: string, me: Identity): Party {
  const line = new GuestLine(code);
  void savePlace({ code });
  return { guest: new Guest(find, line.wire, me), line };
}

/** When the host starts a game, it opens on a friend's phone wherever in the app they are. */
export function useGameOpens() {
  'use no memo'; // as above
  const party = useParty();
  const router = useRouter();
  const path = usePathname();
  const guest = party && 'guest' in party ? party.guest : null;
  const started = guest?.stage === 'game' && guest.dealt ? guest.sitting : 0;
  const code = party?.line && 'code' in party.line ? party.line.code : undefined;
  useEffect(() => {
    if (started && path !== '/friends') router.dismissTo({ pathname: '/friends', params: code ? { room: code } : {} });
    // Once for each game: after that people may look around.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started]);
}
