import type { Level2Radar } from 'nexrad-level-2-data';

// 4/3-earth beam model (same as geometry.ts).
const RE = 6371;
const REP = (4 / 3) * RE;
const D2R = Math.PI / 180;

// Cartesian grid (scene axes): x = east, y = up, z = -north. Centered on radar.
// ~0.91 km horizontal / ~0.42 km vertical resolution.
export const VOL = {
  sx: 384, // east voxels
  sy: 48, // up voxels
  sz: 384, // scene-z (-north) voxels
  xMin: -175,
  xMax: 175,
  yMin: 0,
  yMax: 20,
  zMin: -175,
  zMax: 175,
} as const;

export interface VolumeResult {
  data: Uint8Array; // sx*sy*sz, dBZ per voxel (0 = empty)
  sx: number;
  sy: number;
  sz: number;
  ext: [number, number, number, number, number, number]; // xMin,xMax,yMin,yMax,zMin,zMax
}

export interface VolumeOptions {
  minDbz?: number;
  maxRangeKm?: number;
  siteElevKm?: number;
  maxFillGap?: number; // vertical (up-axis) gap fill in voxels
  smoothPasses?: number; // horizontal (x,z) blur passes to close inter-radial gaps
}

/**
 * Grid a parsed volume scan onto a regular Cartesian voxel field, storing max
 * dBZ per voxel, then fill vertical gaps between tilts within each column. The
 * result is uploaded as a 3D texture and raymarched on the client.
 */
export function buildVolume(radar: Level2Radar, o: VolumeOptions = {}): VolumeResult {
  const { sx, sy, sz, xMin, xMax, yMin, yMax, zMin, zMax } = VOL;
  const dx = (xMax - xMin) / sx;
  const dy = (yMax - yMin) / sy;
  const dz = (zMax - zMin) / sz;
  const minDbz = o.minDbz ?? 8;
  const maxR = o.maxRangeKm ?? 250;
  const sElev = o.siteElevKm ?? 0;
  const maxFill = o.maxFillGap ?? 6;

  const grid = new Uint8Array(sx * sy * sz);
  const idx = (i: number, j: number, k: number) => i + j * sx + k * sx * sy;

  for (const el of radar.listElevations()) {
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
        const dbz = moment_data[g];
        if (dbz == null || dbz < minDbz) continue;
        const r = first_gate + g * gate_size;
        if (r > maxR) continue;
        const h = Math.sqrt(r * r + REP * REP + 2 * r * REP * sinTh) - REP;
        const s = REP * Math.asin((r * cosTh) / (REP + h));
        const east = s * sinAz;
        const scz = -(s * cosAz);
        const up = h + sElev;
        if (east < xMin || east >= xMax || up < yMin || up >= yMax || scz < zMin || scz >= zMax)
          continue;
        const i = ((east - xMin) / dx) | 0;
        const j = ((up - yMin) / dy) | 0;
        const k = ((scz - zMin) / dz) | 0;
        const id = idx(i, j, k);
        const v = dbz > 255 ? 255 : Math.round(dbz);
        if (v > grid[id]) grid[id] = v;
      }
    }
  }

  // Vertical gap fill along the up-axis within each (east, scene-z) column.
  if (maxFill > 1) {
    for (let k = 0; k < sz; k++) {
      for (let i = 0; i < sx; i++) {
        let prevJ = -1;
        let prevV = 0;
        for (let j = 0; j < sy; j++) {
          const v = grid[idx(i, j, k)];
          if (v > 0) {
            if (prevJ >= 0) {
              const gap = j - prevJ;
              if (gap > 1 && gap <= maxFill) {
                for (let jj = prevJ + 1; jj < j; jj++) {
                  const t = (jj - prevJ) / gap;
                  grid[idx(i, jj, k)] = Math.round(prevV + (v - prevV) * t);
                }
              }
            }
            prevJ = j;
            prevV = v;
          }
        }
      }
    }
  }

  // Horizontal smoothing: close the gaps BETWEEN radar radials (which the fine
  // grid otherwise resolves as vertical streaks) while leaving vertical/core
  // detail intact. Separable 3-tap blur in x then z; skip the up-axis on purpose.
  if ((o.smoothPasses ?? 1) > 0) {
    const passes = o.smoothPasses ?? 1;
    const tmp = new Uint8Array(grid.length);
    for (let pass = 0; pass < passes; pass++) {
      // x pass: grid -> tmp
      for (let k = 0; k < sz; k++) {
        for (let j = 0; j < sy; j++) {
          const base = j * sx + k * sx * sy;
          for (let i = 0; i < sx; i++) {
            const c = grid[base + i];
            const l = i > 0 ? grid[base + i - 1] : c;
            const r = i < sx - 1 ? grid[base + i + 1] : c;
            tmp[base + i] = (l + 2 * c + r) >> 2;
          }
        }
      }
      // z pass: tmp -> grid
      const kStride = sx * sy;
      for (let j = 0; j < sy; j++) {
        for (let i = 0; i < sx; i++) {
          const base = i + j * sx;
          for (let k = 0; k < sz; k++) {
            const o0 = base + k * kStride;
            const c = tmp[o0];
            const l = k > 0 ? tmp[o0 - kStride] : c;
            const r = k < sz - 1 ? tmp[o0 + kStride] : c;
            grid[o0] = (l + 2 * c + r) >> 2;
          }
        }
      }
    }
  }

  return { data: grid, sx, sy, sz, ext: [xMin, xMax, yMin, yMax, zMin, zMax] };
}
