'use client';

import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { SiteMeta } from '@/lib/types';

export type MapStyle = 'dark' | 'satellite' | 'off';

const RE = 6371; // earth radius km (matches lib/geo)
const D2R = Math.PI / 180;
const HALF_KM = 270; // covers the 250 km range rings with margin
const ZOOM = 9; // ~70 km tiles at Florida latitudes -> ~2500 px texture

function tileUrl(style: MapStyle, z: number, x: number, y: number): string {
  // Voyager is a light, readable style; the material tint dims it to fit the
  // dark UI. (CARTO's dark style is unusable here: its water is lighter than
  // its land, so any brightness lift makes the ocean glow.)
  return style === 'satellite'
    ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
    : `https://basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}.png`;
}

/** lon/lat -> global web-mercator pixel coords at the given zoom. */
function mercatorPx(lon: number, lat: number, z: number): [number, number] {
  const size = 256 * 2 ** z;
  const s = Math.sin(lat * D2R);
  const x = ((lon + 180) / 360) * size;
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size;
  return [x, y];
}

/**
 * Basemap tiles draped on a ground plane under the radar. The scene uses a
 * radar-centered equirectangular projection while tiles are web-mercator, so
 * the plane is subdivided and each vertex gets a UV computed through the
 * mercator transform — keeping the imagery aligned with the coastline overlay.
 */
export function GroundMap({ site, mapStyle }: { site: SiteMeta; mapStyle: MapStyle }) {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);

  // Tile grid covering the ground extent around this site.
  const grid = useMemo(() => {
    const dLat = HALF_KM / (D2R * RE); // km -> degrees latitude (~111 km/deg)
    const dLon = dLat / Math.cos(site.lat * D2R);
    const [pxMin, pyMin] = mercatorPx(site.lon - dLon, site.lat + dLat, ZOOM);
    const [pxMax, pyMax] = mercatorPx(site.lon + dLon, site.lat - dLat, ZOOM);
    const tx0 = Math.floor(pxMin / 256);
    const ty0 = Math.floor(pyMin / 256);
    const tx1 = Math.floor(pxMax / 256);
    const ty1 = Math.floor(pyMax / 256);
    return { tx0, ty0, tx1, ty1, originX: tx0 * 256, originY: ty0 * 256 };
  }, [site.lon, site.lat]);

  // Stitch tiles into a canvas as they arrive; the texture updates in place.
  useEffect(() => {
    if (mapStyle === 'off') {
      setTexture(null);
      return;
    }
    let alive = true;
    const canvas = document.createElement('canvas');
    canvas.width = (grid.tx1 - grid.tx0 + 1) * 256;
    canvas.height = (grid.ty1 - grid.ty0 + 1) * 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8; // keeps ground detail readable at grazing view angles
    setTexture(tex);

    for (let tx = grid.tx0; tx <= grid.tx1; tx++) {
      for (let ty = grid.ty0; ty <= grid.ty1; ty++) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (!alive) return;
          ctx.drawImage(img, (tx - grid.tx0) * 256, (ty - grid.ty0) * 256);
          tex.needsUpdate = true;
        };
        img.src = tileUrl(mapStyle, ZOOM, tx, ty);
      }
    }

    return () => {
      alive = false;
      tex.dispose();
    };
  }, [grid, mapStyle]);

  // Subdivided plane with mercator-corrected UVs.
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(HALF_KM * 2, HALF_KM * 2, 64, 64);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const canvasW = (grid.tx1 - grid.tx0 + 1) * 256;
    const canvasH = (grid.ty1 - grid.ty0 + 1) * 256;
    for (let i = 0; i < pos.count; i++) {
      const east = pos.getX(i);
      const north = pos.getY(i);
      const lon = site.lon + east / (D2R * RE * Math.cos(site.lat * D2R));
      const lat = site.lat + north / (D2R * RE);
      const [mx, my] = mercatorPx(lon, lat, ZOOM);
      uv.setXY(i, (mx - grid.originX) / canvasW, 1 - (my - grid.originY) / canvasH);
    }
    geo.rotateX(-Math.PI / 2); // lay flat: local +y (north) -> scene -z
    return geo;
  }, [grid, site.lon, site.lat]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  if (!texture || mapStyle === 'off') return null;

  return (
    <mesh geometry={geometry} position={[0, -0.05, 0]}>
      <meshBasicMaterial
        map={texture}
        // Dim both styles so they sit under the dark UI without glare.
        color={mapStyle === 'satellite' ? '#b5bdc2' : '#82898f'}
      />
    </mesh>
  );
}
