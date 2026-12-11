import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TournamentService } from '../../../core/services/tournament.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RecentTournament, TournamentSummary } from '../../../core/models/tournament.model';
import { SPORT_ICONS, SPORT_LABELS, TOURNAMENT_CATEGORY_LABELS, TOURNAMENT_STATUS_LABELS } from '../../../shared/utils/labels';
import { SPORTS } from '../../../shared/utils/sports';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { LucideBell } from '@lucide/angular';
import { genderSuffix, TournamentGender } from '../../../shared/utils/scoring';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-spectator-home-page',
  standalone: true,
  imports: [RouterLink, StatusBadge, LucideBell],
  templateUrl: './spectator-home.html',
})
export class SpectatorHomePage implements OnInit {
  private readonly tournamentService = inject(TournamentService);
  private readonly notificationService = inject(NotificationService);

  readonly loading = signal(true);
  readonly live = signal<TournamentSummary[]>([]);
  readonly featured = signal<TournamentSummary[]>([]);
  readonly recentlyViewed = signal<RecentTournament[]>([]);
  readonly unreadCount = this.notificationService.unreadCount;

  readonly sports = SPORTS;

  ngOnInit(): void {
    this.tournamentService.getAll().subscribe({
      next: (tournaments) => {
        this.live.set(tournaments.filter((t) => t.status === 'ONGOING').slice(0, 4));
        this.featured.set(tournaments.slice(0, 6));
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });

    this.tournamentService.getRecentlyViewed().subscribe({
      next: (recent) => this.recentlyViewed.set(recent),
      error: () => {}, // non-critical section, fail silently
    });
  }

  icon(sport: string): string {
    return SPORT_ICONS[sport] ?? '🏆';
  }

  sportLabel(sport: string): string {
    return SPORT_LABELS[sport] ?? sport;
  }

  categoryLabel(category: string, gender?: TournamentGender | null): string {
    return (TOURNAMENT_CATEGORY_LABELS[category] ?? category) + genderSuffix(gender);
  }

  statusLabel(status: string): string {
    return TOURNAMENT_STATUS_LABELS[status as keyof typeof TOURNAMENT_STATUS_LABELS] ?? status;
  }
}
