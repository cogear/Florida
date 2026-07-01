'use client';

import type { SiteMeta } from '@/lib/types';

export function SiteSelector({
  sites,
  value,
  onChange,
  disabled,
}: {
  sites: SiteMeta[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="field">
      <span className="field-label">Radar site</span>
      <select
        className="select"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {sites.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({s.id})
          </option>
        ))}
      </select>
    </label>
  );
}
