import { ChangeDetectionStrategy, Component, inject, signal, computed, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { TeamService } from '../../core/services/team.service';
import { ToastService } from '../../core/services/toast.service';
import { Button } from '../../shared/ui/button/button';
import { FormInput } from '../../shared/ui/form-input/form-input';
import { FormSelect } from '../../shared/ui/form-select/form-select';
import { categoriesForSport, defaultTeamCategory } from '../../shared/utils/categories';
import { TournamentService } from '../../core/services/tournament.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-add-team-page',
  standalone: true,
  imports: [Button, FormInput, FormSelect],
  templateUrl: './add-team.html',
})
export class AddTeamPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly teamService = inject(TeamService);
  private readonly toast = inject(ToastService);

  private readonly tournamentService = inject(TournamentService);

  private readonly sport = signal('');
  readonly categories = computed(() =>
    categoriesForSport(this.sport(), this.category()).map((c) => ({ value: c.label, label: c.label })),
  );

  readonly name = signal('');
  readonly club = signal('');
  readonly category = signal('');
  readonly contact = signal('');
  readonly logo = signal('');
  readonly loading = signal(false);

  private readonly tournamentId = Number(this.route.snapshot.queryParamMap.get('tournamentId'));

  ngOnInit(): void {
    if (!this.tournamentId) return;
    this.tournamentService.getById(this.tournamentId).subscribe((tournament) => {
      this.sport.set(tournament.sport);
      if (!this.category()) this.category.set(defaultTeamCategory(tournament.sport, tournament.category));
    });
  }

  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => this.logo.set((ev.target?.result as string) ?? '');
    reader.readAsDataURL(file);
  }

  submit(): void {
    if (!this.name().trim()) {
      this.toast.error("Le nom de l'équipe est requis.");
      return;
    }
    if (!this.category()) {
      this.toast.error('Choisissez une catégorie.');
      return;
    }
    if (!this.tournamentId) {
      this.toast.error('Aucun tournoi sélectionné.');
      return;
    }

    this.loading.set(true);
    this.teamService
      .create({
        name: this.name(),
        club: this.club() || undefined,
        logo: this.logo() || undefined,
        category: this.category(),
        contact: this.contact() || undefined,
        tournamentId: this.tournamentId,
      })
      .subscribe({
        next: () => {
          this.toast.success(`${this.name()} ajoutée.`, 'Équipe ajoutée !');
          this.loading.set(false);
          this.router.navigate(['/dashboard/teams']);
        },
        error: (err: HttpErrorResponse) => {
          this.loading.set(false);
          const message = (err.error as { message?: string } | null)?.message;
          this.toast.error(message ?? 'Une erreur est survenue.', 'Erreur');
        },
      });
  }
}
