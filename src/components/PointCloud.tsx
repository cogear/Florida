'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Frame } from './useScanData';
import { dbzToRGB } from '@/lib/colorScale';

// A soft round disc used as the point sprite. Solid core out to ~70% radius,
// then a short falloff so edges anti-alias instead of looking like squares.
let discTexture: THREE.Texture | null = null;
function getDiscTexture(): THREE.Texture {
  if (discTexture) return discTexture;
  const s = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.6, 'rgba(255,255,255,1)');
  g.addColorStop(0.82, 'rgba(255,255,255,0.6)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  discTexture = new THREE.CanvasTexture(canvas);
  return discTexture;
}

/** Renders one radar volume scan as a cloud of round, occluding points. */
export function PointCloud({ frame, pointSize }: { frame: Frame; pointSize: number }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(frame.positions, 3));

    const colors = new Float32Array(frame.count * 3);
    for (let i = 0; i < frame.count; i++) {
      const [r, gr, b] = dbzToRGB(frame.dbz[i] - 32);
      colors[i * 3] = r;
      colors[i * 3 + 1] = gr;
      colors[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeBoundingSphere();
    return g;
  }, [frame]);

  // Free the GPU buffer whenever the frame swaps (prevents VRAM growth while scrubbing).
  useEffect(() => () => geometry.dispose(), [geometry]);

  const materialRef = useRef<THREE.PointsMaterial | null>(null);
  if (!materialRef.current) {
    const mat = new THREE.PointsMaterial({
      map: getDiscTexture(),
      vertexColors: true,
      size: pointSize,
      sizeAttenuation: true,
      // Opaque round discs (alpha-tested) so points OCCLUDE each other and read
      // as a solid mass. alphaToCoverage + the canvas MSAA smooth the edges.
      transparent: false,
      alphaTest: 0.5,
      depthWrite: true,
    });
    mat.alphaToCoverage = true;
    materialRef.current = mat;
  }
  useEffect(() => {
    if (materialRef.current) materialRef.current.size = pointSize;
  }, [pointSize]);
  useEffect(() => {
    const mat = materialRef.current;
    return () => mat?.dispose();
  }, []);

  return <points geometry={geometry} material={materialRef.current} />;
}
