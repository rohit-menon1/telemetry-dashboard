import type { ApiError } from '../api/telemetryApi';

interface Props {
  error: ApiError;
  hasData: boolean;
  onRetry: () => void;
}

export function ErrorBanner({ error, hasData, onRetry }: Props) {
  const unreachable = error.kind === 'network' || error.kind === 'timeout';
  return (
    <div className="banner" role="alert">
      <span>
        {unreachable ? error.message : `The server returned an error: ${error.message}.`}
        {hasData && ' The table shows the last data that loaded, so it may not match your filters.'}
      </span>
      <button type="button" className="btn" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
