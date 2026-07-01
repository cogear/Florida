import type { Level2Radar } from 'nexrad-level-2-data';

// 4/3-earth beam-propagation model (Doviak & Zrnic).
const RE = 6371; // km
const REP = (4 / 3) * RE; // effective earth radius, km
const D2R = Math.PI / 180;

export interface GeometryOptions {
  minDbz?: number; // drop gates below this reflectivity
  maxRangeKm?: number; // drop gates beyond this slant range
  voxelKm?: number; // decimation cell size
  pointBudget?: number; // hard ceiling on returned points
  siteElevKm?: number; // radar antenna elevation, added to beam height
  maxFillGap?: number; // fill vertical gaps up to this many voxels between tilts
}

export interface PackedGeometry {
  buffer: ArrayBuffer; // [Float32 xyz * N][Uint8 (round(dbz)+32) * N]
  count: number; // N
}

export interface GeometryStats {
  elevations: number;
  totalGates: number;
  keptGates: number;
  points: number;
  minDbz: number;
  maxDbz: number;
  maxHeightKm: number;
}

/**
 * Convert a parsed volume scan into a packed 3D point cloud.
 *
 * For each reflectivity gate at slant range r (km), elevation angle theta and
 * azimuth az (from north, CW):
 *   h = sqrt(r^2 + REP^2 + 2*r*REP*sin theta) - REP      // height above radar
 *   s = REP * asin( r*cos theta / (REP + h) )            // ground/downrange
 * mapped to three.js world coords: x = east, y = up, z = -north.
 *
 * A voxel grid (voxelKm cells) keeps the max-dBZ point per cell for uniform
 * density and a stable point count. Returns three.js-ready positions.
 */
export function buildGeometry(
  radar: Level2Radar,
  o: GeometryOptions = {},
): PackedGeometry & { stats: GeometryStats } {
  const minDbz = o.minDbz ?? 12;
  const maxR = o.maxRangeKm ?? 300;
  const voxel = o.voxelKm ?? 0.7;
  const budget = o.pointBudget ?? 220_000;
  const sz = o.siteElevKm ?? 0;
  const maxFillGap = o.maxFillGap ?? 4;

  const cells = new Map<string, { x: number; y: number; z: number; dbz: number }>();
  let totalGates = 0;
  let keptGates = 0;
  let minSeen = Infinity;
  let maxSeen = -Infinity;
  let maxHeight = 0;

  const elevations = radar.listElevations();
  for (const el of elevations) {
    radar.setElevation(el);
    const recs = radar.getHeader();
    const list = Array.isArray(recs) ? recs : [recs];
    for (const rec of list) {
      const ref = rec?.reflect;
      if (!ref || !ref.moment_data) continue;
      const az = rec.azimuth * D2R;
      const th = rec.elevation_angle * D2R;
      const sinTh = Math.sin(th);
      const cosTh = Math.cos(th);
      const sinAz = Math.sin(az);
      const cosAz = Math.cos(az);
      const { first_gate, gate_size, moment_data } = ref;
      for (let g = 0; g < moment_data.length; g++) {
        totalGates++;
        const dbz = moment_data[g];
        if (dbz == null || dbz < minDbz) continue;
        const r = first_gate + g * gate_size;
        if (r > maxR) continue;

        const h = Math.sqrt(r * r + REP * REP + 2 * r * REP * sinTh) - REP;
        const s = REP * Math.asin((r * cosTh) / (REP + h));
        const east = s * sinAz;
        const north = s * cosAz;
        const up = h + sz;

        const key =
          Math.round(east / voxel) + '|' + Math.round(north / voxel) + '|' + Math.round(up / voxel);
        const prev = cells.get(key);
        if (!prev || dbz > prev.dbz) {
          cells.set(key, { x: east, y: up, z: -north, dbz });
        }

        keptGates++;
        if (dbz < minSeen) minSeen = dbz;
        if (dbz > maxSeen) maxSeen = dbz;
        if (up > maxHeight) maxHeight = up;
      }
    }
  }

  // Vertical gap fill: within each (x,y) column, bridge small gaps between
  // occupied voxels (i.e. between adjacent radar tilts) with interpolated points.
  // This turns the "venetian blind" of discrete sweeps into solid columns.
  if (maxFillGap > 1) {
    const columns = new Map<string, number[]>(); // "kx|ky" -> sorted kz list
    for (const key of [...cells.keys()]) {
      const idx = key.lastIndexOf('|');
      const col = key.slice(0, idx);
      const kz = Number(key.slice(idx + 1));
      const arr = columns.get(col);
      if (arr) arr.push(kz);
      else columns.set(col, [kz]);
    }
    for (const [col, list] of columns) {
      if (list.length < 2) continue;
      list.sort((a, b) => a - b);
      for (let i = 0; i < list.length - 1; i++) {
        const z1 = list[i];
        const z2 = list[i + 1];
        const gap = z2 - z1;
        if (gap <= 1 || gap > maxFillGap) continue;
        const c1 = cells.get(`${col}|${z1}`)!;
        const c2 = cells.get(`${col}|${z2}`)!;
        for (let z = z1 + 1; z < z2; z++) {
          const t = (z - z1) / gap;
          cells.set(`${col}|${z}`, {
            x: c1.x + (c2.x - c1.x) * t,
            y: c1.y + (c2.y - c1.y) * t,
            z: c1.z + (c2.z - c1.z) * t,
            dbz: c1.dbz + (c2.dbz - c1.dbz) * t,
          });
        }
      }
    }
  }

  let pts = Array.from(cells.values());
  if (pts.length > budget) {
    pts.sort((a, b) => b.dbz - a.dbz); // keep the strongest returns
    pts = pts.slice(0, budget);
  }

  const N = pts.length;
  const buffer = new ArrayBuffer(N * 12 + N);
  const pos = new Float32Array(buffer, 0, N * 3);
  const dbzU8 = new Uint8Array(buffer, N * 12, N);
  for (let i = 0; i < N; i++) {
    const p = pts[i];
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z;
    let v = Math.round(p.dbz) + 32; // dBZ range ~ -32..95 -> byte
    if (v < 0) v = 0;
    else if (v > 255) v = 255;
    dbzU8[i] = v;
  }

  return {
    buffer,
    count: N,
    stats: {
      elevations: elevations.length,
      totalGates,
      keptGates,
      points: N,
      minDbz: Number.isFinite(minSeen) ? minSeen : 0,
      maxDbz: Number.isFinite(maxSeen) ? maxSeen : 0,
      maxHeightKm: maxHeight,
    },
  };
}
