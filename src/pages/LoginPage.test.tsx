import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { DEMO_PASSWORD } from '../mocks/data';
import { API } from '../mocks/handlers';
import { server } from '../test/setup';
import { renderApp } from '../test/render';

describe('login flow', () => {
  it('redirects to the login page when there is no session', async () => {
    renderApp('/incidents');
    expect(await screen.findByRole('heading', { name: 'Sign in to Triage' })).toHaveFocus();
  });

  it('signs in and lands on the queue', async () => {
    const { user } = renderApp('/login');
    await user.type(screen.getByLabelText('Username'), 'bob');
    await user.type(screen.getByLabelText('Password'), DEMO_PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Incident queue' })).toBeInTheDocument();
    expect(screen.getByText('bob')).toBeInTheDocument();
  });

  it('returns to the page the user first asked for', async () => {
    const { user } = renderApp('/incidents/10');
    await user.type(await screen.findByLabelText('Username'), 'bob');
    await user.type(screen.getByLabelText('Password'), DEMO_PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: /Expired TLS certificate/ })).toBeInTheDocument();
  });

  it('shows one message for a wrong password and clears the field', async () => {
    const { user } = renderApp('/login');
    await user.type(screen.getByLabelText('Username'), 'bob');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Username or password is incorrect.');
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });

  it('explains the 429 throttle after repeated failures', async () => {
    const { user } = renderApp('/login');
    await user.type(screen.getByLabelText('Username'), 'bob');
    for (let i = 0; i < 6; i++) {
      await user.type(screen.getByLabelText('Password'), 'wrong-password');
      await user.click(screen.getByRole('button', { name: 'Sign in' }));
      await screen.findByRole('alert');
    }
    expect(screen.getByRole('alert')).toHaveTextContent(/Too many failed sign-in attempts/);
  });

  it('validates empty fields before calling the API', async () => {
    const { user } = renderApp('/login');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter both a username and a password.');
  });

  it.each([
    [HttpResponse.error(), /Could not reach the API/],
    [HttpResponse.json({ detail: 'boom' }, { status: 500 }), /unexpected error/],
    [HttpResponse.json({ access_token: 'garbage', token_type: 'bearer' }), /cannot read/],
  ])('handles odd login responses', async (response, message) => {
    server.use(http.post(`${API}/auth/token`, () => response));
    const { user } = renderApp('/login');
    await user.type(screen.getByLabelText('Username'), 'bob');
    await user.type(screen.getByLabelText('Password'), 'whatever-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('sends an already signed-in user to the queue', async () => {
    renderApp('/login', { as: 'bob' });
    expect(await screen.findByRole('heading', { name: 'Incident queue' })).toBeInTheDocument();
  });

  it('signs out and clears the session', async () => {
    const { user } = renderApp('/incidents', { as: 'bob' });
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in to Triage' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('You have signed out.');
  });

  it("does not send the next user back to the previous user's page", async () => {
    const { user } = renderApp('/incidents/10', { as: 'bob' });
    await screen.findByRole('heading', { name: /Expired TLS certificate/ });
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await user.type(await screen.findByLabelText('Username'), 'alice');
    await user.type(screen.getByLabelText('Password'), DEMO_PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'Incident queue' })).toBeInTheDocument();
  });
});

describe('session handling', () => {
  it('redirects to login with a notice when the API answers 401', async () => {
    server.use(
      http.get(`${API}/incidents`, () =>
        HttpResponse.json({ detail: 'invalid or expired token' }, { status: 401 }),
      ),
    );
    renderApp('/incidents', { as: 'bob' });
    expect(await screen.findByRole('heading', { name: 'Sign in to Triage' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Your session expired');
  });

  it('ignores an already expired token', async () => {
    renderApp('/incidents', { token: 'x.eyJzdWIiOiJib2IiLCJyb2xlIjoiYW5hbHlzdCIsImV4cCI6MX0.y' });
    expect(await screen.findByRole('heading', { name: 'Sign in to Triage' })).toBeInTheDocument();
  });

  it('warns before the token expires', async () => {
    const { tokenFor } = await import('../test/render');
    renderApp('/incidents', { token: tokenFor('bob', 120, 3600) });
    expect(await screen.findByText(/Your session expires in about 2 minutes/)).toBeInTheDocument();
  });

  it('does not warn at sign-in for a short-lived token', async () => {
    const { tokenFor } = await import('../test/render');
    renderApp('/incidents', { token: tokenFor('bob', 300) });
    await screen.findByRole('heading', { name: 'Incident queue' });
    expect(screen.queryByText(/Your session expires/)).not.toBeInTheDocument();
  });

  it('does not warn when plenty of time is left', async () => {
    renderApp('/incidents', { as: 'bob' });
    await screen.findByRole('heading', { name: 'Incident queue' });
    expect(screen.queryByText(/Your session expires/)).not.toBeInTheDocument();
  });
});
