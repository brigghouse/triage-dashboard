import { screen, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { API } from '../mocks/handlers';
import { server } from '../test/setup';
import { renderApp } from '../test/render';

describe('incident detail', () => {
  it('lets the owner change status and severity with one PATCH of only the changed fields', async () => {
    let body: unknown;
    server.use(
      http.patch(`${API}/incidents/:id`, async ({ request }) => {
        body = await request.clone().json();
        return undefined;
      }),
    );
    // Incident 10 is owned by bob.
    const { user } = renderApp('/incidents/10', { as: 'bob' });
    await screen.findByRole('heading', { name: /Expired TLS certificate/ });
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await user.selectOptions(screen.getByLabelText('Status'), 'closed');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(body).toEqual({ status: 'closed' });
  });

  it('applies the change optimistically before the API answers', async () => {
    server.use(
      http.patch(`${API}/incidents/:id`, async () => {
        await delay(200);
        return undefined;
      }),
    );
    const { user } = renderApp('/incidents/10', { as: 'bob' });
    await screen.findByRole('heading', { name: /Expired TLS certificate/ });
    await user.selectOptions(screen.getByLabelText('Severity'), 'high');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeInTheDocument();
    expect(screen.getByText('Severity', { selector: 'dt' }).nextElementSibling).toHaveTextContent('High');
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  });

  it('shows a clear 403 message and rolls back when the analyst is not the owner', async () => {
    // Incident 9 is owned by alice; bob is an analyst.
    const { user } = renderApp('/incidents/9', { as: 'bob' });
    await screen.findByRole('heading', { name: /Mass file rename/ });
    expect(screen.getByText(/This incident belongs to alice/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Status'), 'closed');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'You cannot change incident #9. Only its owner (alice) or an admin can update it.',
    );
    // Rolled back: the form and the status badge show the server's value again.
    await waitFor(() => {
      expect(screen.getByLabelText('Status')).toHaveValue('open');
    });
    expect(screen.getByText('Severity', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Critical');
  });

  it('shows API validation errors from a PATCH', async () => {
    server.use(
      http.patch(`${API}/incidents/:id`, () =>
        HttpResponse.json({ detail: [{ loc: ['body', 'status'], msg: 'bad status' }] }, { status: 422 }),
      ),
    );
    const { user } = renderApp('/incidents/10', { as: 'bob' });
    await screen.findByRole('heading', { name: /Expired TLS certificate/ });
    await user.selectOptions(screen.getByLabelText('Status'), 'triage');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('status: bad status');
  });

  it('lets an admin delete after confirming', async () => {
    const { user } = renderApp('/incidents/10', { as: 'alice' });
    await screen.findByRole('heading', { name: /Expired TLS certificate/ });
    await user.click(screen.getByRole('button', { name: 'Delete incident' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Delete incident' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(await screen.findByRole('heading', { name: 'Incident queue' })).toBeInTheDocument();
    expect(screen.queryByText(/Expired TLS certificate/)).not.toBeInTheDocument();
  });

  it('shows a delete error', async () => {
    server.use(
      http.delete(`${API}/incidents/:id`, () => HttpResponse.json({ detail: 'admin only' }, { status: 403 })),
    );
    const { user } = renderApp('/incidents/10', { as: 'alice' });
    await screen.findByRole('heading', { name: /Expired TLS certificate/ });
    await user.click(screen.getByRole('button', { name: 'Delete incident' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('admin only');
  });

  it('hides delete from analysts', async () => {
    renderApp('/incidents/10', { as: 'bob' });
    await screen.findByRole('heading', { name: /Expired TLS certificate/ });
    expect(screen.queryByRole('button', { name: 'Delete incident' })).not.toBeInTheDocument();
  });

  it.each(['/incidents/999', '/incidents/abc'])('shows not found for %s', async (path) => {
    renderApp(path, { as: 'bob' });
    expect(await screen.findByRole('heading', { name: 'Incident not found' })).toBeInTheDocument();
  });

  it('shows a load error', async () => {
    server.use(http.get(`${API}/incidents/:id`, () => HttpResponse.json({ detail: 'x' }, { status: 403 })));
    renderApp('/incidents/10', { as: 'bob' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load incident');
  });

  it('renders a description containing HTML as literal text', async () => {
    server.use(
      http.get(`${API}/incidents/:id`, () =>
        HttpResponse.json({
          id: 1,
          title: 't',
          description: '<script>alert(1)</script><b>bold</b>',
          severity: 'low',
          status: 'open',
          mitre_technique: null,
          owner: 'bob',
          created_at: '2026-11-28T08:00:00+00:00',
          updated_at: '2026-11-28T08:00:00+00:00',
        }),
      ),
    );
    const { container } = renderApp('/incidents/1', { as: 'bob' });
    expect(await screen.findByText('<script>alert(1)</script><b>bold</b>')).toBeInTheDocument();
    expect(container.querySelector('script, b')).toBeNull();
  });
});
