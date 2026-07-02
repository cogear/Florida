import type { NextRequest } from 'next/server';
import { getOrBuildScan } from '@/lib/nexrad/cache';

// The Level II parser needs the Node runtime (Buffer + bundled bzip2).
export const runtime = 'nodejs';

// Only accept keys shaped exactly like a Level II volume object; we always
// prepend the fixed bucket host, so this prevents fetching arbitrary URLs.
const KEY_RE = /^\d{4}\/\d{2}\/\d{2}\/[A-Z]{4}\/[A-Z]{4}\d{8}_\d{6}_V06$/;

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get('key');
  const site = req.nextUrl.searchParams.get('site') ?? '';
  if (!key || !KEY_RE.test(key)) {
    return new Response('bad or missing key', { status: 400 });
  }
  // Reject site/key mismatches (e.g. a stale scan list right after a site
  // switch) before burning seconds parsing the wrong scan.
  if (key.split('/')[3] !== site) {
    return new Response('key does not belong to site', { status: 400 });
  }

  try {
    const { buffer, count } = await getOrBuildScan(key, site);
    return new Response(buffer, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buffer.byteLength),
        // Object keys are immutable -> cache aggressively at the browser/CDN.
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Point-Count': String(count),
      },
    });
  } catch (e) {
    console.error('[scan] error', key, e);
    return new Response(`error: ${(e as Error).message}`, { status: 502 });
  }
}
