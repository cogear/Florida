import type { SiteMeta } from './types';

// Florida WSR-88D (NEXRAD) sites. Coordinates are the published tower
// locations; elevMeters is the antenna site elevation. Verify against the
// official NWS radar-site list if exact alignment matters.
export const SITES: SiteMeta[] = [
  { id: 'KTBW', name: 'Tampa Bay', lat: 27.7056, lon: -82.4017, elevMeters: 12 },
  { id: 'KAMX', name: 'Miami', lat: 25.6111, lon: -80.4128, elevMeters: 4 },
  { id: 'KMLB', name: 'Melbourne', lat: 28.1131, lon: -80.6540, elevMeters: 11 },
  { id: 'KJAX', name: 'Jacksonville', lat: 30.4847, lon: -81.7019, elevMeters: 10 },
  { id: 'KTLH', name: 'Tallahassee', lat: 30.3975, lon: -84.3289, elevMeters: 19 },
  { id: 'KEVX', name: 'Eglin / NW Florida', lat: 30.5644, lon: -85.9214, elevMeters: 43 },
  { id: 'KBYX', name: 'Key West', lat: 24.5975, lon: -81.7031, elevMeters: 3 },
];

export function getSite(id: string): SiteMeta | undefined {
  return SITES.find((s) => s.id === id);
}

export const DEFAULT_SITE_ID = 'KTBW';
