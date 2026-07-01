// Classic NWS reflectivity color scale (dBZ -> color), stepped/banded.
export interface DbzStop {
  dbz: number;
  hex: string;
}

export const DBZ_STOPS: DbzStop[] = [
  { dbz: 5, hex: '#00ecec' },
  { dbz: 10, hex: '#01a0f6' },
  { dbz: 15, hex: '#0000f6' },
  { dbz: 20, hex: '#00ff00' },
  { dbz: 25, hex: '#00c800' },
  { dbz: 30, hex: '#009000' },
  { dbz: 35, hex: '#ffff00' },
  { dbz: 40, hex: '#e7c000' },
  { dbz: 45, hex: '#ff9000' },
  { dbz: 50, hex: '#ff0000' },
  { dbz: 55, hex: '#d60000' },
  { dbz: 60, hex: '#c00000' },
  { dbz: 65, hex: '#ff00ff' },
  { dbz: 70, hex: '#9955c9' },
  { dbz: 75, hex: '#ffffff' },
];

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Precompute normalized RGB for each stop.
const RGB_STOPS: { dbz: number; rgb: [number, number, number] }[] = DBZ_STOPS.map((s) => ({
  dbz: s.dbz,
  rgb: hexToRgb(s.hex),
}));

// Stepped lookup: highest stop whose threshold is <= dbz.
export function dbzToRGB(dbz: number): [number, number, number] {
  let out = RGB_STOPS[0].rgb;
  for (let i = 0; i < RGB_STOPS.length; i++) {
    if (dbz >= RGB_STOPS[i].dbz) out = RGB_STOPS[i].rgb;
    else break;
  }
  return out;
}
