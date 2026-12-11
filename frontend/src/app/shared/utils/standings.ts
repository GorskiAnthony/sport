import { Match } from '../../core/models/match.model';
import { Team } from '../../core/models/team.model';
import { DEFAULT_POINTS, PointsScale } from './scoring';

export interface Standing {
  name: string;
  j: number;
  v: number;
  n: number;
  d: number;
  bp: number;
  bc: number;
  pts: number;
  fairPlay: number | null;
}

interface FairPlayTotal {
  sum: number;
  count: number;
}

/** Accepts anything with `teams`/`matches` (not just a full TournamentDetail) so it can be
 *  called once per group with a filtered subset of teams/matches. */
export function computeStandings(
  tournament: { teams: Team[]; matches: Match[] } & Partial<PointsScale>,
): Standing[] {
  const win = tournament.pointsWin ?? DEFAULT_POINTS.pointsWin;
  const draw = tournament.pointsDraw ?? DEFAULT_POINTS.pointsDraw;
  const loss = tournament.pointsLoss ?? DEFAULT_POINTS.pointsLoss;
  const stats: Record<string, Standing> = {};
  const fairPlayTotals: Record<string, FairPlayTotal> = {};
  const emptyStanding = (name: string): Standing => ({ name, j: 0, v: 0, n: 0, d: 0, bp: 0, bc: 0, pts: 0, fairPlay: null });
  const addFairPlay = (name: string, note: number | null) => {
    if (note === null) return;
    const total = (fairPlayTotals[name] ??= { sum: 0, count: 0 });
    total.sum += note;
    total.count++;
  };

  tournament.teams.forEach((team) => {
    stats[team.name] = emptyStanding(team.name);
  });

  tournament.matches
    .filter((m) => m.status === 'FORFEIT' || (m.homeScore !== null && m.awayScore !== null))
    .forEach((m) => {
      const homeName = m.homeTeam.name;
      const awayName = m.awayTeam.name;
      if (!stats[homeName]) stats[homeName] = emptyStanding(homeName);
      if (!stats[awayName]) stats[awayName] = emptyStanding(awayName);
      addFairPlay(homeName, m.homeFairPlay);
      addFairPlay(awayName, m.awayFairPlay);
      stats[homeName].j++;
      stats[awayName].j++;

      if (m.status === 'FORFEIT') {
        // No real score to add to bp/bc (see Match.forfeitedTeamId) — only the win/loss counts.
        const winnerName = m.forfeitedTeamId === m.homeTeam.id ? awayName : homeName;
        const loserName = winnerName === homeName ? awayName : homeName;
        stats[winnerName].v++;
        stats[winnerName].pts += win;
        stats[loserName].d++;
        return;
      }

      const homeScore = m.homeScore as number;
      const awayScore = m.awayScore as number;
      stats[homeName].bp += homeScore;
      stats[homeName].bc += awayScore;
      stats[awayName].bp += awayScore;
      stats[awayName].bc += homeScore;

      if (homeScore > awayScore) {
        stats[homeName].v++;
        stats[homeName].pts += win;
        stats[awayName].pts += loss;
        stats[awayName].d++;
      } else if (awayScore > homeScore) {
        stats[awayName].v++;
        stats[awayName].pts += win;
        stats[homeName].pts += loss;
        stats[homeName].d++;
      } else {
        stats[homeName].n++;
        stats[awayName].n++;
        stats[homeName].pts += draw;
        stats[awayName].pts += draw;
      }
    });

  Object.values(stats).forEach((standing) => {
    const total = fairPlayTotals[standing.name];
    standing.fairPlay = total ? Math.round((total.sum / total.count) * 10) / 10 : null;
  });

  return rank(Object.values(stats), tournament);
}

const compareOverall = (a: Standing, b: Standing) => b.pts - a.pts || b.bp - b.bc - (a.bp - a.bc) || b.bp - a.bp;

/** Points, différence, buts marqués, puis confrontation directe entre les seules équipes encore à
 *  égalité (même règle que GroupStandingsCalculator côté backend). */
function rank(rows: Standing[], tournament: { teams: Team[]; matches: Match[] } & Partial<PointsScale>): Standing[] {
  const sorted = [...rows].sort(compareOverall);
  const result: Standing[] = [];
  let start = 0;
  while (start < sorted.length) {
    let end = start + 1;
    while (end < sorted.length && compareOverall(sorted[start], sorted[end]) === 0) end++;
    const tied = sorted.slice(start, end);
    // Un paquet qui couvre toutes les équipes ne peut pas être départagé davantage.
    if (tied.length === 1 || tied.length === sorted.length) {
      result.push(...tied);
    } else {
      const names = new Set(tied.map((row) => row.name));
      const order = computeStandings({
        ...tournament,
        teams: tournament.teams.filter((team) => names.has(team.name)),
        matches: tournament.matches.filter((m) => names.has(m.homeTeam.name) && names.has(m.awayTeam.name)),
      }).map((row) => row.name);
      result.push(...tied.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)));
    }
    start = end;
  }
  return result;
}
