import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { API } from '../mocks/handlers';
import { server } from '../test/setup';
import { renderApp } from '../test/render';

describe('audit log', () => {
  it('is linked and readable for admins', async () => {
    renderApp('/audit', { as: 'alice' });
    expect(await screen.findByRole('link', { name: 'Audit log' })).toBeInTheDocument();
    const table = await screen.findByRole('table');
    expect(within(table).getByText('login.fail')).toBeInTheDocument();
    expect(within(table).getByText('mallory')).toBeInTheDocument();
  });

  it('is hidden from analysts and does not call the API', async () => {
    let called = false;
    server.use(
      http.get(`${API}/audit`, () => {
        called = true;
        return undefined;
      }),
    );
    renderApp('/audit', { as: 'bob' });
    expect(await screen.findByRole('heading', { name: 'Admin only' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Audit log' })).not.toBeInTheDocument();
    expect(called).toBe(false);
  });

  it('shows the empty and error states', async () => {
    server.use(http.get(`${API}/audit`, () => HttpResponse.json([])));
    renderApp('/audit', { as: 'alice' });
    expect(await screen.findByText('No audit entries yet.')).toBeInTheDocument();
  });

  it('reports a 403 if the role changed on the server', async () => {
    server.use(http.get(`${API}/audit`, () => HttpResponse.json({ detail: 'admin only' }, { status: 403 })));
    renderApp('/audit', { as: 'alice' });
    expect(await screen.findByRole('alert')).toHaveTextContent('admin only');
  });
});
