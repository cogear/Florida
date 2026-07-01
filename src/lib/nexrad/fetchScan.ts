const BUCKET = 'https://unidata-nexrad-level2.s3.amazonaws.com';

/** Download a Level II `_V06` volume file from the public archive bucket. */
export async function fetchScanBuffer(key: string): Promise<Buffer> {
  // `no-store`: these are ~7 MB blobs; we cache the *processed* geometry
  // ourselves (see cache.ts) rather than the raw file in Next's fetch cache.
  const res = await fetch(`${BUCKET}/${key}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`S3 ${res.status} fetching ${key}`);
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}
