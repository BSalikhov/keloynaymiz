import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

// Cut paper: every figure is one half in the light and one in the shade, and wears its suit.

/** By suit: the robe's two halves and its trim. Spades, hearts, diamonds, clubs. */
const ROBES = [
  { light: '#3B5488', shade: '#24365E', trim: '#D8294A' },
  { light: '#DB2B4A', shade: '#A5142F', trim: '#F2B632' },
  { light: '#EE6A35', shade: '#BF4516', trim: '#FBD25A' },
  { light: '#3F4B57', shade: '#242D36', trim: '#35A877' },
];
const INKS = ['#1B2226', '#C8102E', '#C8102E', '#1B2226'];
const DARKER = ['#000000', '#96061F', '#96061F', '#000000'];
const GOLD = '#F5BE3B';
const GOLD_SHADE = '#CF9116';
const PAPER = '#FFFDF7';
const PAPER_SHADE = '#DFE0DC';
const SKIN = '#FBDCBD';
const SKIN_SHADE = '#E9B48E';
const LINE = '#33211C';

type Look = { suit: number; pip: string };

/** The suit, drawn small: `size` wide, around a point. */
const Pip = ({ pip, x, y, size, color }: { pip: string; x: number; y: number; size: number; color: string }) => (
  <G transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})`}>
    <Path d={pip} fill={color} />
  </G>
);

const Robe = ({ suit }: { suit: number }) => {
  const { light, shade, trim } = ROBES[suit];
  return (
    <>
      <Path d="M2 100C3 82 16 75 38 69L52 69V100Z" fill={light} />
      <Path d="M102 100C101 82 88 75 66 69L52 69V100Z" fill={shade} />
      <Path d="M15 100L20 78L28 74L24 100ZM89 100L84 78L76 74L80 100Z" fill={trim} />
      <Rect x={45} y={56} width={14} height={17} fill={SKIN_SHADE} />
    </>
  );
};

/** Two halves of a face with straight, calm features. */
const Face = ({ lady }: { lady?: boolean }) => (
  <>
    <Path d="M52 28C41 28 38 36 38 45C38 56 44 64 52 64Z" fill={SKIN} />
    <Path d="M52 28C63 28 66 36 66 45C66 56 60 64 52 64Z" fill={SKIN_SHADE} />
    <Path d="M42.5 41H49M55 41H61.5" stroke={LINE} strokeWidth={lady ? 1.5 : 2.3} strokeLinecap="round" />
    <Ellipse cx={46} cy={45.8} rx={2} ry={2.3} fill={LINE} />
    <Ellipse cx={58} cy={45.8} rx={2} ry={2.3} fill={LINE} />
    {lady && <Path d="M43.6 44.6L41.4 43.2M60.4 44.6L62.6 43.2" stroke={LINE} strokeWidth={1.4} strokeLinecap="round" />}
    <Path d="M52 44V52.5H49.5" stroke="#C98B63" strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    {lady ? (
      <Path d="M47.8 57.2L50.6 55.6L52 56.4L53.4 55.6L56.2 57.2Q52 61 47.8 57.2Z" fill="#CF1838" />
    ) : (
      <Path d="M48 57.6Q52 59.8 56 57.6" stroke="#A4573A" strokeWidth={1.8} fill="none" strokeLinecap="round" />
    )}
  </>
);

/** A cap pulled to one side, with a long feather, and a page's haircut. */
const Jack = ({ suit, pip }: Look) => {
  const { light, shade, trim } = ROBES[suit];
  return (
    <>
      <Path d="M52 28H37C32 36 31 52 33 63L42 66V42Z" fill="#E9A23B" />
      <Path d="M52 28H67C72 36 73 52 71 63L62 66V42Z" fill="#B87217" />
      <Path d="M36 69L52 86L68 69L60 66H44Z" fill={trim} />
      <Path d="M52 86L68 69L60 66H52Z" fill="#000000" opacity={0.15} />
      <Face />
      <Path d="M38 38Q45 34 52 34V29H38Z" fill="#E9A23B" />
      <Path d="M66 38Q59 34 52 34V29H66Z" fill="#B87217" />
      <Path d="M68 24C76 20 84 10 82 1C94 9 91 26 72 31Z" fill={trim} />
      <Path d="M70 28C80 23 85 14 82 1" stroke={PAPER} strokeWidth={1.6} fill="none" />
      <Path d="M29 27C27 14 42 9 52 10V32C44 31 37 32 32 34Z" fill={light} />
      <Path d="M75 31C80 20 66 9 52 10V32C60 31 67 32 73 34Z" fill={shade} />
      <Path d="M32 34Q52 27.5 73 34L72.5 29.5Q52 23 32 29.5Z" fill={GOLD} />
      <Circle cx={66} cy={22} r={6.5} fill={PAPER} />
      <Pip pip={pip} x={66} y={22} size={9.5} color={INKS[suit]} />
    </>
  );
};

/** A small crown on rolled hair, and a tall white collar like an open fan. */
const Queen = ({ suit, pip }: Look) => (
  <>
    <Path d="M52 80L18 74L24 46L34 58Z" fill={PAPER} stroke={PAPER_SHADE} strokeWidth={1} />
    <Path d="M52 80L86 74L80 46L70 58Z" fill={PAPER_SHADE} />
    <Path d="M52 80L26 60M52 80L78 60" stroke="#C3C6C1" strokeWidth={1} />
    <Path d="M52 24C36 22 28 34 31 48C32 57 38 60 41 56V38L52 32Z" fill="#7A3B1D" />
    <Path d="M52 24C68 22 76 34 73 48C72 57 66 60 63 56V38L52 32Z" fill="#54250F" />
    <Face lady />
    <Path d="M38.5 42C39 35 45 31.5 52 31.5V26C42 26 37 33 38.5 42Z" fill="#7A3B1D" />
    <Path d="M65.5 42C65 35 59 31.5 52 31.5V26C62 26 67 33 65.5 42Z" fill="#54250F" />
    <Path d="M37 27L33 11L43 18L52 7V24.5Q44 24.5 37 27Z" fill={GOLD} />
    <Path d="M67 27L71 11L61 18L52 7V24.5Q60 24.5 67 27Z" fill={GOLD_SHADE} />
    <Circle cx={33} cy={10} r={2.6} fill={ROBES[suit].light} />
    <Circle cx={52} cy={6} r={2.9} fill={ROBES[suit].light} />
    <Circle cx={71} cy={10} r={2.6} fill={ROBES[suit].light} />
    <Circle cx={37.5} cy={57} r={2.4} fill={GOLD} />
    <Circle cx={66.5} cy={57} r={2.4} fill={GOLD_SHADE} />
    <Circle cx={52} cy={86} r={10} fill={GOLD} />
    <Path d="M52 76A10 10 0 0 1 52 96Z" fill={GOLD_SHADE} />
    <Circle cx={52} cy={86} r={7.8} fill={PAPER} />
    <Pip pip={pip} x={52} y={86} size={11.5} color={INKS[suit]} />
  </>
);

/** A great crown with the suit in front, a square beard and a fur collar. */
const King = ({ suit, pip }: Look) => (
  <>
    <Path d="M52 95L20 82L30 69L44 66L52 72Z" fill={PAPER} />
    <Path d="M52 95L84 82L74 69L60 66L52 72Z" fill={PAPER_SHADE} />
    {[[29, 79], [37, 75], [39, 85], [75, 79], [67, 75], [65, 85]].map(([x, y]) => (
      <Path key={`${x}${y}`} d={`M${x} ${y - 3}L${x + 1.8} ${y + 2.4}H${x - 1.8}Z`} fill={LINE} />
    ))}
    <Path d="M52 28H37C32 34 32 50 34 60L42 62V42Z" fill="#A9A9A5" />
    <Path d="M52 28H67C72 34 72 50 70 60L62 62V42Z" fill="#7F807D" />
    <Face />
    <Path d="M38 47V68L45 80H52V53L46 53.5Z" fill="#C9C9C5" />
    <Path d="M66 47V68L59 80H52V53L58 53.5Z" fill="#9A9B97" />
    <Path d="M52 53L42.5 58.5L47 60.5L52 58L57 60.5L61.5 58.5Z" fill="#6E6F6C" />
    <Path d="M48.8 62.6H55.2" stroke="#B4553F" strokeWidth={2} strokeLinecap="round" />
    <Path d="M33 34L28 8L41 17L52 3V34Z" fill={GOLD} />
    <Path d="M71 34L76 8L63 17L52 3V34Z" fill={GOLD_SHADE} />
    <Path d="M33 34L32 28.5H52V34ZM71 34L72 28.5H52V34Z" fill={ROBES[suit].trim} />
    <Circle cx={28} cy={7.5} r={2.8} fill={ROBES[suit].light} />
    <Circle cx={76} cy={7.5} r={2.8} fill={ROBES[suit].light} />
    <Circle cx={52} cy={20} r={8} fill={PAPER} />
    <Pip pip={pip} x={52} y={20} size={11.5} color={INKS[suit]} />
  </>
);

/** Not a person but the suit itself: large, crowned, and with a face of its own. */
const Ace = ({ suit, pip }: Look) => (
  <>
    <Pip pip={pip} x={54} y={59} size={80} color={INKS[suit]} />
    <G transform="translate(14 19) scale(0.8)" opacity={0.45}>
      <Path d={HALVES[suit]} fill={DARKER[suit]} />
    </G>
    <G transform="translate(0 6)">
      <Path d="M37 24L32 3L45 11L54 0V24Z" fill={GOLD} />
      <Path d="M71 24L76 3L63 11L54 0V24Z" fill={GOLD_SHADE} />
      <Path d="M37 24H71L72 19.5H36Z" fill={ROBES[suit].trim} />
    </G>
    <Path d="M42.5 50Q46 47.5 49 50M59 50Q62 47.5 65.5 50" stroke={PAPER} strokeWidth={2.6} fill="none" strokeLinecap="round" />
    <Path d="M54 50V58.5H50.8" stroke={PAPER} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M47.5 64.5Q54 69.5 60.5 64.5" stroke={PAPER} strokeWidth={2.6} fill="none" strokeLinecap="round" />
  </>
);

/** The right halves of the suits in CardView, for the shaded side of an ace. */
const HALVES = [
  'M50 6C62 26 90 40 90 62c0 14-10 22-21 22-6 0-11-2-15-7 1 8 5 13 10 17H50Z',
  'M50 92C80 66 92 50 92 33 92 19 82 9 70 9c-9 0-16 5-20 13Z',
  'M50 5 86 50 50 95Z',
  'M50 6a21 21 0 0 1 17 33A21 21 0 1 1 55 72c1 9 5 16 10 21H50Z',
];

/** Ranks as in the rules: 5 is a jack, 8 an ace. */
const PEOPLE: Record<number, (look: Look) => ReactNode> = { 5: Jack, 6: Queen, 7: King, 8: Ace };
export const hasFigure = (rank: number) => rank in PEOPLE;

/** The picture on a jack, queen, king or ace. `pip` is the outline of the suit. */
export function Figure({ rank, suit, size, pip }: { rank: number; suit: number; size: number; pip: string }) {
  const Person = PEOPLE[rank];
  return (
    <View testID="figure" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 104 100">
        {rank < 8 && <Robe suit={suit} />}
        <Person suit={suit} pip={pip} />
      </Svg>
    </View>
  );
}
