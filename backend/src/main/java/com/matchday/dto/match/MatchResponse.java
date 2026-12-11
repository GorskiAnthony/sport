package com.matchday.dto.match;

import com.matchday.domain.Match;
import com.matchday.domain.MatchStatus;
import com.matchday.dto.team.TeamResponse;

import java.time.Instant;

public record MatchResponse(
        Long id,
        Long tournamentId,
        String tournamentName,
        TeamResponse homeTeam,
        TeamResponse awayTeam,
        Integer homeScore,
        Integer awayScore,
        Integer homeFairPlay,
        Integer awayFairPlay,
        Long forfeitedTeamId,
        String phase,
        Instant date,
        String venue,
        MatchStatus status,
        String events,
        String stats,
        Instant createdAt,
        Instant updatedAt,
        Integer homePenalties,
        Integer awayPenalties
) {
    public static MatchResponse from(Match match) {
        return from(match, false);
    }

    /** `includeContact` ne doit être true que si l'appelant est confirmé comme l'organisateur du
     *  tournoi — voir TeamResponse.from pour la raison (contact = e-mail personnel). */
    public static MatchResponse from(Match match, boolean includeContact) {
        return new MatchResponse(
                match.getId(), match.getTournament().getId(), match.getTournament().getName(),
                TeamResponse.from(match.getHomeTeam(), includeContact), TeamResponse.from(match.getAwayTeam(), includeContact),
                match.getHomeScore(), match.getAwayScore(), match.getHomeFairPlay(), match.getAwayFairPlay(),
                match.getForfeitedTeam() != null ? match.getForfeitedTeam().getId() : null,
                match.getPhase(), match.getDate(),
                match.getVenue(), match.getStatus(), match.getEvents(), match.getStats(),
                match.getCreatedAt(), match.getUpdatedAt(),
                match.getHomePenalties(), match.getAwayPenalties()
        );
    }
}
