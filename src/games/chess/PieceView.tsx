import Svg, { Circle, Path } from 'react-native-svg';

import type { Kind, Side } from './rules';
import { shapes } from './shapes';

const LOOK = {
  w: { fill: '#FBF8EE', edge: '#1B2022', line: '#1B2022' },
  b: { fill: '#23282B', edge: '#0B0D0E', line: '#DDE6D2' },
};

/** A piece that fills its parent. */
export function PieceView({ side, kind }: { side: Side; kind: Kind }) {
  const { fill, edge, line } = LOOK[side];
  const { body, lines } = shapes[kind];
  return (
    <Svg viewBox="0 0 100 100" width="100%" height="100%">
      {side === 'b' && body.map((d) => <Path key={d} d={d} fill="none" stroke={line} strokeWidth={8} strokeLinejoin="round" />)}
      {body.map((d) => (
        <Path key={d} d={d} fill={fill} stroke={edge} strokeWidth={3.5} strokeLinejoin="round" />
      ))}
      <Path d={lines} fill="none" stroke={line} strokeWidth={3} strokeLinecap="round" />
      {kind === 'n' && <Circle cx={36} cy={35} r={3} fill={line} />}
    </Svg>
  );
}
