import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Incident } from '../api/types';
import { API } from '../mocks/handlers';
import { server } from '../test/setup';
import { renderApp } from '../test/render';

function makeIncidents(n: number): Incident[] {
  return Array.from({ length: n }, (_, i) => ({
    id: n - i,
    title: `Incident ${n - i}`,
    description: 'd',
    severity: 'low',
    status: 'open',
    mitre_technique: null,
    owner: 'bob',
    created_at: '2026-11-28T08:00:00+00:00',
    updated_at: '2026-11-28T08:00:00+00:00',
  }));
}

describe('incident queue', () => {
  it('lists incidents with text severity labels, not colour alone', async () => {
    renderApp('/incidents', { as: 'bob' });
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(13); // header + 12 seed rows
    expect(within(table).getAllByText('Critical').length).toBeGreaterThan(0);
    expect(within(table).getByRole('link', { name: /Mass file rename/ })).toHaveAttribute(
      'href',
      '/incidents/9',
    );
  });

  it('filters by status through the API query string', async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.get(`${API}/incidents`, ({ request }) => {
        seen.push(new URL(request.url).searchParams.get('status_filter'));
        return undefined; // fall through to the default handler
      }),
    );
    const { user } = renderApp('/incidents', { as: 'bob' });
    await screen.findByRole('table');
    await user.selectOptions(screen.getByLabelText('Status'), 'contained');
    await waitFor(() => {
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
    });
    expect(seen).toEqual([null, 'contained']);
    for (const badge of within(screen.getByRole('table')).getAllByText(/Contained/))
      expect(badge).toBeInTheDocument();
  });

  it('aborts the in-flight request when the filter changes', async () => {
    const signals: AbortSignal[] = [];
    server.use(
      http.get(`${API}/incidents`, async ({ request }) => {
        signals.push(request.signal);
        if (signals.length === 1) await delay('infinite');
        return undefined;
      }),
    );
    const { user } = renderApp('/incidents', { as: 'bob' });
    await screen.findByText('Loading incidents...');
    await user.selectOptions(screen.getByLabelText('Status'), 'open');
    await screen.findByRole('table');
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
  });

  it('shows an empty state for a filter with no results', async () => {
    server.use(http.get(`${API}/incidents`, () => HttpResponse.json([])));
    renderApp('/incidents?status=closed', { as: 'bob' });
    expect(await screen.findByText('No incidents with status "Closed".')).toBeInTheDocument();
  });

  it('paginates using an extra row to detect the next page', async () => {
    const all = makeIncidents(45);
    const offsets: string[] = [];
    server.use(
      http.get(`${API}/incidents`, ({ request }) => {
        const url = new URL(request.url);
        const limit = Number(url.searchParams.get('limit'));
        const offset = Number(url.searchParams.get('offset'));
        offsets.push(`${offset}/${limit}`);
        return HttpResponse.json(all.slice(offset, offset + limit));
      }),
    );
    const { user } = renderApp('/incidents', { as: 'bob' });
    await screen.findByRole('table');
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 3');
    await waitFor(() => {
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6);
    });
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    await screen.findByText('Page 2');
    expect(offsets).toEqual(['0/21', '20/21', '40/21']);
  });

  it('offers a way back from an empty later page', async () => {
    server.use(http.get(`${API}/incidents`, () => HttpResponse.json([])));
    const { user } = renderApp('/incidents?page=4', { as: 'bob' });
    await user.click(await screen.findByRole('button', { name: 'Back to first page' }));
    expect(await screen.findByText('No incidents yet.')).toBeInTheDocument();
  });

  it('shows an error state without leaking server detail', async () => {
    server.use(
      http.get(`${API}/incidents`, () =>
        HttpResponse.json({ detail: 'sqlite3.OperationalError' }, { status: 500 }),
      ),
    );
    renderApp('/incidents', { as: 'bob' });
    const alert = await screen.findByRole('alert', {}, { timeout: 10_000 });
    expect(alert).toHaveTextContent('Could not load incidents');
    expect(alert).not.toHaveTextContent('sqlite3');
  });

  it('renders HTML in titles as text', async () => {
    server.use(
      http.get(`${API}/incidents`, () =>
        HttpResponse.json([{ ...makeIncidents(1)[0], title: '<img src=x onerror=alert(1)>' }]),
      ),
    );
    const { container } = renderApp('/incidents', { as: 'bob' });
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });
});
