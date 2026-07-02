'use client';

import { Canvas } from '@react-three/fiber';
import { OrbitControls, FlyControls } from '@react-three/drei';
import { PointCloud } from './PointCloud';
import { VolumeCloud } from './VolumeCloud';
import { GroundReference } from './GroundReference';
import { GroundMap, type MapStyle } from './GroundMap';
import { HeightScale } from './HeightScale';
import { CameraRig } from './CameraRig';
import type { Frame } from './useScanData';
import type { VolumeFrame } from './useVolumeData';
import type { SiteMeta } from '@/lib/types';

export type RenderMode = 'points' | 'volume';

export function RadarScene({
  mode,
  frame,
  volume,
  site,
  fly,
  pointSize,
  vertExaggeration,
  volumeDensity,
  volumeMinDbz,
  elevationDeg,
  onElevationChange,
  mapStyle,
}: {
  mode: RenderMode;
  frame: Frame | null;
  volume: VolumeFrame | null;
  site: SiteMeta;
  fly: boolean;
  pointSize: number;
  vertExaggeration: number;
  volumeDensity: number;
  volumeMinDbz: number;
  elevationDeg: number;
  onElevationChange: (deg: number) => void;
  mapStyle: MapStyle;
}) {
  return (
    <Canvas
      camera={{ position: [170, 140, 170], near: 0.5, far: 5000, fov: 55 }}
      dpr={[1, 2]}
      gl={{ antialias: true }}
    >
      <color attach="background" args={['#05070d']} />
      <fog attach="fog" args={['#05070d', 400, 1400]} />
      <ambientLight intensity={0.9} />

      <GroundMap site={site} mapStyle={mapStyle} />
      <GroundReference site={site} />
      <HeightScale exaggeration={vertExaggeration} />
      {mode === 'volume' ? (
        volume && (
          <VolumeCloud volume={volume} vertExaggeration={vertExaggeration} density={volumeDensity} minDbz={volumeMinDbz} />
        )
      ) : (
        /* Non-uniform Y scale exaggerates cloud height so vertical structure is visible. */
        <group scale={[1, vertExaggeration, 1]}>
          {frame && frame.count > 0 && <PointCloud frame={frame} pointSize={pointSize} />}
        </group>
      )}

      {fly ? (
        <FlyControls movementSpeed={90} rollSpeed={0.4} dragToLook />
      ) : (
        <>
          <OrbitControls
            makeDefault
            target={[0, 0, 0]}
            enablePan
            enableDamping
            dampingFactor={0.08}
            maxDistance={1600}
            minDistance={4}
          />
          <CameraRig elevationDeg={elevationDeg} onElevationChange={onElevationChange} />
        </>
      )}
    </Canvas>
  );
}
