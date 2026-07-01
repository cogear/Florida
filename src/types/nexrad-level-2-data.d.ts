// Minimal type declarations for the untyped `nexrad-level-2-data` package.
// Covers only the surface this app uses (high-res reflectivity). Verified
// against src/index.js and src/classes/Level2Record-31.js of v2.4.x.
declare module 'nexrad-level-2-data' {
  /** A single moment data block (e.g. reflectivity) for one radial. */
  export interface HighResData {
    block_type: string;
    gate_count: number;
    /** distance to first gate, in KM (parser divides raw meters by 1000) */
    first_gate: number;
    /** gate spacing, in KM */
    gate_size: number;
    scale: number;
    offset: number;
    /** already decoded to physical dBZ; null = below-threshold / range-folded */
    moment_data: (number | null)[];
  }

  /** One radial's message-31 record. */
  export interface Level2Record {
    azimuth: number; // degrees, from north, clockwise
    elevation_angle: number; // degrees
    elevation_number: number;
    reflect?: HighResData;
    velocity?: HighResData;
    [key: string]: unknown;
  }

  export interface ParserOptions {
    logger?: false | { log: (...a: unknown[]) => void; warn: (...a: unknown[]) => void; error: (...a: unknown[]) => void };
  }

  export class Level2Radar {
    constructor(file: Buffer, options?: ParserOptions);
    data: Record<number, { record: Level2Record }[]>;
    header: { ICAO?: string; [key: string]: unknown };
    vcp: unknown;
    hasGaps: boolean;
    isTruncated: boolean;
    setElevation(elevation: number): void;
    listElevations(): number[];
    getScans(): number;
    getAzimuth(scan?: number): number | number[];
    getHeader(scan?: number): Level2Record | Level2Record[];
    getHighresReflectivity(scan?: number): HighResData | HighResData[];
    static combineData(...data: Level2Radar[]): Level2Radar;
  }
}
