'use client';

import { useEffect, useMemo, useState } from 'react';
import { Line, Html } from '@react-three/drei';
import { lonLatToEastNorth, toScene, ringPoints } from '@/lib/geo';
import type { SiteMeta } from '@/lib/types';

type Ring = [number, number][]; // [lon, lat] pairs

// GeoJSON coordinate walkers (Polygon | MultiPolygon).
function extractRings(geojson: unknown): Ring[] {
  const rings: Ring[] = [];
  const pushGeom = (geom: { type?: string; coordinates?: unknown }) => {
    if (!geom || !geom.coordinates) return;
    if (geom.type === 'Polygon') {
      for (const ring of geom.coordinates as Ring[]) rings.push(ring);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates as Ring[][]) for (const ring of poly) rings.push(ring);
    }
  };
  const g = geojson as { type?: string; features?: { geometry?: unknown }[]; geometry?: unknown };
  if (g?.type === 'FeatureCollection' && Array.isArray(g.features)) {
    for (const f of g.features) pushGeom(f.geometry as { type?: string; coordinates?: unknown });
  } else if (g?.type === 'Feature') {
    pushGeom(g.geometry as { type?: string; coordinates?: unknown });
  } else {
    pushGeom(g as { type?: string; coordinates?: unknown });
  }
  return rings;
}

let outlinePromise: Promise<Ring[]> | null = null;
function loadOutline(): Promise<Ring[]> {
  if (!outlinePromise) {
    outlinePromise = fetch('/florida.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j ? extractRings(j) : []))
      .catch(() => []);
  }
  return outlinePromise;
}

const RANGE_RINGS = [50, 100, 150, 200, 250];
const LABEL_STYLE: React.CSSProperties = {
  color: '#7fb2cf',
  font: '600 12px system-ui, sans-serif',
  transform: 'translate(-50%, -50%)',
  pointerEvents: 'none',
  textShadow: '0 0 4px #000',
};

/** Coastline outline, range rings, cardinal labels and the radar-origin marker. */
export function GroundReference({ site }: { site: SiteMeta }) {
  const [rings, setRings] = useState<Ring[]>([]);
  useEffect(() => {
    let alive = true;
    loadOutline().then((r) => alive && setRings(r));
    return () => {
      alive = false;
    };
  }, []);

  const coastLines = useMemo(() => {
    return rings
      .map((ring) =>
        ring.map(([lon, lat]) => {
          const [e, n] = lonLatToEastNorth(lon, lat, site.lon, site.lat);
          return toScene(e, n, 0.05);
        }),
      )
      .filter((pts) => pts.length > 1);
  }, [rings, site]);

  return (
    <group>
      {coastLines.map((pts, i) => (
        <Line key={i} points={pts} color="#2f7391" lineWidth={1.2} transparent opacity={0.75} />
      ))}

      {RANGE_RINGS.map((r) => (
        <Line key={r} points={ringPoints(r)} color="#22384a" lineWidth={1} transparent opacity={0.6} />
      ))}

      {/* radar origin */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[2, 16, 16]} />
        <meshBasicMaterial color="#ffd54a" />
      </mesh>

      <Html position={toScene(0, 262, 1)} style={LABEL_STYLE} center>
        N
      </Html>
      <Html position={toScene(0, -262, 1)} style={LABEL_STYLE} center>
        S
      </Html>
      <Html position={toScene(262, 0, 1)} style={LABEL_STYLE} center>
        E
      </Html>
      <Html position={toScene(-262, 0, 1)} style={LABEL_STYLE} center>
        W
      </Html>
    </group>
  );
}
