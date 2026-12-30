import { useLocalSearchParams } from 'expo-router';

import { findGame } from '@/games/registry';
import { NoGame } from '@/shared/NoGame';

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = findGame(id);
  return game ? <game.Screen /> : <NoGame />;
}
