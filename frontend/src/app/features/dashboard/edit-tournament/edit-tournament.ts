import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TournamentService } from '../../../core/services/tournament.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthService } from '../../../core/auth/auth.service';
import { Button } from '../../../shared/ui/button/button';
import { FormInput } from '../../../shared/ui/form-input/form-input';
import { FormSelect, FormSelectOption } from '../../../shared/ui/form-select/form-select';
import { SPORTS as SPORT_LIST } from '../../../shared/utils/sports';
import { categoriesForSport } from '../../../shared/utils/categories';
import { defaultPoints, GENDERS, TournamentGender, toPoints } from '../../../shared/utils/scoring';

interface FormErrors {
  name?: string;
  sport?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
}

const SPORTS: FormSelectOption[] = SPORT_LIST.map((sport) => ({
  value: sport.id,
  label: `${sport.label} ${sport.icon}`,
}));

const GENDER_OPTIONS: FormSelectOption[] = GENDERS.map((g) => ({ value: g.id, label: g.label }));

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-dashboard-edit-tournament-page',
  standalone: true,
  imports: [RouterLink, Button, FormInput, FormSelect],
  templateUrl: './edit-tournament.html',
})
export class DashboardEditTournamentPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tournamentService = inject(TournamentService);
  private readonly toast = inject(ToastService);
  private readonly authService = inject(AuthService);

  readonly isPro = computed(() => this.authService.currentUser()?.plan === 'PRO');

  readonly sports = SPORTS;
  readonly genders = GENDER_OPTIONS;
  readonly categories = computed(() =>
    categoriesForSport(this.sport(), this.category()).map((c) => ({ value: c.id, label: c.label })),
  );

  private readonly tournamentId = Number(this.route.snapshot.paramMap.get('id'));

  readonly loadingInitial = signal(true);
  readonly notFound = signal(false);
  readonly saving = signal(false);

  readonly name = signal('');
  readonly sport = signal('');
  readonly category = signal('');
  readonly gender = signal('');
  readonly pointsWin = signal('3');
  readonly pointsDraw = signal('1');
  readonly pointsLoss = signal('0');
  readonly location = signal('');
  readonly startDate = signal('');
  readonly endDate = signal('');
  readonly maxTeams = signal('');
  readonly description = signal('');
  readonly rules = signal('');
  readonly terrains = signal('');
  readonly sponsorName = signal('');
  readonly sponsorLogoUrl = signal('');
  readonly sponsorClickUrl = signal('');
  readonly sponsorClicks = signal(0);

  readonly errors = signal<FormErrors>({});

  ngOnInit(): void {
    // The organizer's plan may have just changed (Stripe checkout, portal) without this browser
    // tab knowing yet — checkout-success/settings already refresh it, but an organizer landing
    // here directly (bookmark, direct nav) wouldn't otherwise see it until their next login.
    this.authService.refreshUser().subscribe({ error: () => {} });

    if (!this.tournamentId) {
      this.notFound.set(true);
      this.loadingInitial.set(false);
      return;
    }

    this.tournamentService.getById(this.tournamentId).subscribe({
      next: (tournament) => {
        this.name.set(tournament.name);
        this.sport.set(tournament.sport);
        this.category.set(tournament.category);
        this.gender.set(tournament.gender ?? '');
        this.pointsWin.set(String(tournament.pointsWin ?? 3));
        this.pointsDraw.set(String(tournament.pointsDraw ?? 1));
        this.pointsLoss.set(String(tournament.pointsLoss ?? 0));
        this.location.set(tournament.location ?? '');
        this.startDate.set(tournament.startDate);
        this.endDate.set(tournament.endDate);
        this.maxTeams.set(String(tournament.maxTeams));
        this.description.set(tournament.description ?? '');
        this.rules.set(tournament.rules ?? '');
        this.terrains.set(tournament.terrains ?? '');
        this.sponsorName.set(tournament.sponsorName ?? '');
        this.sponsorLogoUrl.set(tournament.sponsorLogoUrl ?? '');
        this.sponsorClickUrl.set(tournament.sponsorClickUrl ?? '');
        this.sponsorClicks.set(tournament.sponsorClicks);
        this.loadingInitial.set(false);
      },
      error: () => {
        this.notFound.set(true);
        this.loadingInitial.set(false);
      },
    });
  }

  onSponsorLogoSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => this.sponsorLogoUrl.set((ev.target?.result as string) ?? '');
    reader.readAsDataURL(file);
  }

  /** Un changement de sport vide la catégorie qui n'y existe pas et repropose le barème usuel. */
  onSportChange(): void {
    if (!categoriesForSport(this.sport()).some((c) => c.id === this.category())) this.category.set('');
    const points = defaultPoints(this.sport());
    this.pointsWin.set(String(points.pointsWin));
    this.pointsDraw.set(String(points.pointsDraw));
    this.pointsLoss.set(String(points.pointsLoss));
  }

  private validate(): FormErrors {
    const next: FormErrors = {};
    if (!this.name().trim()) next.name = 'Requis.';
    if (!this.sport()) next.sport = 'Requis.';
    if (!this.category()) next.category = 'Requis.';
    if (!this.startDate()) next.startDate = 'Requis.';
    if (!this.endDate()) next.endDate = 'Requis.';
    else if (this.endDate() < this.startDate()) next.endDate = 'Doit être après le début.';
    return next;
  }

  submit(): void {
    const errors = this.validate();
    if (Object.keys(errors).length) {
      this.errors.set(errors);
      return;
    }

    this.saving.set(true);
    this.tournamentService
      .update(this.tournamentId, {
        name: this.name(),
        sport: this.sport(),
        category: this.category(),
        gender: (this.gender() || undefined) as TournamentGender | undefined,
        pointsWin: toPoints(this.pointsWin(), defaultPoints(this.sport()).pointsWin),
        pointsDraw: toPoints(this.pointsDraw(), defaultPoints(this.sport()).pointsDraw),
        pointsLoss: toPoints(this.pointsLoss(), defaultPoints(this.sport()).pointsLoss),
        location: this.location(),
        startDate: this.startDate(),
        endDate: this.endDate(),
        maxTeams: Number(this.maxTeams()) || 14,
        description: this.description() || undefined,
        rules: this.isPro() ? this.rules() || undefined : undefined,
        terrains: this.terrains() || undefined,
        sponsorName: this.isPro() ? this.sponsorName() || undefined : undefined,
        sponsorLogoUrl: this.isPro() ? this.sponsorLogoUrl() || undefined : undefined,
        sponsorClickUrl: this.isPro() ? this.sponsorClickUrl() || undefined : undefined,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.toast.success('Tournoi mis à jour.', 'Enregistré');
          this.router.navigate(['/dashboard/tournaments']);
        },
        error: () => {
          this.saving.set(false);
          this.toast.error('Une erreur est survenue.', 'Erreur');
        },
      });
  }
}
