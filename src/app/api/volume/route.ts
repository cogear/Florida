import type { NextRequest } from 'next/server';
import { getOrBuildVolume } from '@/lib/nexrad/volumeCache';

export const runtime = 'nodejs';

const KEY_RE = /^\d{4}\/\d{2}\/\d{2}\/[A-Z]{4}\/[A-Z]{4}\d{8}_\d{6}_V06$/;

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get('key');
  const site = req.nextUrl.searchParams.get('site') ?? '';
  if (!key || !KEY_RE.test(key)) {
    return new Response('bad or missing key', { status: 400 });
  }
  // Reject site/key mismatches (e.g. a stale scan list right after a site
  // switch) before burning seconds building the wrong volume.
  if (key.split('/')[3] !== site) {
    return new Response('key does not belong to site', { status: 400 });
  }

  try {
    const vol = await getOrBuildVolume(key, site);
    const body = new Uint8Array(vol.data); // copy into a fresh ArrayBuffer for the response
    return new Response(body, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(body.byteLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Vol-Dims': `${vol.sx},${vol.sy},${vol.sz}`,
        'X-Vol-Ext': vol.ext.join(','),
      },
    });
  } catch (e) {
    console.error('[volume] error', key, e);
    return new Response(`error: ${(e as Error).message}`, { status: 502 });
  }
}
