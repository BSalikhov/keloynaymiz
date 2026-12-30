import { game2048 } from './2048';
import { checkers } from './checkers';
import { colors } from './colors';
import { durak } from './durak';
import type { Game } from './types';

/** Add a game here and it appears on the home screen. */
export const games: Game[] = [checkers, game2048, colors, durak];

export const findGame = (id: string): Game | undefined => games.find((g) => g.id === id);
