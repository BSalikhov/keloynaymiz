import { checkers } from './checkers';
import type { Game } from './types';

/** Add a game here and it appears on the home screen. */
export const games: Game[] = [checkers];

export const findGame = (id: string): Game | undefined => games.find((g) => g.id === id);
