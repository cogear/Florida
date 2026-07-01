import { XMLParser } from 'fast-xml-parser';
import type { ScanMeta } from '@/lib/types';

const BUCKET = 'https://unidata-nexrad-level2.s3.amazonaws.com';
const parser = new XMLParser();

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** List the `_V06` object keys for one site on one UTC day. */
async function listDay(site: string, d: Date): Promise<string[]> {
  const prefix = `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}/${site}/`;
  const url = `${BUCKET}/?list-type=2&prefix=${prefix}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) return [];
  const xml = await res.text();
  const parsed = parser.parse(xml);
  const contents = parsed?.ListBucketResult?.Contents;
  if (!contents) return [];
  const arr = Array.isArray(contents) ? contents : [contents];
  // Keep complete-volume files only; drop `_V06_MDM` sidecars and anything else.
  return arr
    .map((c: { Key?: unknown }) => c.Key)
    .filter((k: unknown): k is string => typeof k === 'string' && k.endsWith('_V06'));
  // A single site/day is well under 1000 objects, so no pagination is needed.
}

/** Derive an ISO 8601 UTC timestamp from a `_V06` key. */
function keyToISO(key: string): string {
  const file = key.split('/').pop() ?? key;
  const m = file.match(/(\d{8})_(\d{6})_V06$/);
  if (!m) return '';
  const [, ymd, hms] = m;
  return (
    `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}T` +
    `${hms.slice(0, 2)}:${hms.slice(2, 4)}:${hms.slice(4, 6)}Z`
  );
}

/**
 * The `n` most recent volume scans for a site, oldest -> newest.
 * Unions yesterday + today (UTC) so the window is intact just after 00:00 UTC.
 * Keys are named `...YYYYMMDD_HHMMSS_V06`, so lexical sort == chronological.
 */
export async function listRecentScans(site: string, n = 20): Promise<ScanMeta[]> {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86_400_000);
  const [prev, today] = await Promise.all([listDay(site, yesterday), listDay(site, now)]);
  const keys = [...prev, ...today];
  keys.sort();
  return keys.slice(-n).map((key) => ({ key, timestamp: keyToISO(key) }));
}
