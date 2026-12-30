import { load, save } from '@/shared/storage';

/** Who this phone's owner is to friends. The id lets them come back to their seat. */
export type Identity = { id: string; name: string };

const isIdentity = (x: unknown): x is Identity => {
  const me = x as Identity | null;
  return typeof me === 'object' && me !== null && typeof me.id === 'string' && me.id !== '' && typeof me.name === 'string';
};

const newId = () => Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 8)).join('');

export async function loadIdentity(): Promise<Identity> {
  const known = await load('me', 1, isIdentity);
  if (known) return known;
  const me = { id: newId(), name: '' };
  void save('me', 1, me);
  return me;
}

export const saveIdentity = (me: Identity) => save('me', 1, me);
