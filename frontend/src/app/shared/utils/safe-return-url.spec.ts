import { sanitizeReturnUrl } from './safe-return-url';

describe('sanitizeReturnUrl (redirection ouverte)', () => {
  it('accepte un chemin interne', () => {
    expect(sanitizeReturnUrl('/t/18-mon-tournoi')).toBe('/t/18-mon-tournoi');
  });

  it.each([
    'https://exemple.invalid',
    '//exemple.invalid',
    '/\\exemple.invalid',
    'javascript:alert(1)',
    'dashboard',
    '',
    null,
    undefined,
  ])('refuse %s', (url) => {
    expect(sanitizeReturnUrl(url)).toBeNull();
  });
});
