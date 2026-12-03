import { describe, expect, it } from 'vitest';
import { fakeToken } from '../mocks/data';
import { decodeClaims } from './jwt';

describe('decodeClaims', () => {
  it('reads sub, role and exp', () => {
    const claims = decodeClaims(fakeToken('alice', 'admin', 60));
    expect(claims?.sub).toBe('alice');
    expect(claims?.role).toBe('admin');
    expect(claims?.exp).toBeGreaterThan(Date.now() / 1000);
  });

  it.each([
    ['not a jwt'],
    ['a.b'],
    ['a.!!!.c'],
    [`x.${btoa(JSON.stringify({ sub: 'a', role: 'root', exp: 1 }))}.y`],
    [`x.${btoa(JSON.stringify({ sub: 'a', role: 'admin' }))}.y`],
    [`x.${btoa('null')}.y`],
  ])('rejects %s', (token) => {
    expect(decodeClaims(token)).toBeNull();
  });
});
