import { useRouter } from 'expo-router';

/** From a game to the friends, with that game picked. Going back from there leads home, or here if nobody connected. */
export function useOpenFriends(gameId: string) {
  const router = useRouter();
  return () => router.replace({ pathname: '/friends', params: { game: gameId } });
}
