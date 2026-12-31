import Svg, { G, Path } from 'react-native-svg';

// Silhouettes in the colour of the suit, in profile as on a coin. What tells them apart is the outline alone.

const PAGE = [
  // A soft cap and its feather.
  'M30 34C24 20 44 11 60 14C77 16 85 27 79 37C63 29 46 29 30 34Z',
  'M69 13C76 3 90 0 101 5C98 17 88 24 78 23Z',
  // The face looks left; the hair is cut at the neck.
  'M36 37C49 33 62 33 77 40C81 50 81 60 79 70L68 70L69 77C82 80 94 87 98 100H14C17 91 29 85 44 80L45 73C40 74 36 72 35.5 68L36 64L33.5 61.5L35 59L33 57L35 54L29.5 52.5C31 48 35 45 36 37Z',
];
const QUEEN = [
  'M38 30L31 10L44 18L54 3L64 18L77 10L72 31C61 26 49 26 38 30Z',
  // Hair in a knot, a long neck, and narrow shoulders.
  'M38 34.5C49 30 61 30 71 35C75 38 76 41 76 44C84 41 92 46 91 55C90 63 81 66 75 61C73 66 69 69 65 70L66 80C80 83 89 90 92 100H20C23 91 34 86 47 81L48 71C43 72.5 38.5 71 38 67.5L38.5 64L36 61.5L37.5 59.5L35.5 57.5L37.5 54.5L32.5 53C34 48 37.5 44 38 34.5Z',
];
const KING = [
  'M35 31L26 4L42 14L54 -1L66 14L82 4L75 32C62 26 48 26 35 31Z',
  // A beard to the chest, and a wide cloak.
  'M35.5 35.5C48 30.5 62 30.5 75 36.5C79 46 79 58 74 68L74 76C90 79 101 88 103 100H6C8 90 18 84 30 81C25 74 24 65 27 57.5L35 54.5L29 52.5C31 47.5 35 44 35.5 35.5Z',
];
const CROWN = 'M50 25L45 8L56 15L64 4L72 15L83 8L78 25Z'; // clear of the suit in the corner

const INKS = ['#1B2226', '#C8102E', '#C8102E', '#1B2226'];
/** Ranks as in the rules: 5 is a jack, 8 an ace. */
const PEOPLE: Record<number, string[]> = { 5: PAGE, 6: QUEEN, 7: KING, 8: [CROWN] };
export const hasFigure = (rank: number) => rank in PEOPLE;

/** The picture on a jack, queen or king; an ace is its suit (`pip`) with a crown. */
export function Figure({ rank, suit, size, pip }: { rank: number; suit: number; size: number; pip: string }) {
  return (
    <Svg testID="figure" width={size} height={size} viewBox="0 -2 108 102">
      {PEOPLE[rank].map((d) => (
        <Path key={d} d={d} fill={INKS[suit]} strokeLinejoin="round" />
      ))}
      {rank === 8 && (
        <G transform="translate(28 27) scale(0.72)">
          <Path d={pip} fill={INKS[suit]} />
        </G>
      )}
    </Svg>
  );
}
