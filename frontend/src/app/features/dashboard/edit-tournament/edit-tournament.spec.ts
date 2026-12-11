import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { DashboardEditTournamentPage } from './edit-tournament';

describe('DashboardEditTournamentPage', () => {
  it('conserve la catégorie et le barème enregistrés, même hors grille du sport', () => {
    TestBed.configureTestingModule({
      imports: [DashboardEditTournamentPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
      ],
    });
    const fixture = TestBed.createComponent(DashboardEditTournamentPage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url.endsWith('/tournaments/7'))
      .flush({
        data: {
          name: 'Coupe', sport: 'volleyball', category: 'u15', location: 'Lyon',
          startDate: '2026-08-01', endDate: '2026-08-02', maxTeams: 8, sponsorClicks: 0,
          pointsWin: 3, pointsDraw: 1, pointsLoss: 0, gender: null,
        },
      });
    fixture.detectChanges();

    const page = fixture.componentInstance;
    expect(page.category()).toBe('u15');
    expect(page.categories().map((c) => c.value)).toContain('u15');
    expect([page.pointsWin(), page.pointsDraw(), page.pointsLoss()]).toEqual(['3', '1', '0']);
  });
});
