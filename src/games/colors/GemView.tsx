import Svg, { Circle, G, Polygon, Rect } from 'react-native-svg';

export const boardColor = '#1F3D32';
export const boardLine = '#2A4E41';

/** Colour and darker edge. Each colour has its own shape, so colour is never the only clue. */
const GEMS = [
  { fill: '#FF5A6A', edge: '#B32436' },
  { fill: '#4DA3FF', edge: '#1D62B0' },
  { fill: '#FFD23F', edge: '#B98500' },
  { fill: '#8FE04E', edge: '#4F8F1C' },
  { fill: '#B78CFF', edge: '#6F42C1' },
  { fill: '#FFF6E0', edge: '#B9AB86' },
];

const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 19 : 40;
  const a = (Math.PI / 5) * i - Math.PI / 2;
  return `${50 + r * Math.cos(a)},${52 + r * Math.sin(a)}`;
}).join(' ');

function Shape({ color, paint }: { color: number; paint: string }) {
  const soft = { fill: paint, stroke: paint, strokeWidth: 8, strokeLinejoin: 'round' as const };
  if (color === 0) return <Circle cx={50} cy={50} r={37} fill={paint} />;
  if (color === 1) return <Rect x={17} y={17} width={66} height={66} rx={14} fill={paint} />;
  if (color === 2) return <Polygon points={STAR} {...soft} />;
  if (color === 3) return <Polygon points="50,17 86,79 14,79" {...soft} />;
  if (color === 4) return <Polygon points="50,12 86,50 50,88 14,50" {...soft} />;
  return <Polygon points="31,17 69,17 88,50 69,83 31,83 12,50" {...soft} />;
}

/** A gem that fills its parent. */
export function GemView({ color }: { color: number }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100">
      <G y={5}>
        <Shape color={color} paint={GEMS[color].edge} />
      </G>
      <Shape color={color} paint={GEMS[color].fill} />
    </Svg>
  );
}
