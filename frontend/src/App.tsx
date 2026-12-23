import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { CreateTelemetry, TelemetryReading } from '@telemetry/shared';
import type { TelemetryApi } from './api/telemetryApi';
import { AddTelemetryForm } from './components/AddTelemetryForm';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ErrorBanner } from './components/ErrorBanner';
import { FiltersBar } from './components/FiltersBar';
import { PlusIcon, RefreshIcon } from './components/Icons';
import { Modal } from './components/Modal';
import { Pagination } from './components/Pagination';
import { Spinner } from './components/Spinner';
import { TelemetryTable } from './components/TelemetryTable';
import { useTelemetry } from './hooks/useTelemetry';
import { formatLocal, formatUtc, formatUtcTime } from './utils/format';

export function App({ api }: { api?: TelemetryApi }) {
  const telemetry = useTelemetry(api);
  const [pendingDelete, setPendingDelete] = useState<TelemetryReading | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [filterKey, setFilterKey] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const contentRef = useRef<HTMLElement>(null);

  const hasRows = telemetry.rows.length > 0;
  const showSpinner = telemetry.phase === 'loading' && !hasRows;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  function openForm() {
    flushSync(() => setFormOpen(true));
    document.getElementById('new-satelliteId')?.focus();
  }

  async function addReading(input: CreateTelemetry) {
    try {
      await telemetry.create(input);
      setFormOpen(false);
      setNotice({ text: `Added ${input.satelliteId}` });
    } catch (err) {
      setFormOpen(true);
      throw err;
    }
  }

  function retry() {
    telemetry.reload();
    contentRef.current?.focus();
  }

  function resetFilters() {
    telemetry.resetFilters();
    setFilterKey((k) => k + 1);
    contentRef.current?.focus();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await telemetry.remove(pendingDelete.id);
      flushSync(() => setPendingDelete(null));
      contentRef.current?.focus();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete the reading.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="title">
          <h1>Satellite telemetry</h1>
          <span className="muted">Times in UTC · altitude in km · velocity in km/s</span>
        </div>
      </header>

      <main className="layout">
        <section ref={contentRef} tabIndex={-1} className="content" aria-label="Telemetry readings">
          {telemetry.error && <ErrorBanner error={telemetry.error} hasData={hasRows} onRetry={retry} />}

          <div className="card">
            <div className="toolbar">
              <FiltersBar
                key={filterKey}
                satelliteId={telemetry.query.satelliteId}
                status={telemetry.query.status}
                onSatelliteChange={telemetry.setSatelliteFilter}
                onStatusChange={telemetry.setStatusFilter}
              />
              <div className="meta">
                <span role="status" className="notice">
                  {notice?.text}
                </span>
                {telemetry.lastUpdated && (
                  <span>
                    Last updated{' '}
                    <time dateTime={telemetry.lastUpdated} title={`Local: ${formatLocal(telemetry.lastUpdated)}`}>
                      {formatUtcTime(telemetry.lastUpdated.slice(0, 19) + 'Z')}
                    </time>
                  </span>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  title="Refresh"
                  aria-label="Refresh"
                  onClick={telemetry.reload}
                >
                  <RefreshIcon />
                </button>
                <button type="button" className="btn btn-primary btn-small" onClick={openForm}>
                  <PlusIcon />
                  New reading
                </button>
              </div>
            </div>

            <div className="results">
              {showSpinner ? (
                <Spinner label="Loading telemetry…" />
              ) : hasRows ? (
                <TelemetryTable
                  rows={telemetry.rows}
                  sortBy={telemetry.query.sortBy}
                  order={telemetry.query.order}
                  busy={telemetry.phase === 'loading'}
                  onSort={telemetry.toggleSort}
                  onDelete={(r) => {
                    setDeleteError(null);
                    setPendingDelete(r);
                  }}
                />
              ) : telemetry.phase === 'ready' ? (
                <div className="empty">
                  <p>
                    {telemetry.query.satelliteId || telemetry.query.status
                      ? 'No readings match these filters.'
                      : 'No readings yet.'}
                  </p>
                  {(telemetry.query.satelliteId || telemetry.query.status) && (
                    <button type="button" className="btn" onClick={resetFilters}>
                      Reset filters
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {telemetry.phase === 'loading' && hasRows && (
              <span className="visually-hidden" role="status">
                Updating…
              </span>
            )}

            {telemetry.pagination && hasRows && (
              <Pagination
                pagination={telemetry.pagination}
                requestedPage={telemetry.phase === 'loading' ? telemetry.query.page : telemetry.pagination.page}
                onPage={telemetry.setPage}
                onPageSize={telemetry.setPageSize}
              />
            )}
          </div>
        </section>
      </main>

      <Modal open={formOpen} title="New reading" onClose={() => setFormOpen(false)}>
        <AddTelemetryForm onCreate={addReading} onCancel={() => setFormOpen(false)} />
      </Modal>

      {pendingDelete && (
        <ConfirmDialog
          title="Delete reading?"
          message={`${pendingDelete.satelliteId}, ${formatUtc(pendingDelete.timestamp)}. You can't undo this.`}
          confirmLabel="Delete"
          busy={deleting}
          error={deleteError}
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
