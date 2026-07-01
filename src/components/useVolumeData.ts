'use client';

import type { ScanMeta } from '@/lib/types';

export interface VolumeFrame {
  key: string;
  timestamp: string;
  data: Uint8Array;
  sx: number;
  sy: number;
  sz: number;
  ext: [number, number, number, number, number, number]; // xMin,xMax,yMin,yMax,zMin,zMax
}

const cache = new Map<string, Promise<VolumeFrame>>();

export function loadVolume(siteId: string, scan: ScanMeta): Promise<VolumeFrame> {
  const existing = cache.get(scan.key);
  if (existing) return existing;

  const promise = fetch(`/api/volume?site=${siteId}&key=${encodeURIComponent(scan.key)}`).then(
    async (r) => {
      if (!r.ok) throw new Error(`volume ${r.status}`);
      const [sx, sy, sz] = (r.headers.get('X-Vol-Dims') ?? '0,0,0').split(',').map(Number);
      const ext = (r.headers.get('X-Vol-Ext') ?? '0,0,0,0,0,0').split(',').map(Number) as VolumeFrame['ext'];
      const buf = await r.arrayBuffer();
      return { key: scan.key, timestamp: scan.timestamp, data: new Uint8Array(buf), sx, sy, sz, ext };
    },
  );

  promise.catch(() => cache.delete(scan.key));
  cache.set(scan.key, promise);
  return promise;
}

export function prefetchVolumes(siteId: string, scans: ScanMeta[]): void {
  for (const s of scans) loadVolume(siteId, s).catch(() => {});
}
