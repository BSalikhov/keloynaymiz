import { useLocalSearchParams, useRouter } from 'expo-router';

import { findGame, groupGames } from '@/games/registry';
import { Friends } from '@/shared/friends/Friends';
import { useGoBack } from '@/shared/ui';

/** Playing with friends: one connection for all games. `game` is the one that people came from. */
export default function FriendsScreen() {
  const { game } = useLocalSearchParams<{ game?: string }>();
  const router = useRouter();
  const goBack = useGoBack();
  const first = game && findGame(game) ? game : undefined;
  return (
    <Friends
      games={groupGames}
      first={first}
      onClose={() => (first ? router.replace({ pathname: '/game/[id]', params: { id: first } }) : goBack())}
    />
  );
}
