import { Platform } from 'react-native';

import { cameraIsOn, closeCamera, openCamera } from './camera';
import { addressesIn, pack, type Code } from './codes';
import type { Wire } from './wire';

const GATHER_MS = 3000;
const CONNECT_MS = 25_000;
const BEAT_MS = 2000;
const QUIET_MS = 6000; // this long without a sound counts as gone
const SETTLE_MS = 3000;

export const canConnect = () => Platform.OS === 'web' && typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const newPeer = () => new RTCPeerConnection({ iceServers: [] });

function gathered(pc: RTCPeerConnection) {
  return new Promise<void>((done) => {
    const check = () => pc.iceGatheringState === 'complete' && done();
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(done, GATHER_MS);
    check();
  });
}

/**
 * Two ways are tried at once, because phones differ. First with the camera off: browsers then listen
 * everywhere but hide the address. Then with it on: they give real addresses but listen only there.
 */
async function prepare(way: number) {
  if (way === 1) await openCamera().catch(() => {});
  else if (cameraIsOn()) {
    closeCamera();
    await pause(400);
  }
}

/** A wire over whichever of the connections is chosen in the end. */
export function wireOver(peers: RTCPeerConnection[]) {
  let line: RTCDataChannel | null = null;
  let heard = Date.now();
  let online = true;
  let beat: ReturnType<typeof setInterval> | undefined;
  let listener: Wire['onMessage'] | null = null;
  const early: unknown[] = []; // the other phone may speak before anyone here listens
  const wire: Wire = {
    send: (message) => {
      if (line?.readyState === 'open') line.send(JSON.stringify(message));
    },
    close: () => {
      clearInterval(beat);
      // Let the last message out first.
      setTimeout(() => peers.forEach((pc) => pc.close()), 300);
    },
    get onMessage() {
      return listener ?? (() => {});
    },
    set onMessage(listen) {
      listener = listen;
      for (const message of early.splice(0)) listen(message);
    },
    onOnline: () => {},
  };
  const setOnline = (now: boolean) => {
    if (now === online) return;
    online = now;
    wire.onOnline(now);
  };
  return {
    wire,
    choose(channel: RTCDataChannel, pc: RTCPeerConnection) {
      if (line) return false;
      line = channel;
      heard = Date.now();
      channel.onclose = () => {
        clearInterval(beat);
        setOnline(false);
      };
      beat = setInterval(() => {
        wire.send({ beat: 1 });
        if (Date.now() - heard > QUIET_MS) setOnline(false);
      }, BEAT_MS);
      setTimeout(() => peers.forEach((other) => other !== pc && other.close()), SETTLE_MS);
      return true;
    },
    hear(text: string) {
      heard = Date.now();
      setOnline(true);
      let message: { beat?: number; use?: number } | null;
      try {
        message = JSON.parse(text);
      } catch {
        return;
      }
      if (!message || message.beat || message.use) return;
      if (listener) listener(message);
      else early.push(message);
    },
  };
}

export type Invitation = {
  code: string;
  /** Takes the friend's code; fails when the phones cannot reach each other. */
  accept(answer: Code): Promise<Wire>;
  cancel(): void;
};

/** The host's side: one invitation for each friend. */
export async function invite(): Promise<Invitation> {
  const peers = [newPeer(), newPeer()];
  const over = wireOver(peers);
  const opened = new Promise<Wire>((done) =>
    peers.forEach((pc) => {
      const channel = pc.createDataChannel('game');
      channel.onmessage = (e) => over.hear(e.data);
      channel.onopen = () => {
        // The host picks the way, and says so on it.
        if (!over.choose(channel, pc)) return;
        channel.send(JSON.stringify({ use: 1 }));
        done(over.wire);
      };
    }),
  );
  for (const [way, pc] of peers.entries()) {
    await prepare(way);
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
  }
  const mine = ownAddresses(peers);
  return {
    code: pack('offer', peers.map((pc) => pc.localDescription!.sdp)),
    accept: async (answer) => {
      for (const [i, pc] of peers.entries()) {
        if (answer.ways[i]) await pc.setRemoteDescription({ type: 'answer', sdp: answer.ways[i].sdp(mine) });
      }
      return Promise.race([
        opened,
        pause(CONNECT_MS).then(() => {
          throw new Error('not connected');
        }),
      ]);
    },
    cancel: () => peers.forEach((pc) => pc.close()),
  };
}

const ownAddresses = (peers: RTCPeerConnection[]) => [
  ...new Set(
    peers
      .flatMap((pc) => addressesIn(pc.localDescription?.sdp ?? ''))
      .map((place) => place.split(' ')[0])
      .filter((ip) => /^\d+(\.\d+){3}$/.test(ip)),
  ),
];

/** The friend's side: the code to show the host, and the wire once the host has scanned it. */
export async function answer(offer: Code): Promise<{ code: string; wire: Promise<Wire>; cancel(): void }> {
  // The camera is on now, so this phone's address can be read; it tells where the hotspot is.
  const look = newPeer();
  look.createDataChannel('look');
  await look.setLocalDescription(await look.createOffer());
  await gathered(look);
  const mine = ownAddresses([look]);
  look.close();

  const peers = offer.ways.map(newPeer);
  const over = wireOver(peers);
  const wire = new Promise<Wire>((done) =>
    peers.forEach((pc) => {
      pc.ondatachannel = ({ channel }) => {
        channel.onmessage = (e) => {
          if (over.choose(channel, pc)) done(over.wire); // the first word comes on the way the host has picked
          over.hear(e.data);
        };
      };
    }),
  );
  for (const [way, pc] of peers.entries()) {
    await prepare(way);
    await pc.setRemoteDescription({ type: 'offer', sdp: offer.ways[way].sdp(mine) });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
  }
  return {
    code: pack('answer', peers.map((pc) => pc.localDescription!.sdp)),
    wire,
    cancel: () => peers.forEach((pc) => pc.close()),
  };
}
