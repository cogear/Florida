'use client';

import { DBZ_STOPS } from '@/lib/colorScale';

// Show a compact subset of the scale so the legend stays short.
const SHOWN = DBZ_STOPS.filter((s) => s.dbz % 10 === 0 || s.dbz === 5);

export function Legend() {
  return (
    <div className="legend">
      <div className="legend-title">Reflectivity (dBZ)</div>
      <div className="legend-bar">
        {DBZ_STOPS.map((s) => (
          <div key={s.dbz} className="legend-cell" style={{ background: s.hex }} title={`${s.dbz} dBZ`} />
        ))}
      </div>
      <div className="legend-ticks">
        {SHOWN.map((s) => (
          <span key={s.dbz}>{s.dbz}</span>
        ))}
      </div>
    </div>
  );
}
