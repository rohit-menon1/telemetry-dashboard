import { useEffect, useState } from 'react';
import { STATUSES, satelliteIdSchema, type TelemetryStatus } from '@telemetry/shared';
import { SearchIcon } from './Icons';

export const FILTER_DEBOUNCE_MS = 300;

const STATUS_OPTIONS = ['', ...STATUSES] as const;

interface Props {
  satelliteId: string;
  status: '' | TelemetryStatus;
  onSatelliteChange: (value: string) => void;
  onStatusChange: (value: '' | TelemetryStatus) => void;
}

export function FiltersBar({ satelliteId, status, onSatelliteChange, onStatusChange }: Props) {
  const [text, setText] = useState(satelliteId);

  const wanted = text.trim();
  const check = wanted ? satelliteIdSchema.safeParse(wanted) : null;
  const problem = check?.error?.issues[0].message;

  useEffect(() => {
    if (problem || wanted === satelliteId) return;
    const timer = setTimeout(() => onSatelliteChange(wanted), FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [wanted, problem, satelliteId, onSatelliteChange]);

  return (
    <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
      <div className="search">
        <label htmlFor="filter-satellite" className="visually-hidden">
          Satellite ID
        </label>
        <SearchIcon />
        <input
          id="filter-satellite"
          className="input"
          type="search"
          placeholder="Satellite ID, e.g. ISS"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? 'filter-satellite-error' : undefined}
        />
      </div>
      <fieldset className="segments">
        <legend className="visually-hidden">Status</legend>
        {STATUS_OPTIONS.map((s) => (
          <label key={s} className={`segment status-${s || 'any'}`}>
            <input
              type="radio"
              name="status-filter"
              className="visually-hidden"
              checked={status === s}
              onChange={() => onStatusChange(s)}
            />
            {s && <span className="status-mark" aria-hidden="true" />}
            {s ? s[0].toUpperCase() + s.slice(1) : 'All'}
          </label>
        ))}
      </fieldset>
      {problem && (
        <span id="filter-satellite-error" className="field-error filter-error" role="alert">
          {problem}
        </span>
      )}
    </form>
  );
}
