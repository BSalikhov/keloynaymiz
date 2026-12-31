import type { ComponentType } from 'react';

import type { AnyGame } from '@/shared/friends/party';
import type { TextKey } from '@/shared/i18n';
import type { Stats } from '@/shared/storage';

export type Game = {
  id: string;
  title: TextKey;
  help: TextKey;
  /** An unfinished game is stored under `save:<id>` with this version. */
  saveVersion: number;
  isSave(x: unknown): boolean;
  /** The one number shown on the home screen. */
  summary(stats: Stats): { label: TextKey; value: number };
  /** Picture for the home tile; fills its parent. */
  Icon: ComponentType;
  Screen: ComponentType;
  /** How it is played with friends on their own phones, if it is. */
  party?: AnyGame;
};

export const saveKey = (gameId: string) => `save:${gameId}`;
