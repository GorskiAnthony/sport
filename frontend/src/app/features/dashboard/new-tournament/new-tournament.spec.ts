import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DashboardNewTournamentPage } from './new-tournament';

describe('DashboardNewTournamentPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardNewTournamentPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  const create = () => TestBed.createComponent(DashboardNewTournamentPage).componentInstance;

  it('adapte catégories et barème au sport choisi', () => {
    const page = create();
    page.sport.set('football');
    page.category.set('u12');
    page.sport.set('basketball');
    page.onSportChange();

    expect(page.category()).toBe('');
    expect(page.categories().map((c) => c.value)).toContain('u13');
    expect([page.pointsWin(), page.pointsDraw(), page.pointsLoss()]).toEqual(['2', '0', '1']);
  });

  it('envoie le genre et le barème saisis', () => {
    const page = create();
    page.name.set('Coupe');
    page.sport.set('handball');
    page.onSportChange();
    page.category.set('u13');
    page.format.set('ROUND_ROBIN');
    page.endDate.set(page.startDate());
    page.gender.set('FEMININ');
    page.pointsLoss.set('0');
    page.submitStepOne();

    const req = TestBed.inject(HttpTestingController).expectOne((r) => r.method === 'POST' && r.url.endsWith('/tournaments'));
    expect(req.request.body).toMatchObject({ gender: 'FEMININ', pointsWin: 3, pointsDraw: 2, pointsLoss: 0 });
  });
});
