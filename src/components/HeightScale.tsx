'use client';

import { Line, Html } from '@react-three/drei';
import { ringPoints } from '@/lib/geo';

const TICKS_KM = [5, 10, 15]; // altitude reference marks

const LABEL_STYLE: React.CSSProperties = {
  color: '#e6b64f',
  font: '600 11px system-ui, sans-serif',
  transform: 'translate(-50%, -50%)',
  pointerEvents: 'none',
  textShadow: '0 0 4px #000',
  whiteSpace: 'nowrap',
};

/**
 * A vertical scale reference so heights are readable once the up-axis is
 * exaggerated. Draws a vertical ruler at the radar origin plus faint horizontal
 * "altitude planes" (rings) at 5/10/15 km — cells rising above a ring punch that
 * high. Positions bake in `exaggeration`, but labels show TRUE kilometers.
 */
export function HeightScale({
  exaggeration,
  ringRadiusKm = 250,
}: {
  exaggeration: number;
  ringRadiusKm?: number;
}) {
  const top = 18 * exaggeration;

  return (
    <group>
      {/* vertical ruler at the radar origin */}
      <Line
        points={[
          [0, 0, 0],
          [0, top, 0],
        ]}
        color="#6b5324"
        lineWidth={1}
        transparent
        opacity={0.7}
      />

      {TICKS_KM.map((km) => {
        const y = km * exaggeration;
        return (
          <group key={km}>
            {/* faint altitude plane so you can read cloud tops against it */}
            <Line points={ringPoints(ringRadiusKm, 96, y)} color="#3a2f14" lineWidth={1} transparent opacity={0.5} />
            {/* tick + label on the ruler */}
            <Line
              points={[
                [-8, y, 0],
                [8, y, 0],
              ]}
              color="#6b5324"
              lineWidth={1}
              transparent
              opacity={0.8}
            />
            <Html position={[16, y, 0]} style={LABEL_STYLE} center>
              {km} km
            </Html>
          </group>
        );
      })}
    </group>
  );
}
