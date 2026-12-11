import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Match } from '../../../core/models/match.model';
import { Team } from '../../../core/models/team.model';
import { computeStandings, Standing } from '../../utils/standings';
import { PointsScale } from '../../utils/scoring';

export interface StandingsGroup {
  label: string;
  teams: Team[];
  matches: Match[];
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-group-standings',
  standalone: true,
  templateUrl: './group-standings.html',
})
export class GroupStandings {
  readonly groups = input.required<StandingsGroup[]>();

  /** Barème du tournoi (le tournoi lui-même convient). */
  readonly points = input<Partial<PointsScale> | null>(null);

  standingsFor(group: StandingsGroup): Standing[] {
    const { pointsWin, pointsDraw, pointsLoss } = this.points() ?? {};
    return computeStandings({ ...group, pointsWin, pointsDraw, pointsLoss });
  }
}
