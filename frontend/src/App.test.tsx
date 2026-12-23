import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, delay } from 'msw';
import { App } from './App';
import {
  SEED,
  apiIsDownBehindProxy,
  listFailsWithNetworkError,
  listIsSlow,
  requests,
  resetStore,
  server,
  store,
} from './test/mockApi';

const lastRequest = () => requests[requests.length - 1].searchParams;
const rowFor = (satelliteId: string) => screen.getByRole('rowheader', { name: satelliteId }).closest('tr')!;

const manyReadings = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `x${i}`,
    satelliteId: `SAT-${i}`,
    timestamp: `2026-12-22T14:${String(10 + i).padStart(2, '0')}:00.000Z`,
    altitude: 500,
    velocity: 7.5,
    status: 'healthy' as const,
  }));

describe('Dashboard', () => {
  it('shows a spinner, then the readings with units, UTC times and status words', async () => {
    render(<App />);
    expect(screen.getByText('Loading telemetry…')).toBeInTheDocument();

    const row = rowFor(await screen.findByText('ISS').then(() => 'ISS'));
    expect(within(row).getByText('2026-12-22 14:03:22Z')).toBeInTheDocument();
    expect(within(row).getByText('418.2')).toBeInTheDocument();
    expect(within(row).getByText('7.66')).toBeInTheDocument();
    expect(within(row).getByText('Healthy')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /altitude \(km\)/i })).toBeInTheDocument();
    expect(screen.getByText('1–3 of 3')).toBeInTheDocument();
    expect(screen.getByText(/last updated/i)).toHaveTextContent(/Last updated \d{2}:\d{2}:\d{2}Z/);
  });

  it('asks the API to sort when a column header is clicked, and toggles direction', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');

    await user.click(screen.getByRole('button', { name: /altitude/i }));
    await waitFor(() => expect(lastRequest().get('sortBy')).toBe('altitude'));
    expect(lastRequest().get('order')).toBe('asc');
    expect(screen.getByRole('columnheader', { name: /altitude/i })).toHaveAttribute('aria-sort', 'ascending');

    await user.click(screen.getByRole('button', { name: /altitude/i }));
    await waitFor(() => expect(lastRequest().get('order')).toBe('desc'));
  });

  it('filters by status and satellite ID through the API', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');

    await user.click(screen.getByRole('radio', { name: 'Critical' }));
    await waitFor(() => expect(screen.queryByText('ISS')).not.toBeInTheDocument());
    expect(lastRequest().get('status')).toBe('critical');
    expect(screen.getByText('STARLINK-1007')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'All' }));
    await waitFor(() => expect(lastRequest().get('status')).toBeNull());
    await user.type(screen.getByLabelText('Satellite ID', { selector: 'input[type=search]' }), 'hubble');
    await waitFor(() => expect(lastRequest().get('satelliteId')).toBe('hubble'));
    expect(await screen.findByText('HUBBLE')).toBeInTheDocument();
    expect(screen.queryByText('ISS')).not.toBeInTheDocument();
  });

  it('shows an empty state with a reset when nothing matches', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');
    await user.type(screen.getByLabelText('Satellite ID', { selector: 'input[type=search]' }), 'NOPE');
    expect(await screen.findByText('No readings match these filters.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(await screen.findByText('ISS')).toBeInTheDocument();
  });

  it('confirms before deleting, then removes the row', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('HUBBLE');

    await user.click(screen.getByRole('button', { name: /delete reading for HUBBLE/i }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('HUBBLE, 2026-12-22 13:58:10Z');

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(store).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: /delete reading for HUBBLE/i }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('HUBBLE')).not.toBeInTheDocument());
    expect(store.map((r) => r.id)).toEqual(['r1', 'r3']);
    expect(screen.getByRole('region', { name: 'Telemetry readings' })).toHaveFocus();
  });

  it('keeps the delete dialog open while the request is running', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('HUBBLE');
    server.use(
      http.delete('*/api/telemetry/:id', async () => {
        await delay(100);
        return new HttpResponse('', { status: 502 });
      }),
    );
    await user.click(screen.getByRole('button', { name: /delete reading for HUBBLE/i }));
    const dialog = screen.getByRole<HTMLDialogElement>('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    const escape = new Event('cancel', { cancelable: true });
    fireEvent(dialog, escape);
    expect(escape.defaultPrevented).toBe(true);
    act(() => dialog.close());
    expect(await within(dialog).findByRole('alert')).toHaveTextContent("Can't reach the telemetry server.");
    expect(dialog.open).toBe(true);

    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('pages forward and back, stopping at both ends', async () => {
    resetStore(manyReadings(25));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('Page 1 of 3');
    const previous = screen.getByRole('button', { name: /previous/i });
    const next = screen.getByRole('button', { name: /next/i });
    const before = requests.length;
    await user.click(previous);
    expect(requests).toHaveLength(before);

    server.use(http.get('*/api/telemetry', () => delay(50)));
    await user.dblClick(next);
    await screen.findByText('Page 3 of 3');
    expect(next).toHaveFocus();
    const atEnd = requests.length;
    await user.click(next);
    expect(requests).toHaveLength(atEnd);
    await user.click(previous);
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
  });

  it('changes the page size and goes back to page 1', async () => {
    resetStore(manyReadings(30));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('Page 1 of 3');
    await user.click(screen.getByRole('button', { name: /next/i }));
    await screen.findByText('Page 2 of 3');
    await user.selectOptions(screen.getByLabelText('Rows per page'), '25');
    expect(await screen.findByText('1–25 of 30')).toBeInTheDocument();
    expect(lastRequest().get('page')).toBe('1');
    expect(lastRequest().get('limit')).toBe('25');
  });

  it('ignores spaces typed in the satellite filter', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');
    const before = requests.length;
    await user.type(screen.getByLabelText('Satellite ID', { selector: 'input[type=search]' }), '  ');
    await new Promise((r) => setTimeout(r, 400));
    expect(requests).toHaveLength(before);
  });

  it('steps back a page when the last row on the last page is deleted', async () => {
    resetStore(manyReadings(11));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('SAT-10');
    await user.click(screen.getByRole('button', { name: /next/i }));
    await screen.findByText('SAT-0');
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /delete reading for SAT-0/i }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Page 1 of 1')).toBeInTheDocument();
    expect(screen.getByText('SAT-10')).toBeInTheDocument();
  });

  it('explains when the server is unreachable and recovers on retry', async () => {
    listFailsWithNetworkError();
    const user = userEvent.setup();
    const { rerender } = render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the telemetry server.");
    expect(screen.queryByText(/last updated/i)).not.toBeInTheDocument();

    server.resetHandlers();
    rerender(<App />);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('ISS')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([500, 502, 504])(
    'says the server is unreachable when the proxy answers %i, keeping the rows',
    async (status) => {
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText('ISS');
      apiIsDownBehindProxy(status);
      await user.click(screen.getByRole('button', { name: 'Refresh' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        "Can't reach the telemetry server. The table shows the last data that loaded, so it may not match your filters.",
      );
      expect(screen.getByText('ISS')).toBeInTheDocument();
    },
  );

  it('explains an invalid satellite filter without calling the API', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');
    const before = requests.length;
    await user.type(screen.getByLabelText('Satellite ID', { selector: 'input[type=search]' }), '!');
    expect(await screen.findByText(/use only letters/i)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 400));
    expect(requests).toHaveLength(before);
  });

  it('drops a filter still being typed when the filters are reset', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');
    const box = () => screen.getByLabelText('Satellite ID', { selector: 'input[type=search]' });
    await user.type(box(), 'NOPE');
    await screen.findByText('No readings match these filters.');
    await user.type(box(), 'X');
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    await new Promise((r) => setTimeout(r, 400));
    expect(box()).toHaveValue('');
    expect(lastRequest().get('satelliteId')).toBeNull();
  });

  it('shows the spinner when the last result was empty', async () => {
    const user = userEvent.setup();
    resetStore([]);
    render(<App />);
    await screen.findByText('No readings yet.');
    listIsSlow(150);
    await user.click(screen.getByRole('radio', { name: 'Critical' }));
    expect(screen.getByText('Loading telemetry…')).toBeInTheDocument();
    await screen.findByText('No readings match these filters.');
  });

  it('ignores a slow response once a newer request has been made', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/telemetry', async () => {
        const slow = ++calls === 1;
        await delay(slow ? 200 : 0);
        const row = { ...SEED[0], satelliteId: slow ? 'OLD' : 'NEW' };
        return HttpResponse.json({ data: [row], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } });
      }),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('radio', { name: 'Healthy' }));
    expect(await screen.findByText('NEW')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText('OLD')).not.toBeInTheDocument();
  });

  it('keeps the dialog open with a message when a delete fails', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('HUBBLE');
    apiIsDownBehindProxy(502);
    await user.click(screen.getByRole('button', { name: /delete reading for HUBBLE/i }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toHaveTextContent("Can't reach");
  });

  it('treats a reading someone else already deleted as deleted', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('HUBBLE');
    resetStore(store.filter((r) => r.satelliteId !== 'HUBBLE'));
    await user.click(screen.getByRole('button', { name: /delete reading for HUBBLE/i }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('HUBBLE')).not.toBeInTheDocument());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('keeps the spinner up while a slow first response is pending', async () => {
    listIsSlow(150);
    render(<App />);
    expect(screen.getByText('Loading telemetry…')).toBeInTheDocument();
    expect(await screen.findByText('No readings yet.')).toBeInTheDocument();
  });

  it('opens the form in a dialog, and keeps typed values if it is closed', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New reading' }));
    const input = screen.getByLabelText('Satellite ID', { selector: '#new-satelliteId' });
    expect(screen.getByRole('dialog', { name: 'New reading' })).toBeInTheDocument();
    expect(input).toHaveFocus();
    await user.type(input, 'NOAA');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New reading' }));
    expect(input).toHaveValue('NOAA');
  });

  it('reopens the form if saving fails after it was closed', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');
    server.use(
      http.post('*/api/telemetry', async () => {
        await delay(100);
        return new HttpResponse('', { status: 502 });
      }),
    );
    await user.click(screen.getByRole('button', { name: 'New reading' }));
    await user.type(screen.getByLabelText('Satellite ID', { selector: '#new-satelliteId' }), 'NOAA-20');
    await user.click(screen.getByRole('button', { name: 'Now' }));
    await user.type(screen.getByLabelText('Altitude (km)'), '824.6');
    await user.type(screen.getByLabelText('Velocity (km/s)'), '7.45');
    await user.selectOptions(screen.getByLabelText('Health status'), 'healthy');
    await user.click(screen.getByRole('button', { name: 'Add reading' }));
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('dialog')).toHaveTextContent("Can't reach the telemetry server.");
  });

  it('adds a reading and shows it in the table', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('ISS');
    await user.click(screen.getByRole('button', { name: 'New reading' }));

    await user.type(screen.getByLabelText('Satellite ID', { selector: '#new-satelliteId' }), 'NOAA-20');
    await user.type(screen.getByLabelText(/timestamp \(utc/i), '2026-12-22T15:00:00Z');
    await user.type(screen.getByLabelText('Altitude (km)'), '824.6');
    await user.type(screen.getByLabelText('Velocity (km/s)'), '7.45');
    await user.selectOptions(screen.getByLabelText('Health status'), 'healthy');
    await user.click(screen.getByRole('button', { name: 'Add reading' }));

    expect(await screen.findByText('NOAA-20')).toBeInTheDocument();
    expect(screen.getByText('Added NOAA-20')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(store.find((r) => r.satelliteId === 'NOAA-20')).toMatchObject({
      timestamp: '2026-12-22T15:00:00.000Z',
      altitude: 824.6,
      velocity: 7.45,
      status: 'healthy',
    });
  });
});
