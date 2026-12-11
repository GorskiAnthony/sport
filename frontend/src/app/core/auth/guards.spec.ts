import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { adminGuard } from './admin.guard';
import { authGuard } from './auth.guard';
import { roleRedirectGuard } from './role-redirect.guard';
import { Role } from '../models/user.model';

describe("gardes d'accès", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  });

  /** Exécute le garde en répondant à GET /auth/me avec ce rôle, ou 401 si null. */
  async function run(guard: typeof authGuard, role: Role | null) {
    const result = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url: '/dashboard/teams' } as RouterStateSnapshot),
    ) as Promise<boolean | UrlTree>;
    const me = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/auth/me'));
    if (role) me.flush({ id: 1, role });
    else me.flush(null, { status: 401, statusText: 'Unauthorized' });
    const value = await result;
    return value instanceof UrlTree ? value.toString() : value;
  }

  it('renvoie un visiteur vers la connexion en gardant la page demandée', async () => {
    expect(await run(authGuard, null)).toBe('/login?returnUrl=%2Fdashboard%2Fteams');
  });

  it('laisse passer un utilisateur connecté', async () => {
    expect(await run(authGuard, 'ORGANIZER')).toBe(true);
  });

  it.each([null, 'ORGANIZER', 'SPECTATOR'] as const)("ferme l'administration à %s", async (role) => {
    expect(await run(adminGuard, role)).toBe('/');
  });

  it("ouvre l'administration à un administrateur", async () => {
    expect(await run(adminGuard, 'ADMIN')).toBe(true);
  });

  it.each([
    ['ADMIN', '/admin'],
    ['ORGANIZER', '/dashboard'],
    ['SPECTATOR', '/home'],
  ] as const)("redirige l'accueil pour %s", async (role, target) => {
    expect(await run(roleRedirectGuard, role)).toBe(target);
  });
});
