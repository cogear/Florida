'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

type OrbitLike = {
  minPolarAngle: number;
  maxPolarAngle: number;
  update: () => void;
};

/**
 * Drives the camera's "viewing angle" (elevation above the horizon) from a slider.
 *
 * elevationDeg: ~2° = side-on profile (best for reading cloud height),
 *               ~85° = straight-down map view.
 *
 * We pin the OrbitControls polar angle by locking min==max==phi (phi = 90° - elevation).
 * This makes the slider the single, deterministic tilt control while dragging still
 * rotates around the storm and scrolls to zoom — no feedback loop between the two.
 */
export function CameraRig({ elevationDeg }: { elevationDeg: number }) {
  // OrbitControls registers itself here via `makeDefault`.
  const controls = useThree((s) => s.controls) as OrbitLike | null;

  useEffect(() => {
    if (!controls) return;
    const phi = THREE.MathUtils.clamp(
      THREE.MathUtils.degToRad(90 - elevationDeg),
      0.02,
      Math.PI - 0.02,
    );
    controls.minPolarAngle = phi;
    controls.maxPolarAngle = phi;
    controls.update();
    return () => {
      // release the lock if this rig unmounts (e.g. switching to fly mode)
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;
    };
  }, [controls, elevationDeg]);

  return null;
}
