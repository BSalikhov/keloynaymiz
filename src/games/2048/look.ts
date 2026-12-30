/** Tile colours: pale to deep green up to 64, then red, then gold. */
const TILES: Record<number, { fill: string; text: string }> = {
  2: { fill: '#F6F3E6', text: '#14231C' },
  4: { fill: '#D9E8C9', text: '#14231C' },
  8: { fill: '#A9D3A8', text: '#14231C' },
  16: { fill: '#74B58C', text: '#14231C' },
  32: { fill: '#3F7F63', text: '#FFFFFF' },
  64: { fill: '#24604A', text: '#FFFFFF' },
  128: { fill: '#F5B5BC', text: '#3A0713' },
  256: { fill: '#E9808F', text: '#3A0713' },
  512: { fill: '#C23A55', text: '#FFFFFF' },
  1024: { fill: '#8F1430', text: '#FFFFFF' },
  2048: { fill: '#FFC93C', text: '#3A2400' },
};
const BEYOND = { fill: '#FF9F1C', text: '#3A2400' };

export const tileLook = (value: number) => TILES[value] ?? BEYOND;

export const gridColors = {
  light: { board: '#BACBBE', cell: '#CFDCD1' },
  dark: { board: '#22332B', cell: '#17231D' },
};
