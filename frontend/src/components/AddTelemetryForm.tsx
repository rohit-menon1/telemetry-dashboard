import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { STATUSES, createTelemetrySchema, toFieldErrors, type CreateTelemetry } from '@telemetry/shared';
import { ApiError } from '../api/telemetryApi';

type Field = 'satelliteId' | 'timestamp' | 'altitude' | 'velocity' | 'status';
type Values = Record<Field, string>;
type Errors = Partial<Record<Field, string>>;

// Status starts empty so a skipped field can't record a bad reading as healthy.
const EMPTY: Values = { satelliteId: '', timestamp: '', altitude: '', velocity: '', status: '' };

// Text inputs, because type="number" accepts "1e5" and hides half-typed values.
// Anything that isn't a plain decimal stays a string, so the schema rejects it.
function parseDecimalInput(text: string): number | string | undefined {
  const t = text.trim();
  if (t === '') return undefined;
  return /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(t) ? Number(t) : t;
}

function firstErrors(list: { field: string; message: string }[]): Errors {
  const out: Errors = {};
  for (const { field, message } of list) {
    if (field in EMPTY && !out[field as Field]) out[field as Field] = message;
  }
  return out;
}

const firstField = (errors: Errors) => (Object.keys(EMPTY) as Field[]).find((field) => errors[field]);

const focusField = (name?: Field | 'submit') => document.getElementById(`new-${name}`)?.focus();

interface Props {
  onCreate: (input: CreateTelemetry) => Promise<unknown>;
  onCancel: () => void;
}

export function AddTelemetryForm({ onCreate, onCancel }: Props) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (field: Field) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
    setFormError(null);
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const parsed = createTelemetrySchema.safeParse({
      satelliteId: values.satelliteId,
      timestamp: values.timestamp,
      altitude: parseDecimalInput(values.altitude),
      velocity: parseDecimalInput(values.velocity),
      status: values.status || undefined,
    });
    if (!parsed.success) {
      const next = firstErrors(toFieldErrors(parsed.error));
      setErrors(next);
      focusField(firstField(next));
      return;
    }

    setSubmitting(true);
    let focusNext: Field | 'submit' | null = 'submit';
    try {
      await onCreate(parsed.data);
      setValues(EMPTY);
      setErrors({});
      focusNext = null;
    } catch (err) {
      const details = err instanceof ApiError ? err.body?.error?.details : undefined;
      if (details?.length) {
        const next = firstErrors(details);
        setErrors(next);
        focusNext = firstField(next) ?? 'submit';
      }
      setFormError(err instanceof Error ? err.message : 'Could not add the reading.');
    } finally {
      flushSync(() => setSubmitting(false));
      if (focusNext) focusField(focusNext);
    }
  }

  const fieldProps = (field: Field) => ({
    id: `new-${field}`,
    value: values[field],
    onChange: (e: { target: { value: string } }) => set(field)(e.target.value),
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `new-${field}-error` : undefined,
  });

  const errorText = (field: Field) =>
    errors[field] ? (
      <span id={`new-${field}-error`} className="field-error">
        {errors[field]}
      </span>
    ) : null;

  return (
    <form onSubmit={handleSubmit} noValidate>
      <fieldset disabled={submitting} className="stack">
        <div className="field">
          <label htmlFor="new-satelliteId">Satellite ID</label>
          <input className="input" placeholder="ISS" autoComplete="off" {...fieldProps('satelliteId')} />
          {errorText('satelliteId')}
        </div>

        <div className="field">
          <label htmlFor="new-timestamp">Timestamp (UTC, ISO 8601)</label>
          <div className="row">
            <input
              className="input"
              placeholder="2026-12-22T14:03:22Z"
              autoComplete="off"
              {...fieldProps('timestamp')}
            />
            <button
              type="button"
              className="btn"
              onClick={() => set('timestamp')(new Date().toISOString().slice(0, 19) + 'Z')}
            >
              Now
            </button>
          </div>
          {errorText('timestamp')}
        </div>

        <div className="row">
          <div className="field">
            <label htmlFor="new-altitude">Altitude (km)</label>
            <input className="input" inputMode="decimal" placeholder="418.2" {...fieldProps('altitude')} />
            {errorText('altitude')}
          </div>
          <div className="field">
            <label htmlFor="new-velocity">Velocity (km/s)</label>
            <input className="input" inputMode="decimal" placeholder="7.66" {...fieldProps('velocity')} />
            {errorText('velocity')}
          </div>
        </div>

        <div className="field">
          <label htmlFor="new-status">Health status</label>
          <select className="input" {...fieldProps('status')}>
            <option value="" disabled>
              Select…
            </option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
          {errorText('status')}
        </div>

        {formError && (
          <p className="field-error" role="alert">
            {formError}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button id="new-submit" type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Adding…' : 'Add reading'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
