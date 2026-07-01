'use client';

import type { ScanMeta } from '@/lib/types';

export interface Frame {
  key: string;
  timestamp: string;
  positions: Float32Array; // xyz * count (three.js coords)
  dbz: Uint8Array; // (round(dbz)+32) * count
  count: number;
}

// Decoded frames, keyed by scan object key. Persists for the tab session so
// scrubbing back and forth is instant.
const frameCache = new Map<string, Promise<Frame>>();

export function loadFrame(siteId: string, scan: ScanMeta): Promise<Frame> {
  const existing = frameCache.get(scan.key);
  if (existing) return existing;

  const promise = fetch(`/api/scan?site=${siteId}&key=${encodeURIComponent(scan.key)}`).then(
    async (r) => {
      if (!r.ok) throw new Error(`scan ${r.status}`);
      const N = Number(r.headers.get('X-Point-Count') ?? '0');
      const buf = await r.arrayBuffer();
      const frame: Frame = {
        key: scan.key,
        timestamp: scan.timestamp,
        positions: N > 0 ? new Float32Array(buf, 0, N * 3) : new Float32Array(0),
        dbz: N > 0 ? new Uint8Array(buf, N * 12, N) : new Uint8Array(0),
        count: N,
      };
      return frame;
    },
  );

  // Drop failed loads so a later retry can re-fetch.
  promise.catch(() => frameCache.delete(scan.key));
  frameCache.set(scan.key, promise);
  return promise;
}

export function prefetchFrames(siteId: string, scans: ScanMeta[]): void {
  for (const s of scans) loadFrame(siteId, s).catch(() => {});
}
