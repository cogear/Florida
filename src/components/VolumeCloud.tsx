'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { VolumeFrame } from './useVolumeData';

const vertexShader = /* glsl */ `
out vec3 vOrigin;
out vec3 vDirection;
void main() {
  // Camera position expressed in this box's local space (box spans -0.5..0.5).
  vOrigin = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vDirection = position - vOrigin;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fragmentShader = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec3 vOrigin;
in vec3 vDirection;
out vec4 color;

uniform sampler3D uData;
uniform float uSteps;
uniform float uMinDbz;
uniform float uDensity;
uniform vec3 uVoxel;    // one texel in texture coords
uniform vec3 uLightDir; // normalized light direction

vec2 hitBox(vec3 orig, vec3 dir) {
  const vec3 boxMin = vec3(-0.5);
  const vec3 boxMax = vec3(0.5);
  vec3 invDir = 1.0 / dir;
  vec3 tmin = (boxMin - orig) * invDir;
  vec3 tmax = (boxMax - orig) * invDir;
  vec3 t1 = min(tmin, tmax);
  vec3 t2 = max(tmin, tmax);
  float tN = max(max(t1.x, t1.y), t1.z);
  float tF = min(min(t2.x, t2.y), t2.z);
  return vec2(tN, tF);
}

// NWS-style reflectivity transfer function.
vec3 transferColor(float dbz) {
  if (dbz < 20.0) return mix(vec3(0.0, 0.55, 0.9), vec3(0.0, 0.85, 0.1), clamp((dbz - 8.0) / 12.0, 0.0, 1.0));
  if (dbz < 35.0) return mix(vec3(0.0, 0.85, 0.1), vec3(1.0, 1.0, 0.0), (dbz - 20.0) / 15.0);
  if (dbz < 50.0) return mix(vec3(1.0, 1.0, 0.0), vec3(1.0, 0.0, 0.0), (dbz - 35.0) / 15.0);
  return mix(vec3(1.0, 0.0, 0.0), vec3(1.0, 0.2, 1.0), clamp((dbz - 50.0) / 20.0, 0.0, 1.0));
}

void main() {
  vec3 rayDir = normalize(vDirection);
  vec2 bounds = hitBox(vOrigin, rayDir);
  if (bounds.x > bounds.y) discard;
  bounds.x = max(bounds.x, 0.0);

  vec3 inc = rayDir * (bounds.y - bounds.x) / uSteps;
  // Dither the ray start by a fraction of a step to break up slice banding.
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 p = vOrigin + (bounds.x + jitter * length(inc)) * rayDir;

  vec4 acc = vec4(0.0);
  for (int i = 0; i < 512; i++) {
    if (float(i) >= uSteps) break;
    vec3 tc = p + 0.5;
    float dbz = texture(uData, tc).r * 255.0;
    if (dbz > uMinDbz) {
      // Surface normal from the density gradient -> diffuse shading gives the
      // cloud solid 3D form instead of flat fog.
      float gx = texture(uData, tc + vec3(uVoxel.x, 0.0, 0.0)).r - texture(uData, tc - vec3(uVoxel.x, 0.0, 0.0)).r;
      float gy = texture(uData, tc + vec3(0.0, uVoxel.y, 0.0)).r - texture(uData, tc - vec3(0.0, uVoxel.y, 0.0)).r;
      float gz = texture(uData, tc + vec3(0.0, 0.0, uVoxel.z)).r - texture(uData, tc - vec3(0.0, 0.0, uVoxel.z)).r;
      vec3 nrm = normalize(-vec3(gx, gy, gz) + 1e-5);
      float diff = max(dot(nrm, uLightDir), 0.0);
      float shade = 0.45 + 0.75 * diff;

      // Glass-shell look: a thin crisp skin where dBZ crosses the cutoff, a
      // clear interior, then a fill that fades in with intensity and turns
      // solid for the strongest echoes (~47 dBZ+) — so outer layers stay
      // see-through all the way to the core.
      float skin = smoothstep(uMinDbz, uMinDbz + 2.0, dbz) * (1.0 - smoothstep(uMinDbz + 2.0, uMinDbz + 4.0, dbz));
      float fill = smoothstep(uMinDbz + 4.0, 47.0, dbz);
      // Skin at 0.15 and a cubic fill keep the outer shell and mid-intensity
      // layers faint so the solid red core reads clearly through them.
      float a = clamp((skin * 0.15 + fill * fill * fill) * uDensity * 4.0, 0.0, 1.0);
      vec3 c = transferColor(dbz) * shade;
      acc.rgb += (1.0 - acc.a) * a * c;
      acc.a += (1.0 - acc.a) * a;
      if (acc.a > 0.98) break;
    }
    p += inc;
  }

  if (acc.a < 0.01) discard;
  color = acc;
}
`;

/** Raymarched volumetric rendering of a gridded radar scan. */
export function VolumeCloud({
  volume,
  vertExaggeration,
  density,
  minDbz,
}: {
  volume: VolumeFrame;
  vertExaggeration: number;
  density: number;
  minDbz: number;
}) {
  const texture = useMemo(() => {
    const tex = new THREE.Data3DTexture(volume.data, volume.sx, volume.sy, volume.sz);
    tex.format = THREE.RedFormat;
    tex.type = THREE.UnsignedByteType;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    return tex;
  }, [volume]);

  useEffect(() => () => texture.dispose(), [texture]);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        uData: { value: texture },
        // ~384 voxels across the grid; fewer steps than that skips voxels and blurs edges.
        uSteps: { value: 384 },
        uMinDbz: { value: minDbz },
        uDensity: { value: density },
        uVoxel: { value: new THREE.Vector3(1 / volume.sx, 1 / volume.sy, 1 / volume.sz) },
        uLightDir: { value: new THREE.Vector3(0.5, 0.7, 0.55).normalize() },
      },
      vertexShader,
      fragmentShader,
      side: THREE.BackSide,
      transparent: true,
      // The raymarch loop accumulates premultiplied color; standard alpha
      // blending would multiply by alpha a second time and gray out the edges.
      premultipliedAlpha: true,
      depthWrite: false,
    });
  }, [texture, density]);

  useEffect(() => {
    material.uniforms.uDensity.value = density;
  }, [material, density]);
  useEffect(() => {
    material.uniforms.uMinDbz.value = minDbz;
  }, [material, minDbz]);
  useEffect(() => () => material.dispose(), [material]);

  const [xMin, xMax, yMin, yMax, zMin, zMax] = volume.ext;
  const sizeX = xMax - xMin;
  const sizeY = (yMax - yMin) * vertExaggeration;
  const sizeZ = zMax - zMin;
  const centerY = ((yMin + yMax) / 2) * vertExaggeration;

  const meshRef = useRef<THREE.Mesh>(null);

  return (
    <mesh ref={meshRef} position={[0, centerY, 0]} scale={[sizeX, sizeY, sizeZ]} material={material}>
      <boxGeometry args={[1, 1, 1]} />
    </mesh>
  );
}
