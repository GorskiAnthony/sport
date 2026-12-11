import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;
  let server: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
    server = TestBed.inject(HttpTestingController);
  });

  const signIn = () => {
    auth.login({ email: 'a@b.fr', password: 'x' }).subscribe();
    server.expectOne((r) => r.url.endsWith('/auth/login')).flush({ token: 'jeton-secret', user: { id: 1, role: 'ORGANIZER' } });
  };

  it('ne conserve jamais le jeton dans le navigateur', () => {
    signIn();

    expect(auth.isAuthenticated()).toBe(true);
    expect(JSON.stringify(localStorage)).not.toContain('jeton-secret');
    expect(JSON.stringify(sessionStorage)).not.toContain('jeton-secret');
  });

  it('déconnecte même si le serveur ne répond pas', () => {
    signIn();
    auth.logout();
    server.expectOne((r) => r.url.endsWith('/auth/logout')).error(new ProgressEvent('error'));

    expect(auth.isAuthenticated()).toBe(false);
  });

  it('ne restaure la session qu’une fois', async () => {
    const first = auth.restoreSession();
    const second = auth.restoreSession();
    server.expectOne((r) => r.url.endsWith('/auth/me')).flush({ id: 1, role: 'ADMIN' });
    await Promise.all([first, second]);

    expect(auth.currentUser()?.role).toBe('ADMIN');
  });
});
