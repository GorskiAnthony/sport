import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DashboardTeamsPage } from './teams';
import { TournamentSummary } from '../../../core/models/tournament.model';

describe('DashboardTeamsPage, import CSV', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardTeamsPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  function parse(csv: string) {
    const page = TestBed.createComponent(DashboardTeamsPage).componentInstance;
    page.tournaments.set([{ id: 1, sport: 'judo', category: 'minime' } as TournamentSummary]);
    page.selectedTournamentId.set(1);
    return page['parseCsv'](csv);
  }

  it('lit un export Excel français avec en-tête', () => {
    expect(parse('Nom;Catégorie;Contact\r\n"Lions";poussin;06\r\nTigres;;\r\n')).toEqual([
      { name: 'Lions', category: 'Poussin', contact: '06' },
      { name: 'Tigres', category: 'Minime', contact: '' },
    ]);
  });

  it('ignore les lignes vides ou sans nom', () => {
    expect(parse('\n,u13,x\n')).toEqual([]);
  });
});
