import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DOCUMENT, NgOptimizedImage } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { LucideTrophy, LucideShuffle, LucideChartColumn, LucideLink2, LucideMapPin } from '@lucide/angular';
import { Button } from '../../shared/ui/button/button';
import { SportIcon } from '../../shared/ui/sport-icon/sport-icon';
import { FounderOffer } from '../../shared/ui/founder-offer/founder-offer';
import { TournamentService } from '../../core/services/tournament.service';
import { TournamentSummary } from '../../core/models/tournament.model';
import { setPageMeta } from '../../shared/utils/seo';

type FeatureIcon = 'trophy' | 'shuffle' | 'chart' | 'link';

interface Stat {
  value: number;
  suffix: string;
  label: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-home-page',
  standalone: true,
  imports: [Button, RouterLink, SportIcon, FounderOffer,NgOptimizedImage, LucideTrophy, LucideShuffle, LucideChartColumn, LucideLink2, LucideMapPin],
  templateUrl: './home.html',
})
export class HomePage implements OnInit {
  private readonly tournamentService = inject(TournamentService);
  private readonly document = inject(DOCUMENT);

  readonly upcomingTournaments = signal<TournamentSummary[] | null>(null);
  readonly stats = signal<Stat[] | null>(null);

  constructor() {
    const origin = this.document.location.origin;
    setPageMeta(inject(Title), inject(Meta), {
      title: 'Organisez vos tournois sportifs',
      description: 'Créez un tournoi, ajoutez vos équipes et suivez les scores en direct : Matchday gère le tableau, les classements et le partage avec vos spectateurs.',
      url: origin,
      image: `${origin}/logo.png`,
    });
  }

  ngOnInit(): void {
    this.tournamentService.getAll().subscribe({
      next: (tournaments) => {
        // status ne passe à FINISHED que quand les matchs sont réellement joués jusqu'au bout
        // (voir BracketGenerationService/RoundRobinStatusSync côté backend) — un tournoi dont la
        // date de fin est passée mais dont les scores n'ont jamais été saisis reste bloqué à
        // UPCOMING indéfiniment, d'où le filtre sur endDate en plus du status.
        const today = new Date().toISOString().slice(0, 10);
        const upcoming = tournaments
          .filter((t) => t.status !== 'FINISHED' && t.endDate >= today)
          .sort((a, b) => a.startDate.localeCompare(b.startDate))
          .slice(0, 3);
        this.upcomingTournaments.set(upcoming);

        const teamsCount = tournaments.reduce((sum, t) => sum + t.teamsCount, 0);
        const sportsCount = new Set(tournaments.map((t) => t.sport)).size;
        this.stats.set([
          { value: tournaments.length, suffix: '', label: 'Tournois organisés' },
          { value: teamsCount, suffix: '', label: 'Équipes inscrites' },
          { value: sportsCount, suffix: '', label: 'Sports couverts' },
        ]);
      },
      error: () => {
        this.upcomingTournaments.set([]);
        this.stats.set(null);
      },
    });
  }

  readonly features: { title: string; description: string; icon: FeatureIcon }[] = [
    {
      title: 'Prêt en 5 minutes',
      description: 'Choisissez votre sport, ajoutez vos équipes : votre tournoi est en ligne avant la fin de votre café.',
      icon: 'trophy',
    },
    {
      title: 'Zéro calcul, zéro erreur',
      description: 'Poules ou élimination directe : le tableau se construit tout seul et enchaîne les tours à votre place.',
      icon: 'shuffle',
    },
    {
      title: 'Le direct, sans rafraîchir',
      description: 'Scores, classements et stats se mettent à jour en temps réel, sous les yeux de vos spectateurs.',
      icon: 'chart',
    },
    {
      title: 'Un lien, et tout le monde suit',
      description: 'Un lien public et un QR code : vos spectateurs suivent le tournoi sans compte ni téléchargement.',
      icon: 'link',
    },
  ];
}
