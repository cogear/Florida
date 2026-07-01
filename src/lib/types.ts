export interface SiteMeta {
  id: string; // ICAO, e.g. "KTBW"
  name: string; // friendly city name
  lat: number;
  lon: number;
  elevMeters: number;
}

export interface ScanMeta {
  key: string; // full S3 object key, e.g. "2026/07/01/KTBW/KTBW20260701_150041_V06"
  timestamp: string; // ISO 8601 UTC derived from the key
}
