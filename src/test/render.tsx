import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppRoutes, Providers } from '../App';
import { fakeToken, type MockUser, USERS } from '../mocks/data';

export function tokenFor(user: MockUser, expiresInSeconds = 3600, issuedSecondsAgo = 0): string {
  return fakeToken(user, USERS[user].role, expiresInSeconds, issuedSecondsAgo);
}

export function renderApp(route: string, options: { as?: MockUser; token?: string } = {}) {
  const token = options.token ?? (options.as ? tokenFor(options.as) : undefined);
  const user = userEvent.setup();
  const result = render(
    <Providers initialToken={token}>
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>
    </Providers>,
  );
  return { user, ...result };
}
