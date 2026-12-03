import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api/errors';
import { shouldRetryQuery } from './App';
import { renderApp } from './test/render';

describe('routing', () => {
  it('redirects / to the queue', async () => {
    renderApp('/', { as: 'bob' });
    expect(await screen.findByRole('heading', { name: 'Incident queue' })).toBeInTheDocument();
  });

  it('shows a not found page', async () => {
    renderApp('/nope', { as: 'bob' });
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('has a skip link to the main content', async () => {
    renderApp('/incidents', { as: 'bob' });
    expect(await screen.findByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
  });
});

describe('shouldRetryQuery', () => {
  it('retries GETs only for network and server errors, at most twice', () => {
    expect(shouldRetryQuery(0, new ApiError(0, ''))).toBe(true);
    expect(shouldRetryQuery(1, new ApiError(503, ''))).toBe(true);
    expect(shouldRetryQuery(2, new ApiError(503, ''))).toBe(false);
    for (const status of [401, 403, 404, 422, 429])
      expect(shouldRetryQuery(0, new ApiError(status, ''))).toBe(false);
    expect(shouldRetryQuery(0, new Error('x'))).toBe(false);
  });
});
