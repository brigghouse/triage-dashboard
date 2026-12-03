import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { API } from '../mocks/handlers';
import { server } from '../test/setup';
import { renderApp } from '../test/render';

describe('create incident form', () => {
  it('validates on the client, marks fields invalid and focuses the first error', async () => {
    let posted = false;
    server.use(
      http.post(`${API}/incidents`, () => {
        posted = true;
        return undefined;
      }),
    );
    const { user } = renderApp('/incidents/new', { as: 'bob' });
    await user.type(await screen.findByLabelText('Title'), 'ab');
    await user.type(screen.getByLabelText('MITRE ATT&CK technique'), 'T59');
    await user.click(screen.getByRole('button', { name: 'Create incident' }));

    const title = screen.getByLabelText('Title');
    expect(title).toHaveFocus();
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(title).toHaveAccessibleDescription('Title needs at least 3 characters.');
    expect(screen.getByLabelText('Severity')).toHaveAccessibleDescription('Choose a severity.');
    expect(screen.getByLabelText('MITRE ATT&CK technique')).toHaveAccessibleDescription(
      'Use a MITRE ATT&CK ID such as T1059 or T1059.001.',
    );
    expect(screen.getByLabelText('Description')).toHaveAccessibleDescription('Description is required.');
    expect(posted).toBe(false);

    // Editing a field clears its error.
    await user.type(title, 'c');
    expect(title).not.toHaveAttribute('aria-invalid');
  });

  it('creates an incident and opens it', async () => {
    const { user } = renderApp('/incidents/new', { as: 'bob' });
    await user.type(await screen.findByLabelText('Title'), '  Beaconing to known C2  ');
    await user.selectOptions(screen.getByLabelText('Severity'), 'high');
    await user.type(screen.getByLabelText('MITRE ATT&CK technique'), 'T1071.001');
    await user.type(screen.getByLabelText('Description'), 'HTTPS beacon every 60 s with jitter.');
    await user.click(screen.getByRole('button', { name: 'Create incident' }));
    expect(await screen.findByRole('heading', { name: 'Beaconing to known C2' })).toBeInTheDocument();
    expect(screen.getByText('T1071.001')).toBeInTheDocument();
  });

  it('maps API 422 field errors onto the form', async () => {
    server.use(
      http.post(`${API}/incidents`, () =>
        HttpResponse.json(
          { detail: [{ loc: ['body', 'description'], msg: 'String should have at most 4000 characters' }] },
          { status: 422 },
        ),
      ),
    );
    const { user } = renderApp('/incidents/new', { as: 'bob' });
    await user.type(await screen.findByLabelText('Title'), 'Valid title');
    await user.selectOptions(screen.getByLabelText('Severity'), 'low');
    await user.type(screen.getByLabelText('Description'), 'fine locally');
    await user.click(screen.getByRole('button', { name: 'Create incident' }));
    const description = screen.getByLabelText('Description');
    expect(
      await screen.findByText(/The API rejected this: String should have at most 4000/),
    ).toBeInTheDocument();
    expect(description).toHaveFocus();
  });

  it('shows a general error for non-validation failures', async () => {
    server.use(http.post(`${API}/incidents`, () => HttpResponse.json({ detail: 'x' }, { status: 500 })));
    const { user } = renderApp('/incidents/new', { as: 'bob' });
    await user.type(await screen.findByLabelText('Title'), 'Valid title');
    await user.selectOptions(screen.getByLabelText('Severity'), 'low');
    await user.type(screen.getByLabelText('Description'), 'text');
    await user.click(screen.getByRole('button', { name: 'Create incident' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not create incident');
  });
});
