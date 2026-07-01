import { Level2Radar } from 'nexrad-level-2-data';

// Suppress the parser's per-radial console warnings (gaps are common and noisy);
// we surface our own summary instead.
const silentLogger = {
  log: () => {},
  warn: () => {},
  error: () => {},
};

/** Parse a Level II `_V06` buffer into a Level2Radar. Synchronous. */
export function parseVolume(buffer: Buffer): Level2Radar {
  return new Level2Radar(buffer, { logger: silentLogger });
}
