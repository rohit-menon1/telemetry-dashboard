import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../api/telemetryApi';
import { AddTelemetryForm } from './AddTelemetryForm';

async function fill(user: ReturnType<typeof userEvent.setup>, values: Partial<Record<string, string>>) {
  const labels: Record<string, RegExp | string> = {
    satelliteId: 'Satellite ID',
    timestamp: /timestamp/i,
    altitude: 'Altitude (km)',
    velocity: 'Velocity (km/s)',
  };
  for (const [key, value] of Object.entries(values)) {
    if (key === 'status') await user.selectOptions(screen.getByLabelText('Health status'), value!);
    else if (value) await user.type(screen.getByLabelText(labels[key]), value);
  }
}

describe('AddTelemetryForm', () => {
  it('shows every problem under its field and sends nothing', async () => {
    const onCreate = vi.fn();
    const user = userEvent.setup();
    render(<AddTelemetryForm onCreate={onCreate} onCancel={() => {}} />);

    await fill(user, { timestamp: '2026-02-30T00:00:00Z', altitude: '-5', velocity: '7e2' });
    await user.click(screen.getByRole('button', { name: 'Add reading' }));

    expect(screen.getByText('Satellite ID is required')).toBeInTheDocument();
    expect(screen.getByText('Status is required')).toBeInTheDocument();
    expect(screen.getByText(/ISO 8601 with a timezone/)).toBeInTheDocument();
    expect(screen.getByText('Velocity must be a number')).toBeInTheDocument();
    expect(screen.getByText('Altitude must be greater than 0')).toBeInTheDocument();
    expect(screen.getByLabelText('Satellite ID')).toHaveFocus();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('makes the user choose a status instead of assuming healthy', async () => {
    const onCreate = vi.fn();
    const user = userEvent.setup();
    render(<AddTelemetryForm onCreate={onCreate} onCancel={() => {}} />);
    expect(screen.getByLabelText('Health status')).toHaveValue('');
    await fill(user, { satelliteId: 'ISS', timestamp: '2026-12-22T14:03:22Z', altitude: '418', velocity: '7.66' });
    await user.click(screen.getByRole('button', { name: 'Add reading' }));
    expect(screen.getByText('Status is required')).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('requires a timezone on the timestamp', async () => {
    const onCreate = vi.fn();
    const user = userEvent.setup();
    render(<AddTelemetryForm onCreate={onCreate} onCancel={() => {}} />);
    await fill(user, {
      satelliteId: 'ISS',
      timestamp: '2026-12-22T14:03:22',
      altitude: '418',
      velocity: '7.66',
      status: 'healthy',
    });
    await user.click(screen.getByRole('button', { name: 'Add reading' }));
    expect(screen.getByText(/with a timezone/)).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('sends normalized values and clears the form on success', async () => {
    const onCreate = vi.fn().mockResolvedValue({});
    const user = userEvent.setup();
    render(<AddTelemetryForm onCreate={onCreate} onCancel={() => {}} />);
    await fill(user, {
      satelliteId: ' ISS ',
      timestamp: '2026-12-22T19:33:22+05:30',
      altitude: '418.2',
      velocity: '7.66',
    });
    await user.selectOptions(screen.getByLabelText('Health status'), 'warning');
    await user.click(screen.getByRole('button', { name: 'Add reading' }));

    expect(onCreate).toHaveBeenCalledWith({
      satelliteId: 'ISS',
      timestamp: '2026-12-22T14:03:22.000Z',
      altitude: 418.2,
      velocity: 7.66,
      status: 'warning',
    });
    await waitFor(() => expect(screen.getByLabelText('Satellite ID')).toHaveValue(''));
    expect(screen.getByLabelText('Satellite ID')).toHaveValue('');
    expect(screen.getByLabelText('Health status')).toHaveValue('');
  });

  it('shows server field errors in place and keeps what was typed', async () => {
    const onCreate = vi.fn().mockRejectedValue(
      new ApiError('http', 'ISS already has a reading at that time', 409, {
        error: {
          code: 'DUPLICATE_READING',
          message: 'ISS already has a reading at that time',
          details: [{ field: 'timestamp', message: 'Already recorded' }],
        },
      }),
    );
    const user = userEvent.setup();
    render(<AddTelemetryForm onCreate={onCreate} onCancel={() => {}} />);
    await fill(user, {
      satelliteId: 'ISS',
      timestamp: '2026-12-22T14:03:22Z',
      altitude: '418',
      velocity: '7.66',
      status: 'healthy',
    });
    await user.click(screen.getByRole('button', { name: 'Add reading' }));

    expect(await screen.findByText('Already recorded')).toBeInTheDocument();
    expect(screen.getByLabelText(/timestamp/i)).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('ISS already has a reading at that time');
    expect(screen.getByLabelText('Satellite ID')).toHaveValue('ISS');
  });

  it('sends only one request when submit is clicked twice quickly', async () => {
    let resolve!: () => void;
    const onCreate = vi.fn().mockReturnValue(new Promise<void>((r) => (resolve = r)));
    const user = userEvent.setup();
    render(<AddTelemetryForm onCreate={onCreate} onCancel={() => {}} />);
    await fill(user, {
      satelliteId: 'ISS',
      timestamp: '2026-12-22T14:03:22Z',
      altitude: '418',
      velocity: '7.66',
      status: 'healthy',
    });
    const submit = screen.getByRole('button', { name: 'Add reading' });
    await user.click(submit);
    await user.click(submit);
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Adding…' })).toBeDisabled();
    resolve();
    await waitFor(() => expect(screen.getByLabelText('Satellite ID')).toHaveValue(''));
  });
});
