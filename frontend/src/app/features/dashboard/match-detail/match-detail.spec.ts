import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DashboardMatchDetailPage } from './match-detail';
import { Match } from '../../../core/models/match.model';

describe('DashboardMatchDetailPage, tirs au but', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardMatchDetailPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  const draw = (phase: string) => {
    const page = TestBed.createComponent(DashboardMatchDetailPage).componentInstance;
    page.match.set({ id: 3, phase } as Match);
    page.homeScoreInput.set('1');
    page.awayScoreInput.set('1');
    return page;
  };

  it('ne les demande que pour un nul à élimination directe', () => {
    expect(draw('Finale').needsPenalties()).toBe(true);
    expect(draw('Groupe A').needsPenalties()).toBe(false);
    expect(draw('Poule unique').needsPenalties()).toBe(false);
  });

  it('les envoie avec le score', () => {
    const page = draw('Finale');
    page.homePenaltiesInput.set('4');
    page.awayPenaltiesInput.set('3');
    page.saveScore();

    const req = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/matches/3/score'));
    expect(req.request.body).toMatchObject({ homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 3 });
  });
});
