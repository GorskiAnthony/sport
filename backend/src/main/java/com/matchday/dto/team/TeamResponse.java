package com.matchday.dto.team;

import com.matchday.domain.Team;

import java.time.Instant;

public record TeamResponse(
        Long id,
        String name,
        String club,
        String logo,
        String category,
        String contact,
        Long tournamentId,
        Instant createdAt,
        Instant updatedAt,
        Instant checkedInAt
) {
    /** `contact` est un e-mail personnel (voir Team.contact) — ne jamais le renvoyer sur un
     *  chemin public (GET /api/tournaments/**, /api/matches/** sont permitAll, voir
     *  SecurityConfig). Ce raccourci reste sûr par défaut ; seul l'organisateur propriétaire
     *  passe explicitement includeContact=true (TeamService). */
    public static TeamResponse from(Team team) {
        return from(team, false);
    }

    public static TeamResponse from(Team team, boolean includeContact) {
        return new TeamResponse(
                team.getId(), team.getName(), team.getClub(), team.getLogo(), team.getCategory(),
                includeContact ? team.getContact() : null, team.getTournament().getId(), team.getCreatedAt(), team.getUpdatedAt(),
                team.getCheckedInAt()
        );
    }
}
