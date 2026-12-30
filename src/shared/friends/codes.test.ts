import { pack, unpack } from './codes';

const SDP = (candidates: string[]) =>
  [
    'v=0', 'a=ice-ufrag:abcd', 'a=ice-pwd:pw/+0123456789012345678', `a=fingerprint:sha-256 ${Array(32).fill('AB').join(':')}`,
    ...candidates, '',
  ].join('\r\n');
const host = (ip: string, port: number) => `a=candidate:1 1 udp 2113937151 ${ip} ${port} typ host generation 0`;

test('a code carries what the other phone needs', () => {
  const code = pack('offer', [SDP([host('192.168.1.5', 5001)]), SDP([host('x-1.local', 5002)])]);
  const back = unpack(code)!;
  expect(back.kind).toBe('offer');
  expect(back.ways).toHaveLength(2);
  const sdp = back.ways[0].sdp([]);
  expect(sdp).toContain('a=ice-ufrag:abcd\r\n');
  expect(sdp).toContain('a=ice-pwd:pw/+0123456789012345678\r\n');
  expect(sdp).toContain(`a=fingerprint:sha-256 ${Array(32).fill('AB').join(':')}`);
  expect(sdp).toContain(' 192.168.1.5 5001 typ host');
  expect(sdp).toContain('a=setup:actpass');
  expect(back.ways[1].sdp([])).toContain(' x-1.local 5002 typ host');
  expect(unpack(pack('answer', [SDP([])]))!.ways[0].sdp([])).toContain('a=setup:active');
});

test('the hotspot’s own address is guessed from this phone’s, on every port the other gave', () => {
  const back = unpack(pack('offer', [SDP([host('10.99.1.2', 5001)])]))!;
  const sdp = back.ways[0].sdp(['192.168.77.23']);
  expect(sdp).toContain(' 192.168.77.1 5001 typ host');
  expect(sdp).toContain(' 172.20.10.1 5001 typ host'); // iPhone hotspots
  expect(sdp).not.toContain('192.168.77.23');
});

test('codes stay small, IPv4 first', () => {
  const many = [1, 2, 3, 4, 5].map((n) => host(`fe80::${n}`, 6000 + n)).concat(host('192.168.1.5', 5001));
  const code = pack('offer', [SDP(many), SDP(many)]);
  expect(code.length).toBeLessThan(420);
  expect(code).toContain('192.168.1.5 5001');
});

test('anything else is refused', () => {
  for (const text of ['', 'https://example.com', 'KN1|X|a|b|c|d', 'KN1|O|a', 'KN1|O|a|b|zz|', `KN1|O|a|b|${'AB'.repeat(32)}|bad stuff\r\na=x`]) {
    expect(unpack(text)).toBeNull();
  }
});
