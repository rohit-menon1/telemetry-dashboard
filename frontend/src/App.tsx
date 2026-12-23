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
  const t = useTelemetry(api);
  const [pendingDelete, setPendingDelete] = useState<TelemetryReading | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [filterKey, setFilterKey] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const contentRef = useRef<HTMLElement>(null);

  const hasRows = t.rows.length > 0;
  const showSpinner = t.phase === 'loading' && !hasRows;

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
      await t.create(input);
      setFormOpen(false);
      setNotice({ text: `Added ${input.satelliteId}` });
    } catch (err) {
      setFormOpen(true);
      throw err;
    }
  }

  function retry() {
    t.reload();
    contentRef.current?.focus();
  }

  function resetFilters() {
    t.resetFilters();
    setFilterKey((k) => k + 1);
    contentRef.current?.focus();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await t.remove(pendingDelete.id);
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
          {t.error && <ErrorBanner error={t.error} hasData={hasRows} onRetry={retry} />}

          <div className="card">
            <div className="toolbar">
              <FiltersBar
                key={filterKey}
                satelliteId={t.query.satelliteId}
                status={t.query.status}
                onSatelliteChange={t.setSatelliteFilter}
                onStatusChange={t.setStatusFilter}
              />
              <div className="meta">
                <span role="status" className="notice">
                  {notice?.text}
                </span>
                {t.lastUpdated && (
                  <span>
                    Last updated{' '}
                    <time dateTime={t.lastUpdated} title={`Local: ${formatLocal(t.lastUpdated)}`}>
                      {formatUtcTime(t.lastUpdated.slice(0, 19) + 'Z')}
                    </time>
                  </span>
                )}
                <button type="button" className="icon-btn" title="Refresh" aria-label="Refresh" onClick={t.reload}>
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
                  rows={t.rows}
                  sortBy={t.query.sortBy}
                  order={t.query.order}
                  busy={t.phase === 'loading'}
                  onSort={t.toggleSort}
                  onDelete={(r) => {
                    setDeleteError(null);
                    setPendingDelete(r);
                  }}
                />
              ) : t.phase === 'ready' ? (
                <div className="empty">
                  <p>
                    {t.query.satelliteId || t.query.status ? 'No readings match these filters.' : 'No readings yet.'}
                  </p>
                  {(t.query.satelliteId || t.query.status) && (
                    <button type="button" className="btn" onClick={resetFilters}>
                      Reset filters
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {t.phase === 'loading' && hasRows && (
              <span className="visually-hidden" role="status">
                Updating…
              </span>
            )}

            {t.pagination && hasRows && (
              <Pagination
                pagination={t.pagination}
                requestedPage={t.phase === 'loading' ? t.query.page : t.pagination.page}
                onPage={t.setPage}
                onPageSize={t.setPageSize}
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
