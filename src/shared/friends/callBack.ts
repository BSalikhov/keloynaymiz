import { useEffect, useState } from 'react';

import { useText } from '@/shared/i18n';

import { linkTo, pushKey, type GuestLine, type HostLine } from './online';

/** On iPhones this exists only in the app on the home screen. */
const canCallBack = () =>
  typeof Notification !== 'undefined' && typeof PushManager !== 'undefined' && 'serviceWorker' in navigator;

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Where the server can reach this phone when the app is closed. */
async function subscribe(): Promise<string> {
  const { pushManager } = await navigator.serviceWorker.ready;
  const key = bytes(await pushKey());
  const known = await pushManager.getSubscription();
  if (known) {
    const its = new Uint8Array(known.options.applicationServerKey ?? new ArrayBuffer(0));
    if (its.length === key.length && its.every((b, i) => b === key[i])) return known.endpoint;
    await known.unsubscribe();
  }
  return (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).endpoint;
}

/**
 * Lets the server call this phone back to a game over the internet.
 * Returns what to run when the person agrees, or null when there is nothing to ask.
 */
export function useCallBack(line: HostLine | GuestLine | undefined, gameId: string, code: string | undefined) {
  const t = useText();
  const [permission, setPermission] = useState(() => (canCallBack() ? Notification.permission : 'denied'));
  const [title, body] = [t(gameId as 'durak' | 'checkers' | 'chess'), t('comeBack')];

  const ready = !!line && !!code && permission === 'granted';
  const open = !!line?.open;

  // Already here, whatever the network does.
  useEffect(() => {
    if (!ready) return;
    const clear = async () => (await (await navigator.serviceWorker.ready).getNotifications()).forEach((n) => n.close());
    clear().catch(() => {});
  }, [ready, open]);

  // Again each time the line is back, because without a network it fails.
  useEffect(() => {
    if (!ready || !open) return;
    const prepare = async () => {
      const note = await caches.open('call-back');
      await note.put('/note', new Response(JSON.stringify({ title, body, url: linkTo(gameId, code) })));
      line.callBackAt(await subscribe());
    };
    prepare().catch(() => {}); // the game works without it
  }, [ready, open, line, code, title, body, gameId]);

  if (!line || permission !== 'default') return null;
  return () => void Notification.requestPermission().then(setPermission, () => setPermission('denied'));
}
