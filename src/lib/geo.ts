// Local geographic helpers: project lon/lat to a radar-centered plane (km)
// and map to three.js world coordinates.
//
// three.js axis convention used throughout this app:
//   x = east (km), y = up/height (km), z = -north (km)
// so that "north" points toward -Z and the scene is right-handed with Y up.

const RE = 6371; // earth radius km
const D2R = Math.PI / 180;

/** Equirectangular projection around (lon0, lat0). Returns [east_km, north_km]. */
export function lonLatToEastNorth(
  lon: number,
  lat: number,
  lon0: number,
  lat0: number,
): [number, number] {
  const east = (lon - lon0) * D2R * RE * Math.cos(lat0 * D2R);
  const north = (lat - lat0) * D2R * RE;
  return [east, north];
}

/** east/north/up (km) -> three.js [x, y, z]. */
export function toScene(east: number, north: number, up = 0): [number, number, number] {
  return [east, up, -north];
}

/** Points forming a horizontal circle of the given radius (km) at height y. */
export function ringPoints(radiusKm: number, segments = 128, y = 0): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([Math.cos(a) * radiusKm, y, Math.sin(a) * radiusKm]);
  }
  return pts;
}
