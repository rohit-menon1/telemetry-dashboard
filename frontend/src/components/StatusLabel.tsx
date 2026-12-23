import type { TelemetryStatus } from '@telemetry/shared';

const LABELS: Record<TelemetryStatus, string> = { healthy: 'Healthy', warning: 'Warning', critical: 'Critical' };

export function StatusLabel({ status }: { status: TelemetryStatus }) {
  return (
    <span className={`status status-${status}`}>
      <span className="status-mark" aria-hidden="true" />
      {LABELS[status]}
    </span>
  );
}
