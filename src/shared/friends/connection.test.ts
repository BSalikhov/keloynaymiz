import { wireOver } from './connection';

const channel = () => ({ readyState: 'open', send: jest.fn(), onclose: null as null | (() => void) });
const peer = () => ({ close: jest.fn() });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function line() {
  const [c, a, b] = [channel(), peer(), peer()];
  const over = wireOver([a, b] as unknown as RTCPeerConnection[]);
  over.choose(c as unknown as RTCDataChannel, a as unknown as RTCPeerConnection);
  return { c, a, b, over, wire: over.wire };
}

test('words that come before anyone listens are kept, in order', () => {
  const { over, wire } = line();
  over.hear('{"n":1}');
  over.hear('{"n":2}');
  const heard: unknown[] = [];
  wire.onMessage = (m) => heard.push(m);
  over.hear('{"n":3}');
  expect(heard).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
});

test('a quiet line counts as gone, and as back when it is heard again', () => {
  const { over, wire } = line();
  const states: boolean[] = [];
  wire.onOnline = (on) => states.push(on);
  jest.advanceTimersByTime(5000);
  over.hear('{"beat":1}');
  jest.advanceTimersByTime(5000);
  expect(states).toEqual([]);
  jest.advanceTimersByTime(4000);
  expect(states).toEqual([false]);
  over.hear('{"beat":1}');
  expect(states).toEqual([false, true]);
  wire.close();
});

test('the unused way is closed, and only the first choice counts', () => {
  const { a, b, over } = line();
  expect(over.choose(channel() as unknown as RTCDataChannel, b as unknown as RTCPeerConnection)).toBe(false);
  jest.advanceTimersByTime(3500);
  expect(b.close).toHaveBeenCalled();
  expect(a.close).not.toHaveBeenCalled();
});

test('rubbish on the line is ignored', () => {
  const { over, wire } = line();
  const heard: unknown[] = [];
  wire.onMessage = (m) => heard.push(m);
  over.hear('not json');
  over.hear('null');
  expect(heard).toEqual([]);
});
