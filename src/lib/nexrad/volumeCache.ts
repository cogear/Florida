import { LRUCache } from 'lru-cache';
import { fetchScanBuffer } from './fetchScan';
import { parseVolume } from './parse';
import { buildVolume, type VolumeResult } from './volume';
import { getSite } from '@/lib/sites';

// Immutable `_V06` objects -> cache the built 3D grid (parse + gridding is expensive).
const cache = new LRUCache<string, VolumeResult>({
  max: 24,
  maxSize: 160 * 1024 * 1024,
  sizeCalculation: (v) => v.data.byteLength || 1,
});

const inflight = new Map<string, Promise<VolumeResult>>();

export async function getOrBuildVolume(key: string, siteId: string): Promise<VolumeResult> {
  const hit = cache.get(key);
  if (hit) return hit;
  const pending = inflight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<VolumeResult> => {
    const site = getSite(siteId);
    const t0 = Date.now();
    const buf = await fetchScanBuffer(key);
    const radar = parseVolume(buf);
    const vol = buildVolume(radar, {
      siteElevKm: (site?.elevMeters ?? 0) / 1000,
      smoothPasses: 2,
    });
    let filled = 0;
    for (let i = 0; i < vol.data.length; i++) if (vol.data[i] > 0) filled++;
    console.log(
      `[volume] ${key} grid=${vol.sx}x${vol.sy}x${vol.sz} filled=${filled}` +
        ` (${((100 * filled) / vol.data.length).toFixed(1)}%) bytes=${vol.data.byteLength} ms=${Date.now() - t0}`,
    );
    cache.set(key, vol);
    return vol;
  })();

  inflight.set(key, task);
  try {
    return await task;
  } finally {
    inflight.delete(key);
  }
}
