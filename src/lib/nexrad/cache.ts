import { LRUCache } from 'lru-cache';
import { fetchScanBuffer } from './fetchScan';
import { parseVolume } from './parse';
import { buildGeometry, type PackedGeometry } from './geometry';
import { getSite } from '@/lib/sites';

// `_V06` objects are immutable, so processed geometry can be cached forever.
// Parsing (~2s) + beam math is the expensive step, so we cache the *result*.
const cache = new LRUCache<string, PackedGeometry>({
  max: 40,
  maxSize: 128 * 1024 * 1024,
  sizeCalculation: (v) => v.buffer.byteLength || 1,
});

// De-dupe concurrent requests for the same key (e.g. a prefetch racing a load).
const inflight = new Map<string, Promise<PackedGeometry>>();

export async function getOrBuildScan(key: string, siteId: string): Promise<PackedGeometry> {
  const hit = cache.get(key);
  if (hit) return hit;
  const pending = inflight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<PackedGeometry> => {
    const site = getSite(siteId);
    const t0 = Date.now();
    const buf = await fetchScanBuffer(key);
    const radar = parseVolume(buf);
    const { buffer, count, stats } = buildGeometry(radar, {
      siteElevKm: (site?.elevMeters ?? 0) / 1000,
    });
    console.log(
      `[scan] ${key} elev=${stats.elevations} gates=${stats.totalGates}` +
        ` kept=${stats.keptGates} points=${count} dBZ=${stats.minDbz.toFixed(0)}..${stats.maxDbz.toFixed(0)}` +
        ` topKm=${stats.maxHeightKm.toFixed(1)} bytes=${buffer.byteLength} ms=${Date.now() - t0}`,
    );
    const geo: PackedGeometry = { buffer, count };
    cache.set(key, geo);
    return geo;
  })();

  inflight.set(key, task);
  try {
    return await task;
  } finally {
    inflight.delete(key);
  }
}
