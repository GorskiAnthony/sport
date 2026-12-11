package com.matchday.service.bracket;

import com.matchday.domain.Match;
import com.matchday.domain.MatchStatus;
import com.matchday.domain.Team;
import com.matchday.domain.Tournament;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Ranks the teams in a single group from its finished matches: points (barème du tournoi), then
 *  goal difference, then goals scored, then head-to-head between the teams still tied (points, then
 *  goal difference). Mirrors the clients' computeStandings (shared/utils/standings.ts). Used only
 *  internally to decide which teams qualify for the knockout stage; never exposed via the API. */
public final class GroupStandingsCalculator {

    private GroupStandingsCalculator() {
    }

    public record Standing(Team team, int points, int goalDifference, int goalsFor) {
    }

    public static List<Standing> compute(List<Match> groupMatches) {
        // Keyed by Team reference (Team has no equals/hashCode override, so this is identity-based)
        // rather than Team.getId(), since ids are null for not-yet-persisted teams in unit tests.
        Map<Team, Integer> points = new LinkedHashMap<>();
        Map<Team, Integer> goalDifference = new LinkedHashMap<>();
        Map<Team, Integer> goalsFor = new LinkedHashMap<>();

        for (Match match : groupMatches) {
            Tournament tournament = match.getTournament();
            Team home = match.getHomeTeam();
            Team away = match.getAwayTeam();
            points.putIfAbsent(home, 0);
            points.putIfAbsent(away, 0);
            goalDifference.putIfAbsent(home, 0);
            goalDifference.putIfAbsent(away, 0);

            if (match.getStatus() == MatchStatus.FORFEIT) {
                // No fabricated score (see Match.forfeitedTeam) — credit the win without touching
                // goal difference, since there's no real result to derive one from.
                Team forfeited = match.getForfeitedTeam();
                points.merge(forfeited.equals(home) ? away : home, tournament.getPointsWin(), Integer::sum);
                continue;
            }

            Integer homeScore = match.getHomeScore();
            Integer awayScore = match.getAwayScore();
            if (homeScore == null || awayScore == null) {
                continue;
            }

            goalsFor.merge(home, homeScore, Integer::sum);
            goalsFor.merge(away, awayScore, Integer::sum);
            goalDifference.merge(home, homeScore - awayScore, Integer::sum);
            goalDifference.merge(away, awayScore - homeScore, Integer::sum);

            if (homeScore.equals(awayScore)) {
                points.merge(home, tournament.getPointsDraw(), Integer::sum);
                points.merge(away, tournament.getPointsDraw(), Integer::sum);
            } else if (homeScore > awayScore) {
                points.merge(home, tournament.getPointsWin(), Integer::sum);
                points.merge(away, tournament.getPointsLoss(), Integer::sum);
            } else {
                points.merge(away, tournament.getPointsWin(), Integer::sum);
                points.merge(home, tournament.getPointsLoss(), Integer::sum);
            }
        }

        List<Standing> standings = new ArrayList<>();
        for (Team team : points.keySet()) {
            standings.add(new Standing(team, points.get(team), goalDifference.get(team), goalsFor.getOrDefault(team, 0)));
        }
        standings.sort(OVERALL);
        return breakTiesByHeadToHead(standings, groupMatches);
    }

    private static final Comparator<Standing> OVERALL = Comparator.comparingInt(Standing::points)
            .thenComparingInt(Standing::goalDifference)
            .thenComparingInt(Standing::goalsFor)
            .reversed();

    /** Reclasse chaque paquet d'ex æquo sur les seuls matchs joués entre eux. */
    private static List<Standing> breakTiesByHeadToHead(List<Standing> sorted, List<Match> matches) {
        List<Standing> result = new ArrayList<>();
        int start = 0;
        while (start < sorted.size()) {
            int end = start + 1;
            while (end < sorted.size() && OVERALL.compare(sorted.get(start), sorted.get(end)) == 0) {
                end++;
            }
            List<Standing> tied = sorted.subList(start, end);
            // Un paquet qui couvre tous les matchs ne peut pas être départagé davantage.
            if (tied.size() == 1 || tied.size() == sorted.size()) {
                result.addAll(tied);
            } else {
                Set<Team> teams = tied.stream().map(Standing::team).collect(Collectors.toSet());
                List<Team> order = compute(matches.stream()
                        .filter(m -> teams.contains(m.getHomeTeam()) && teams.contains(m.getAwayTeam()))
                        .toList()).stream().map(Standing::team).toList();
                result.addAll(tied.stream().sorted(Comparator.comparingInt(s -> order.indexOf(s.team()))).toList());
            }
            start = end;
        }
        return result;
    }
}
