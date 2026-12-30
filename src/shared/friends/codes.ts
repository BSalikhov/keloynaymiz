// A WebRTC description squeezed small enough for a QR code.
// Learned from public/test.html, which was tried on real phones.

const VERSION = 'KN1';
const MOST_ADDRESSES = 3;
/** Where iPhone and older Android hotspots keep themselves. */
const USUAL_HOTSPOTS = ['172.20.10.1', '192.168.43.1'];

export type Kind = 'offer' | 'answer';
type Way = { sdp(myAddresses: string[]): string };
export type Code = { kind: Kind; ways: Way[] };

const field = (sdp: string, name: string) => sdp.match(new RegExp(`^a=${name}:(.+)$`, 'm'))?.[1].trim() ?? '';

/** "address port" for each place this phone can be reached. */
export const addressesIn = (sdp: string): string[] => [
  ...new Set([...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)].map((m) => `${m[1]} ${m[2]}`)),
];

function packOne(kind: Kind, sdp: string): string {
  // IPv4 first; those are what hotspots hand out.
  const places = addressesIn(sdp).sort((a, b) => Number(a.includes(':')) - Number(b.includes(':')));
  const print = (field(sdp, 'fingerprint').split(' ')[1] ?? '').replace(/:/g, '');
  const parts = [VERSION, kind === 'offer' ? 'O' : 'A', field(sdp, 'ice-ufrag'), field(sdp, 'ice-pwd'), print];
  return [...parts, places.slice(0, MOST_ADDRESSES).join(',')].join('|');
}

/** One code for all the ways of connecting that are tried at once. */
export const pack = (kind: Kind, sdps: string[]) => sdps.map((sdp) => packOne(kind, sdp)).join('~');

function unpackOne(text: string): (Way & { kind: Kind }) | null {
  const [version, what, ufrag, pwd, print, places] = text.split('|');
  const fine =
    version === VERSION &&
    (what === 'O' || what === 'A') &&
    /^[\w+/]{4,}$/.test(ufrag ?? '') &&
    /^[\w+/]{20,}$/.test(pwd ?? '') &&
    /^([0-9A-F]{2}){32}$/i.test(print ?? '') &&
    /^([\w.:-]+ \d+(,|$))*$/.test(places ?? '-');
  if (!fine) return null;
  const kind = what === 'O' ? 'offer' : 'answer';
  const given = places ? places.split(',') : [];
  return {
    kind,
    sdp: (mine) => {
      // The phone that makes the hotspot often cannot name its own address. The others can work it out:
      // it is usually the first one of their network.
      const ports = [...new Set(given.map((p) => p.split(' ')[1]))];
      const doors = [...new Set([...mine.map((ip) => ip.replace(/\d+$/, '1')), ...USUAL_HOTSPOTS])].filter((d) => !mine.includes(d));
      const guesses = ports.flatMap((port) => doors.map((d) => `${d} ${port}`)).filter((g) => !given.includes(g));
      return [
        'v=0',
        'o=- 1 2 IN IP4 127.0.0.1',
        's=-',
        't=0 0',
        'a=group:BUNDLE 0',
        'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
        'c=IN IP4 0.0.0.0',
        ...[...given, ...guesses.slice(0, 12)].map((p, i) => `a=candidate:${i + 1} 1 udp ${2122260223 - i * 256} ${p} typ host`),
        `a=ice-ufrag:${ufrag}`,
        `a=ice-pwd:${pwd}`,
        'a=ice-options:trickle',
        `a=fingerprint:sha-256 ${print.match(/../g)!.join(':')}`,
        `a=setup:${kind === 'offer' ? 'actpass' : 'active'}`,
        'a=mid:0',
        'a=sctp-port:5000',
        'a=max-message-size:262144',
        '',
      ].join('\r\n');
    },
  };
}

export function unpack(text: string): Code | null {
  const ways = text.trim().split('~').map(unpackOne);
  const first = ways[0];
  return first && ways.every((w) => w?.kind === first.kind) ? { kind: first.kind, ways: ways as Way[] } : null;
}
