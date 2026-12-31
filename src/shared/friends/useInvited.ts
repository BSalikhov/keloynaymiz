import { useGlobalSearchParams, useRouter } from 'expo-router';

import { canPlayOnline, codeIn } from './online';

/** The code of a group over the internet in this page's address; it survives the page being closed by the phone. */
export function useInvited(): string | null {
  const { room } = useGlobalSearchParams<{ room?: string }>();
  return canPlayOnline() && typeof room === 'string' ? codeIn(room) : null;
}

export function useSetInvited() {
  const router = useRouter();
  return (code: string | undefined) => router.setParams({ room: code });
}
