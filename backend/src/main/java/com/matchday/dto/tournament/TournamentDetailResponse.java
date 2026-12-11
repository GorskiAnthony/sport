package com.matchday.dto.tournament;

import com.matchday.domain.Tournament;
import com.matchday.domain.TournamentGender;
import com.matchday.domain.TournamentStatus;
import com.matchday.dto.match.MatchResponse;
import com.matchday.dto.team.TeamResponse;
import com.matchday.service.PlanLimits;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record TournamentDetailResponse(
        Long id,
        String name,
        String sport,
        String category,
        String location,
        LocalDate startDate,
        LocalDate endDate,
        TournamentStatus status,
        Integer maxTeams,
        String description,
        String rules,
        String terrains,
        String sponsorName,
        String sponsorLogoUrl,
        String sponsorClickUrl,
        int sponsorClicks,
        String format,
        String icon,
        boolean splitEnabled,
        Instant eventPassExpiresAt,
        Long organizerId,
        List<TeamResponse> teams,
        List<MatchResponse> matches,
        Instant createdAt,
        Instant updatedAt,
        boolean tvModeEnabled,
        boolean checkInEnabled,
        TournamentGender gender,
        int pointsWin,
        int pointsDraw,
        int pointsLoss
) {
    public static TournamentDetailResponse from(Tournament t) {
        return from(t, null);
    }

    /** `requesterId` est nullable — GET /api/tournaments/{id} est public (voir SecurityConfig).
     *  Le contact (e-mail) de chaque équipe n'est inclus que si l'appelant est bien
     *  l'organisateur de CE tournoi, jamais pour un spectateur anonyme ou un autre organisateur. */
    public static TournamentDetailResponse from(Tournament t, Long requesterId) {
        PlanLimits planLimits = PlanLimits.of(t.getOrganizer().getPlan());
        boolean includeContact = requesterId != null && t.getOrganizer().getId().equals(requesterId);
        return new TournamentDetailResponse(
                t.getId(), t.getName(), t.getSport(), t.getCategory(), t.getLocation(),
                t.getStartDate(), t.getEndDate(), t.getStatus(), t.getMaxTeams(), t.getDescription(),
                t.getRules(), t.getTerrains(), t.getSponsorName(), t.getSponsorLogoUrl(), t.getSponsorClickUrl(),
                t.getSponsorClicks(), t.getFormat(), t.getIcon(), t.isSplitEnabled(), t.getEventPassExpiresAt(),
                t.getOrganizer().getId(),
                t.getTeams().stream().map(team -> TeamResponse.from(team, includeContact)).toList(),
                t.getMatches().stream().map(match -> MatchResponse.from(match, includeContact)).toList(),
                t.getCreatedAt(), t.getUpdatedAt(),
                planLimits.tvMode(),
                planLimits.checkIn(),
                t.getGender(), t.getPointsWin(), t.getPointsDraw(), t.getPointsLoss()
        );
    }
}
