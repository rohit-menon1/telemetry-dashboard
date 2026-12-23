import type { SortField, TelemetryReading } from '@telemetry/shared';
import { formatAltitude, formatLocal, formatUtc, formatVelocity } from '../utils/format';
import { StatusLabel } from './StatusLabel';
import { TrashIcon } from './Icons';

interface Props {
  rows: TelemetryReading[];
  sortBy: SortField;
  order: 'asc' | 'desc';
  busy: boolean;
  onSort: (field: SortField) => void;
  onDelete: (reading: TelemetryReading) => void;
}

function SortHeader(props: {
  field: SortField;
  label: string;
  sortBy: SortField;
  order: 'asc' | 'desc';
  numeric?: boolean;
  onSort: (field: SortField) => void;
}) {
  const active = props.sortBy === props.field;
  return (
    <th
      scope="col"
      className={props.numeric ? 'num' : undefined}
      aria-sort={active ? (props.order === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button type="button" className="th-btn" onClick={() => props.onSort(props.field)}>
        {props.label}
        <span aria-hidden="true" className="sort-arrow">
          {active ? (props.order === 'asc' ? '▲' : '▼') : ''}
        </span>
      </button>
    </th>
  );
}

export function TelemetryTable({ rows, sortBy, order, busy, onSort, onDelete }: Props) {
  const sortProps = { sortBy, order, onSort };
  return (
    <div className="table-wrap" aria-busy={busy}>
      <table className={busy ? 'table is-busy' : 'table'}>
        <colgroup>
          <col style={{ width: '24%' }} />
          <col style={{ width: '24%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '7%' }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Satellite ID</th>
            <SortHeader field="timestamp" label="Timestamp (UTC)" {...sortProps} />
            <SortHeader field="altitude" label="Altitude (km)" numeric {...sortProps} />
            <SortHeader field="velocity" label="Velocity (km/s)" numeric {...sortProps} />
            <th scope="col">Health status</th>
            <th scope="col">
              <span className="visually-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.satelliteId}</th>
              <td>
                <time dateTime={r.timestamp} title={`Local: ${formatLocal(r.timestamp)}`}>
                  {formatUtc(r.timestamp)}
                </time>
              </td>
              <td className="num" title={`${r.altitude} km`}>
                {formatAltitude(r.altitude)}
              </td>
              <td className="num" title={`${r.velocity} km/s`}>
                {formatVelocity(r.velocity)}
              </td>
              <td>
                <StatusLabel status={r.status} />
              </td>
              <td className="num">
                <button
                  type="button"
                  className="icon-btn icon-btn-danger"
                  title="Delete"
                  aria-label={`Delete reading for ${r.satelliteId} at ${formatUtc(r.timestamp)}`}
                  onClick={() => onDelete(r)}
                >
                  <TrashIcon />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
