'use server';

import { SITES } from '@/lib/sites';
import { listRecentScans } from '@/lib/nexrad/list';
import type { ScanMeta, SiteMeta } from '@/lib/types';

/** Lightweight metadata (JSON-serializable) is a good fit for Server Actions. */
export async function getSites(): Promise<SiteMeta[]> {
  return SITES.map((s) => ({ ...s }));
}

export async function getRecentScans(siteId: string): Promise<ScanMeta[]> {
  if (!/^[A-Z]{4}$/.test(siteId)) return [];
  return listRecentScans(siteId, 20);
}
