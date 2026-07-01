'use client';

import type { ScanMeta } from '@/lib/types';

function formatStamp(iso: string): { local: string; utc: string } {
  if (!iso) return { local: '—', utc: '' };
  const d = new Date(iso);
  const local = d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const utc = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}Z`;
  return { local, utc };
}

export function TimeScrubber({
  scans,
  index,
  onIndex,
  playing,
  onTogglePlay,
  loading,
}: {
  scans: ScanMeta[];
  index: number;
  onIndex: (i: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  loading: boolean;
}) {
  const current = scans[index];
  const { local, utc } = formatStamp(current?.timestamp ?? '');
  const hasScans = scans.length > 0;

  return (
    <div className="scrubber">
      <button
        className="play-btn"
        onClick={onTogglePlay}
        disabled={!hasScans}
        aria-label={playing ? 'Pause' : 'Play'}
      >
        {playing ? '❚❚' : '►'}
      </button>

      <input
        className="slider"
        type="range"
        min={0}
        max={Math.max(0, scans.length - 1)}
        value={index}
        disabled={!hasScans}
        onChange={(e) => onIndex(Number(e.target.value))}
      />

      <div className="stamp">
        <span className="stamp-main">
          {local} <span className="stamp-utc">{utc}</span>
          {loading && <span className="stamp-loading"> · loading…</span>}
        </span>
        <span className="stamp-sub">
          {hasScans ? `frame ${index + 1} / ${scans.length}` : 'no scans'}
        </span>
      </div>
    </div>
  );
}
