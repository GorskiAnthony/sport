package com.matchday.service;

import com.matchday.domain.Match;
import com.matchday.domain.MatchStatus;
import com.matchday.domain.NotificationType;
import com.matchday.domain.Team;
import com.matchday.domain.Tournament;
import com.matchday.domain.TournamentFormat;
import com.matchday.dto.match.MatchRequest;
import com.matchday.dto.match.MatchResponse;
import com.matchday.dto.match.MatchScoreRequest;
import com.matchday.dto.match.TeamSide;
import com.matchday.exception.ApiException;
import com.matchday.exception.ForbiddenException;
import com.matchday.exception.ResourceNotFoundException;
import com.matchday.repository.MatchRepository;
import com.matchday.repository.TeamRepository;
import com.matchday.repository.TournamentRepository;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;
import java.util.List;

@Service
public class MatchService {

    private final MatchRepository matchRepository;
    private final TournamentRepository tournamentRepository;
    private final TeamRepository teamRepository;
    private final NotificationService notificationService;
    private final TournamentLiveService tournamentLiveService;
    private final CacheManager cacheManager;

    public MatchService(MatchRepository matchRepository, TournamentRepository tournamentRepository, TeamRepository teamRepository,
                         NotificationService notificationService, TournamentLiveService tournamentLiveService,
                         CacheManager cacheManager) {
        this.matchRepository = matchRepository;
        this.tournamentRepository = tournamentRepository;
        this.teamRepository = teamRepository;
        this.notificationService = notificationService;
        this.tournamentLiveService = tournamentLiveService;
        this.cacheManager = cacheManager;
    }

    /** A match's score/status/events are embedded in TournamentService's cached tournament
     *  detail (see application.yml) — without evicting here, whoever just mutated a match
     *  (organizer editing a score, or the live-update "refetch" triggered by this same change)
     *  would see the pre-change cached state for up to CACHE_TTL_SECONDS. Evicting costs at
     *  most one extra DB read for the very next viewer; everyone after that still shares one
     *  fresh cached copy, so this doesn't reintroduce the thundering-herd problem the cache
     *  exists to prevent — it just removes an avoidable staleness window on top of it. */
    private void evictTournamentDetailCache(Long tournamentId) {
        Cache detailCache = cacheManager.getCache("tournamentDetail");
        if (detailCache != null) {
            detailCache.evict(tournamentId);
        }
    }

    /** `requesterId` est nullable — ces deux endpoints sont publics (voir SecurityConfig). Le
     *  contact (e-mail) des équipes n'est inclus que si l'appelant est l'organisateur du tournoi
     *  du match — voir MatchResponse.from / TeamResponse.from. */
    @Transactional(readOnly = true)
    public List<MatchResponse> findByTournament(Long tournamentId, Long requesterId) {
        return matchRepository.findByTournamentIdOrderByDateAsc(tournamentId).stream()
                .map(match -> MatchResponse.from(match, isOrganizerOf(match, requesterId)))
                .toList();
    }

    @Transactional(readOnly = true)
    public MatchResponse findById(Long id, Long requesterId) {
        Match match = getOrThrow(id);
        return MatchResponse.from(match, isOrganizerOf(match, requesterId));
    }

    private boolean isOrganizerOf(Match match, Long requesterId) {
        return requesterId != null && match.getTournament().getOrganizer().getId().equals(requesterId);
    }

    @Transactional
    public MatchResponse create(Long requesterId, MatchRequest request) {
        Tournament tournament = tournamentRepository.findById(request.tournamentId())
                .orElseThrow(() -> new ResourceNotFoundException("Tournoi introuvable."));
        if (!tournament.getOrganizer().getId().equals(requesterId)) {
            throw new ForbiddenException();
        }

        Team homeTeam = teamInTournamentOrThrow(request.homeTeamId(), tournament, "domicile");
        Team awayTeam = teamInTournamentOrThrow(request.awayTeamId(), tournament, "extérieur");

        Match match = new Match(tournament, homeTeam, awayTeam, request.phase(), request.date());
        match.setVenue(request.venue());
        match.setHomeScore(request.homeScore());
        match.setAwayScore(request.awayScore());

        MatchResponse response = MatchResponse.from(matchRepository.save(match));
        evictTournamentDetailCache(tournament.getId());
        return response;
    }

    @Transactional
    public MatchResponse updateScore(Long id, MatchActor actor, MatchScoreRequest request) {
        Match match = getOrThrow(id);
        requireCanManage(match, actor);

        boolean wasFinished = match.getStatus() == MatchStatus.FINISHED;
        match.setHomeScore(request.homeScore());
        match.setAwayScore(request.awayScore());
        match.setStatus(MatchStatus.FINISHED);
        applyPenalties(match, request);

        Tournament tournament = match.getTournament();

        boolean touchesFairPlay = request.homeFairPlay() != null || request.awayFairPlay() != null;
        if (touchesFairPlay && !PlanLimits.of(tournament.getOrganizer().getPlan()).fairPlay()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "La note fair-play est réservée au plan Pro.");
        }
        if (request.homeFairPlay() != null) match.setHomeFairPlay(request.homeFairPlay());
        if (request.awayFairPlay() != null) match.setAwayFairPlay(request.awayFairPlay());

        syncRoundRobinStatus(tournament);

        if (!wasFinished) {
            String message = String.format("Le match %s vs %s est terminé (%d - %d).",
                    match.getHomeTeam().getName(), match.getAwayTeam().getName(), request.homeScore(), request.awayScore());
            notificationService.notifyFollowers(match.getHomeTeam(), tournament, match, NotificationType.MATCH_FINISHED, message);
            notificationService.notifyFollowers(match.getAwayTeam(), tournament, match, NotificationType.MATCH_FINISHED, message);
        }
        tournamentLiveService.notifyTournamentChanged(tournament.getId());
        evictTournamentDetailCache(tournament.getId());

        return MatchResponse.from(match);
    }

    /** Le score envoyé remplace tout : sans tirs au but dans la requête, les anciens sont effacés. */
    private void applyPenalties(Match match, MatchScoreRequest request) {
        Integer home = request.homePenalties();
        Integer away = request.awayPenalties();
        if (home != null || away != null) {
            if (home == null || away == null || home < 0 || away < 0 || home.equals(away)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Les tirs au but doivent désigner un vainqueur.");
            }
            if (!Objects.equals(request.homeScore(), request.awayScore())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Les tirs au but ne concernent qu'un match nul.");
            }
        }
        match.setHomePenalties(home);
        match.setAwayPenalties(away);
    }

    /** One tap = one goal, sent immediately (unlike updateScore, which only ever runs once, at
     *  the end, to close the match out) — see MatchRepository.incrementHomeScore/AwayScore for
     *  why this is an atomic UPDATE rather than a load-modify-save. */
    @Transactional
    public MatchResponse recordGoal(Long id, MatchActor actor, TeamSide team, int delta) {
        Match match = getOrThrow(id);
        requireCanManage(match, actor);

        if (match.getStatus() != MatchStatus.ONGOING) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Le match n'est pas en cours.");
        }

        int updated = team == TeamSide.HOME
                ? matchRepository.incrementHomeScore(id, delta)
                : matchRepository.incrementAwayScore(id, delta);
        if (updated == 0) {
            // A race with another request finishing/forfeiting the match between the check
            // above and this UPDATE — same user-facing error as the check above.
            throw new ApiException(HttpStatus.BAD_REQUEST, "Le match n'est pas en cours.");
        }

        Match refreshed = getOrThrow(id);
        Tournament tournament = refreshed.getTournament();
        tournamentLiveService.notifyTournamentChanged(tournament.getId());
        evictTournamentDetailCache(tournament.getId());

        return MatchResponse.from(refreshed);
    }

    /** No fabricated score — see Match.forfeitedTeam. The other team is credited a win with no
     *  effect on goal difference (GroupStandingsCalculator) and treated as the automatic winner
     *  for bracket advancement (SingleEliminationGenerator.advance). */
    @Transactional
    public MatchResponse recordForfeit(Long id, Long requesterId, Long forfeitingTeamId) {
        Match match = getOrThrow(id);
        requireOwner(match, requesterId);

        Team forfeitingTeam;
        if (forfeitingTeamId.equals(match.getHomeTeam().getId())) {
            forfeitingTeam = match.getHomeTeam();
        } else if (forfeitingTeamId.equals(match.getAwayTeam().getId())) {
            forfeitingTeam = match.getAwayTeam();
        } else {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Cette équipe ne participe pas à ce match.");
        }

        match.setForfeitedTeam(forfeitingTeam);
        match.setStatus(MatchStatus.FORFEIT);
        match.setHomeScore(null);
        match.setAwayScore(null);
        match.setHomePenalties(null);
        match.setAwayPenalties(null);

        Tournament tournament = match.getTournament();
        syncRoundRobinStatus(tournament);

        String message = String.format("Le match %s vs %s est terminé (forfait de %s).",
                match.getHomeTeam().getName(), match.getAwayTeam().getName(), forfeitingTeam.getName());
        notificationService.notifyFollowers(match.getHomeTeam(), tournament, match, NotificationType.MATCH_FINISHED, message);
        notificationService.notifyFollowers(match.getAwayTeam(), tournament, match, NotificationType.MATCH_FINISHED, message);
        tournamentLiveService.notifyTournamentChanged(tournament.getId());
        evictTournamentDetailCache(tournament.getId());

        return MatchResponse.from(match);
    }

    @Transactional
    public MatchResponse start(Long id, MatchActor actor) {
        Match match = getOrThrow(id);
        requireCanManage(match, actor);

        if (match.getStatus() != MatchStatus.SCHEDULED) {
            return MatchResponse.from(match);
        }
        match.setStatus(MatchStatus.ONGOING);

        Tournament tournament = match.getTournament();
        String message = String.format("Le match %s vs %s vient de commencer.", match.getHomeTeam().getName(), match.getAwayTeam().getName());
        notificationService.notifyFollowers(match.getHomeTeam(), tournament, match, NotificationType.MATCH_STARTED, message);
        notificationService.notifyFollowers(match.getAwayTeam(), tournament, match, NotificationType.MATCH_STARTED, message);
        tournamentLiveService.notifyTournamentChanged(tournament.getId());
        evictTournamentDetailCache(tournament.getId());

        return MatchResponse.from(match);
    }

    @Transactional
    public void delete(Long id, Long requesterId) {
        Match match = getOrThrow(id);
        requireOwner(match, requesterId);
        Long tournamentId = match.getTournament().getId();
        matchRepository.delete(match);
        evictTournamentDetailCache(tournamentId);
    }

    /** Without checking the team's own tournament here, an organizer could create a match in
     *  their own tournament that references another organizer's team by id — the team would
     *  then wrongly show up in a tournament it never joined and start receiving its notifications. */
    private Team teamInTournamentOrThrow(Long teamId, Tournament tournament, String side) {
        Team team = teamRepository.findById(teamId)
                .orElseThrow(() -> new ResourceNotFoundException("Équipe (" + side + ") introuvable."));
        if (!team.getTournament().getId().equals(tournament.getId())) {
            throw new ResourceNotFoundException("Équipe (" + side + ") introuvable.");
        }
        return team;
    }

    /** Avoids reloading every match of the tournament (RoundRobinStatusSync's own no-op guard
     *  runs too late to save that query) for the common case of non-Round-Robin tournaments. */
    private void syncRoundRobinStatus(Tournament tournament) {
        if (!TournamentFormat.ROUND_ROBIN.name().equals(tournament.getFormat())) {
            return;
        }
        RoundRobinStatusSync.sync(tournament, matchRepository.findByTournamentIdOrderByDateAsc(tournament.getId()));
    }

    private Match getOrThrow(Long id) {
        return matchRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Match introuvable."));
    }

    private void requireOwner(Match match, Long requesterId) {
        if (!match.getTournament().getOrganizer().getId().equals(requesterId)) {
            throw new ForbiddenException();
        }
    }

    /** Démarrage et saisie du score : ouverts à l'organisateur ET à quiconque a rejoint le
     *  tournoi via son QR code (voir TournamentService.joinAsReferee) — pour cette deuxième
     *  catégorie, on vérifie aussi que le token utilisé pour rejoindre est toujours le token
     *  courant du tournoi, pour que "régénérer le QR" invalide bien les sessions déjà émises,
     *  pas seulement les nouvelles tentatives de scan. Les actions plus administratives
     *  (forfait, suppression) restent réservées à l'organisateur (requireOwner). */
    private void requireCanManage(Match match, MatchActor actor) {
        switch (actor) {
            case MatchActor.UserActor u -> {
                if (!match.getTournament().getOrganizer().getId().equals(u.userId())) {
                    throw new ForbiddenException();
                }
            }
            case MatchActor.TournamentSessionActor t -> {
                Tournament tournament = match.getTournament();
                boolean sameTournament = tournament.getId().equals(t.tournamentId());
                boolean tokenStillCurrent = t.joinToken() != null && t.joinToken().equals(tournament.getRefereeJoinToken());
                if (!sameTournament || !tokenStillCurrent) {
                    throw new ForbiddenException();
                }
            }
        }
    }
}
