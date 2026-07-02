'use client';

import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

type OrbitLike = {
  minPolarAngle: number;
  maxPolarAngle: number;
  enableDamping: boolean;
  getPolarAngle: () => number;
  update: () => void;
  addEventListener: (type: string, fn: () => void) => void;
  removeEventListener: (type: string, fn: () => void) => void;
};

// Same range the slider covers: 2° (side-on) .. 85° (top-down).
const MIN_ELEV = 2;
const MAX_ELEV = 85;
const MIN_PHI = THREE.MathUtils.degToRad(90 - MAX_ELEV);
const MAX_PHI = THREE.MathUtils.degToRad(90 - MIN_ELEV);

/**
 * Two-way binding between camera tilt and the "Viewing angle" control.
 * Dragging up/down tilts the camera (OrbitControls polar angle) and reports
 * the elevation back to the slider; moving the slider tilts the camera.
 *
 * elevationDeg: ~2° = side-on profile (best for reading cloud height),
 *               ~85° = straight-down map view.
 */
export function CameraRig({
  elevationDeg,
  onElevationChange,
}: {
  elevationDeg: number;
  onElevationChange: (deg: number) => void;
}) {
  // OrbitControls registers itself here via `makeDefault`.
  const controls = useThree((s) => s.controls) as OrbitLike | null;

  // Allow vertical orbit within the slider's range.
  useEffect(() => {
    if (!controls) return;
    controls.minPolarAngle = MIN_PHI;
    controls.maxPolarAngle = MAX_PHI;
    controls.update();
    return () => {
      // release the limits if this rig unmounts (e.g. switching to fly mode)
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;
    };
  }, [controls]);

  // Camera -> slider: report tilt while dragging. Refs keep the listener
  // subscribed once without re-running on every prop change.
  const reportRef = useRef(onElevationChange);
  reportRef.current = onElevationChange;
  const elevRef = useRef(elevationDeg);
  elevRef.current = elevationDeg;
  useEffect(() => {
    if (!controls) return;
    const onChange = () => {
      const deg = Math.round(90 - THREE.MathUtils.radToDeg(controls.getPolarAngle()));
      if (deg !== elevRef.current) reportRef.current(deg);
    };
    controls.addEventListener('change', onChange);
    return () => controls.removeEventListener('change', onChange);
  }, [controls]);

  // Slider -> camera. The 0.75° dead-band skips the echo of a drag-initiated
  // update (reports are rounded to whole degrees) so we never fight the user
  // mid-drag; real slider moves exceed it and snap the camera.
  useEffect(() => {
    if (!controls) return;
    const current = 90 - THREE.MathUtils.radToDeg(controls.getPolarAngle());
    if (Math.abs(current - elevationDeg) < 0.75) return;
    // OrbitControls has no polar setter; lock min==max, update, then unlock.
    // Damping off for the one update() so leftover drag momentum is consumed
    // in that step instead of gliding the camera away from the snap target.
    const phi = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(90 - elevationDeg), MIN_PHI, MAX_PHI);
    const hadDamping = controls.enableDamping;
    controls.enableDamping = false;
    controls.minPolarAngle = phi;
    controls.maxPolarAngle = phi;
    controls.update();
    controls.enableDamping = hadDamping;
    controls.minPolarAngle = MIN_PHI;
    controls.maxPolarAngle = MAX_PHI;
  }, [controls, elevationDeg]);

  return null;
}
