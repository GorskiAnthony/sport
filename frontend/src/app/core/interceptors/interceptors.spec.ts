import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { errorInterceptor } from './error.interceptor';
import { AuthService } from '../auth/auth.service';
import { environment } from '../../../environments/environment';

describe('intercepteurs HTTP', () => {
  let http: HttpClient;
  let server: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    server = TestBed.inject(HttpTestingController);
  });

  it("n'envoie le cookie de session qu'à notre API", () => {
    http.get(`${environment.apiUrl}/tournaments`).subscribe();
    http.get('https://nominatim.openstreetmap.org/search').subscribe();

    expect(server.expectOne(`${environment.apiUrl}/tournaments`).request.withCredentials).toBe(true);
    expect(server.expectOne('https://nominatim.openstreetmap.org/search').request.withCredentials).toBe(false);
  });

  it('déconnecte et renvoie à la connexion quand la session expire', () => {
    const auth = TestBed.inject(AuthService);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    auth.login({ email: 'a@b.fr', password: 'x' }).subscribe();
    server.expectOne((r) => r.url.endsWith('/auth/login')).flush({ user: { id: 1, role: 'ORGANIZER' } });

    http.get(`${environment.apiUrl}/tournaments/me`).subscribe({ error: () => {} });
    server.expectOne(`${environment.apiUrl}/tournaments/me`).flush(null, { status: 401, statusText: 'Unauthorized' });
    server.expectOne((r) => r.url.endsWith('/auth/logout')).flush(null);

    expect(auth.isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('ne redirige pas un visiteur anonyme sur un 401', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    http.get(`${environment.apiUrl}/auth/me`).subscribe({ error: () => {} });
    server.expectOne(`${environment.apiUrl}/auth/me`).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navigate).not.toHaveBeenCalled();
  });
});
