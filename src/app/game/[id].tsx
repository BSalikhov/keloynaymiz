import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { findGame } from '@/games/registry';
import { playingNow } from '@/shared/friends/parties';
import { useInvited } from '@/shared/friends/useInvited';
import { NoGame } from '@/shared/NoGame';

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = findGame(id);
  const room = useInvited();
  // A game with friends goes on where the friends are. The previous version kept its code in this page's address.
  const [away] = useState(() => (room ? { room } : playingNow() === id ? {} : null));
  if (away) return <Redirect href={{ pathname: '/friends', params: away }} />;
  return game ? <game.Screen /> : <NoGame />;
}
