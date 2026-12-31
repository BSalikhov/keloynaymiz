import type { ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

// Court cards as in a classic deck: framed, the same figure from both ends, white faces, four flat colours.
// Drawn for this app and kept plain, so that they stay clear on a card as wide as a finger.

const INK = '#1B2226';
const RED = '#D3202F';
const YELLOW = '#F8C82C';
const BLUE = '#2F73B7';
const WHITE = '#FFFFFF';
const line = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** By suit: the robe, its sleeves, and what goes with them. Spades, hearts, diamonds, clubs. */
const CLOTHES = [
  { robe: BLUE, sleeve: INK, extra: RED },
  { robe: RED, sleeve: INK, extra: BLUE },
  { robe: RED, sleeve: BLUE, extra: BLUE },
  { robe: INK, sleeve: RED, extra: RED },
];
type Clothes = (typeof CLOTHES)[number];

/** From the shoulders to the waist, where the other half begins. */
const Robe = ({ robe, sleeve }: Clothes) => (
  <>
    <Path d="M54 56C30 58 8 70 8 100H92C94 74 78 58 54 56Z" fill={sleeve} {...line} />
    <Path d="M42 57C30 66 26 82 27 100H77C79 82 77 66 66 57Z" fill={robe} {...line} />
    <Path d="M35 61C24 70 19 84 19 100M73 61C82 70 85 84 85 100" stroke={YELLOW} strokeWidth={4.5} fill="none" />
    <Path d="M44 57L46 100H62L64 57Z" fill={YELLOW} {...line} />
    <Path d="M54 70L59 77L54 84L49 77ZM54 88L59 95L54 102L49 95Z" fill={RED} />
  </>
);

const Features = ({ lady }: { lady?: boolean }) => (
  <>
    <Path d={lady ? 'M44.5 32H50M58 32H63.5' : 'M44 31.5L50 32.5M58 32.5L64 31.5'} {...line} strokeWidth={1.7} />
    <Circle cx={47.3} cy={36} r={1.8} fill={INK} />
    <Circle cx={60.7} cy={36} r={1.8} fill={INK} />
    <Path d="M54.5 34V42H51.5" fill="none" {...line} strokeWidth={1.6} />
  </>
);

const King = ({ extra }: Clothes) => (
  <>
    <Path d="M39 24C28 28 25 38 31 43C26 48 29 57 38 56L43 30ZM69 24C80 28 83 38 77 43C82 48 79 57 70 56L65 30Z" fill={WHITE} {...line} />
    <Path d="M39 24V44C39 58 46 66 54 69C62 66 69 58 69 44V24Z" fill={WHITE} {...line} />
    <Features />
    <Path d="M54 45C49 43 44 45 42 50C47 51 51 50 54 48C57 50 61 51 66 50C64 45 59 43 54 45Z" fill={WHITE} {...line} strokeWidth={1.6} />
    <Path d="M51 53.5H57" stroke={RED} strokeWidth={2.4} strokeLinecap="round" />
    <Path d="M47 57L49 62M54 58V64M61 57L59 62" fill="none" {...line} strokeWidth={1.4} />
    <Path d="M36 25L31 6L43 14L54 3L65 14L77 6L72 25Z" fill={YELLOW} {...line} />
    <Path d="M36 25L34.8 19.5H73.2L72 25Z" fill={extra} {...line} />
    <Path d="M87 6L90.5 12V58H83.5V12Z" fill={WHITE} {...line} />
    <Path d="M77 60H97" stroke={INK} strokeWidth={7} strokeLinecap="round" />
    <Path d="M77 60H97" stroke={YELLOW} strokeWidth={3.5} strokeLinecap="round" />
    <Rect x={80.5} y={63} width={13} height={11} rx={5} fill={WHITE} {...line} />
  </>
);

const Queen = ({ extra }: Clothes) => (
  <>
    <Path d="M54 13C36 13 31 26 31 40C31 50 29 56 25 62L46 60V28H62V60L83 62C79 56 77 50 77 40C77 26 72 13 54 13Z" fill={extra} {...line} />
    <Path d="M36 60C39 48 37 34 41 24M72 60C69 48 71 34 67 24" stroke={YELLOW} strokeWidth={3} fill="none" />
    <Path d="M48 48H60V60L54 66L48 60Z" fill={WHITE} {...line} />
    <Ellipse cx={54} cy={37} rx={12.5} ry={15.5} fill={WHITE} {...line} />
    <Path d="M41.5 36C41 25 48 21 54 21C60 21 67 25 66.5 36C64 29 59 27 54 27C49 27 44 29 41.5 36Z" fill={INK} />
    <Features lady />
    <Path d="M50.5 46.5Q54 44.5 57.5 46.5Q54 50 50.5 46.5Z" fill={RED} />
    <Path d="M39 18L35 3L46 9.5L54 1L62 9.5L73 3L69 18Q54 13.5 39 18Z" fill={YELLOW} {...line} />
    <Path d="M87 74V44" stroke={INK} strokeWidth={2.4} />
    <Path d="M87 60Q95 58 96 50Q88 51 87 60Z" fill={INK} />
    {[[87, 26], [79.5, 34], [94.5, 34], [87, 42]].map(([x, y]) => (
      <Circle key={`${x}${y}`} cx={x} cy={y} r={5.2} fill={RED} {...line} strokeWidth={1.6} />
    ))}
    <Circle cx={87} cy={34} r={4.5} fill={YELLOW} {...line} strokeWidth={1.6} />
    <Rect x={81} y={66} width={12} height={10} rx={5} fill={WHITE} {...line} />
  </>
);

const Jack = ({ extra }: Clothes) => (
  <>
    <Path d="M40 22C29 30 34 40 29 48C27 53 30 58 38 57L45 50V26ZM68 22C79 30 74 40 79 48C81 53 78 58 70 57L63 50V26Z" fill={YELLOW} {...line} />
    <Path d="M48 48H60V58L54 64L48 58Z" fill={WHITE} {...line} />
    <Path d="M41 23V38C41 48 48 54 54 54C60 54 67 48 67 38V23Z" fill={WHITE} {...line} />
    <Features />
    <Path d="M50.5 47.5H57.5" stroke={RED} strokeWidth={2.4} strokeLinecap="round" />
    <Path d="M70 13C78 2 92 4 94 14C95 22 87 26 82 21C88 21 88 12 82 13C78 14 76 19 74 23Z" fill={WHITE} {...line} />
    <Path d="M35 25C30 12 44 6 56 7C70 7 79 13 74 25Z" fill={extra} {...line} />
    <Path d="M35 25L34 19.5Q54 15 75.5 19.5L74 25Q54 21 35 25Z" fill={YELLOW} {...line} />
  </>
);

/** Ranks as in the rules: 5 is a jack, 7 a king. */
const PEOPLE: Record<number, (clothes: Clothes) => ReactNode> = { 5: Jack, 6: Queen, 7: King };
export const hasFigure = (rank: number) => rank in PEOPLE;

/** Twice as high as wide. `pip` is the outline of the suit. */
export function Figure({ rank, suit, width, pip }: { rank: number; suit: number; width: number; pip: string }) {
  const Person = PEOPLE[rank];
  const clothes = CLOTHES[suit];
  const half = (
    <>
      <Robe {...clothes} />
      <Person {...clothes} />
      <G transform="translate(4 5) scale(0.24)">
        <Path d={pip} fill={suit === 1 || suit === 2 ? RED : INK} />
      </G>
    </>
  );
  return (
    <Svg testID="figure" width={width} height={width * 2} viewBox="-1 -1 102 202">
      <Rect x={0} y={0} width={100} height={200} fill={WHITE} />
      {half}
      <G transform="rotate(180 50 100)">{half}</G>
      <Path d="M8 100H92" stroke={INK} strokeWidth={7} />
      <Path d="M8 100H92" stroke={YELLOW} strokeWidth={3} />
      <Rect x={0} y={0} width={100} height={200} fill="none" stroke={INK} strokeWidth={1.6} />
    </Svg>
  );
}
