package com.matchday.service;

import com.matchday.config.MobileProperties;
import com.matchday.domain.EventPassPurchase;
import com.matchday.domain.Tournament;
import com.matchday.domain.User;
import com.matchday.dto.tournament.RefereeJoinInfoResponse;
import com.matchday.dto.tournament.TournamentDetailResponse;
import com.matchday.dto.tournament.TournamentJoinResponse;
import com.matchday.dto.tournament.TournamentRequest;
import com.matchday.dto.tournament.TournamentSummaryResponse;
import com.matchday.exception.ApiException;
import com.matchday.exception.ForbiddenException;
import com.matchday.exception.ResourceNotFoundException;
import com.matchday.repository.MatchRepository;
import com.matchday.repository.TournamentRepository;
import com.matchday.repository.UserRepository;
import com.matchday.security.JwtService;
import com.matchday.util.ImageDataUrl;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;

@Service
public class TournamentService {

    private static final int MAX_SPONSOR_LOGO_BYTES = 2_100_000;

    private final TournamentRepository tournamentRepository;
    private final UserRepository userRepository;
    private final PlanLimitService planLimitService;
    private final MatchRepository matchRepository;
    private final EventPassService eventPassService;
    private final JwtService jwtService;
    private final MobileProperties mobileProperties;
    private final SecureRandom secureRandom = new SecureRandom();

    public TournamentService(TournamentRepository tournamentRepository, UserRepository userRepository,
                              PlanLimitService planLimitService, MatchRepository matchRepository,
                              EventPassService eventPassService, JwtService jwtService,
                              MobileProperties mobileProperties) {
        this.tournamentRepository = tournamentRepository;
        this.userRepository = userRepository;
        this.planLimitService = planLimitService;
        this.matchRepository = matchRepository;
        this.eventPassService = eventPassService;
        this.jwtService = jwtService;
        this.mobileProperties = mobileProperties;
    }

    /** Cached briefly (see application.yml) — the public tournament list is hit by every
     *  visitor and doesn't need to be millisecond-fresh. The default key generator folds
     *  `search` into the cache key automatically, so each distinct search term gets its own
     *  short-lived entry alongside the unfiltered list. */
    @Cacheable("tournamentList")
    @Transactional(readOnly = true)
    public List<TournamentSummaryResponse> findAll(String search) {
        String query = (search == null || search.isBlank()) ? null : search.trim();
        List<Tournament> tournaments = query == null
                ? tournamentRepository.findAllByOrderByStartDateDesc()
                : tournamentRepository.searchPublic(query);
        return tournaments.stream().map(TournamentSummaryResponse::from).toList();
    }

    private static final List<Integer> ALLOWED_PAGE_SIZES = List.of(25, 50, 75, 100);

    /** Not cached like findAll() above — page/sport combinations are too numerous to be worth
     *  the cache churn, and this backs a UI (the /tournaments list) where a few extra ms per
     *  request is a fine trade-off for always-fresh paging. */
    @Transactional(readOnly = true)
    public Page<TournamentSummaryResponse> findAllPaged(String search, String sport, int page, int size) {
        String query = (search == null || search.isBlank()) ? "" : search.trim();
        String sportFilter = (sport == null || sport.isBlank()) ? "" : sport.trim();
        int safePage = Math.max(0, page);
        int safeSize = ALLOWED_PAGE_SIZES.contains(size) ? size : 25;
        return tournamentRepository.searchPublicPaged(query, sportFilter, PageRequest.of(safePage, safeSize))
                .map(TournamentSummaryResponse::from);
    }

    @Transactional(readOnly = true)
    public List<TournamentSummaryResponse> findMine(Long organizerId) {
        return tournamentRepository.findByOrganizerIdOrderByCreatedAtDesc(organizerId).stream()
                .map(TournamentSummaryResponse::from).toList();
    }

    /** Cached briefly (see application.yml) — this is the endpoint a burst of spectators all
     *  hammer simultaneously when watching the same live tournament, so a short TTL matters
     *  more here than anywhere else: it collapses N simultaneous requests for the same
     *  tournament into one DB hit instead of N. Deliberately NOT evicted on match score/goal
     *  updates (see MatchService) — those are exactly what triggers the read burst in the
     *  first place, so evicting eagerly would defeat the point; the short TTL alone bounds
     *  staleness to a couple of seconds, which is an acceptable trade-off for live scores. */
    /** `requesterId` (nullable — endpoint public, voir SecurityConfig) décide si le contact
     *  (e-mail) de chaque équipe est inclus (voir TournamentDetailResponse.from) — il fait donc
     *  partie de la clé de cache : un même tournoi ne doit jamais renvoyer une réponse mise en
     *  cache pour l'organisateur à un spectateur anonyme, ni l'inverse. */
    @Cacheable(value = "tournamentDetail", key = "#id + '-' + #requesterId")
    @Transactional
    public TournamentDetailResponse findById(Long id, Long requesterId) {
        Tournament tournament = getOrThrow(id);
        RoundRobinStatusSync.sync(tournament, matchRepository.findByTournamentIdOrderByDateAsc(id));
        return TournamentDetailResponse.from(tournament, requesterId);
    }

    @CacheEvict(value = "tournamentList", allEntries = true)
    @Transactional
    public TournamentSummaryResponse create(Long organizerId, TournamentRequest request) {
        User organizer = userRepository.getReferenceById(organizerId);

        boolean useEventPass = Boolean.TRUE.equals(request.useEventPass());
        EventPassPurchase credit = null;
        if (useEventPass) {
            credit = eventPassService.findAvailableCredit(organizerId)
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Aucun Pass Événement disponible."));
        } else {
            planLimitService.checkTournamentLimit(organizerId, organizer.getPlan());
        }

        Tournament tournament = new Tournament(
                request.name(), request.sport(), request.category(), request.location(),
                request.startDate(), request.endDate(),
                request.maxTeams() != null ? request.maxTeams() : 14,
                organizer
        );
        tournament.setRefereeJoinToken(generateRefereeJoinToken());
        applyOptionalFields(tournament, request);

        Tournament saved = tournamentRepository.save(tournament);

        if (credit != null) {
            eventPassService.consumeCredit(credit, saved);
        }

        return TournamentSummaryResponse.from(saved);
    }

    @Caching(evict = {
            @CacheEvict(value = "tournamentList", allEntries = true),
            @CacheEvict(value = "tournamentDetail", key = "#id")
    })
    @Transactional
    public TournamentSummaryResponse update(Long id, Long requesterId, TournamentRequest request) {
        Tournament tournament = getOrThrow(id);
        requireOwner(tournament, requesterId);

        if (request.name() != null) tournament.setName(request.name());
        if (request.sport() != null) tournament.setSport(request.sport());
        if (request.category() != null) tournament.setCategory(request.category());
        if (request.location() != null) tournament.setLocation(request.location());
        if (request.startDate() != null) tournament.setStartDate(request.startDate());
        if (request.endDate() != null) tournament.setEndDate(request.endDate());
        if (request.maxTeams() != null) tournament.setMaxTeams(request.maxTeams());
        applyOptionalFields(tournament, request);

        return TournamentSummaryResponse.from(tournament);
    }

    @Caching(evict = {
            @CacheEvict(value = "tournamentList", allEntries = true),
            @CacheEvict(value = "tournamentDetail", key = "#id")
    })
    @Transactional
    public void delete(Long id, Long requesterId) {
        Tournament tournament = getOrThrow(id);
        requireOwner(tournament, requesterId);
        tournamentRepository.delete(tournament);
    }

    /** No ownership check: the click comes from an anonymous spectator on the public page, not
     *  the organizer — see SecurityConfig, this endpoint is deliberately unauthenticated. */
    @CacheEvict(value = "tournamentDetail", key = "#id")
    @Transactional
    public void recordSponsorClick(Long id) {
        Tournament tournament = getOrThrow(id);
        tournament.setSponsorClicks(tournament.getSponsorClicks() + 1);
    }

    @Transactional(readOnly = true)
    public RefereeJoinInfoResponse getRefereeJoinInfo(Long id, Long requesterId) {
        Tournament tournament = getOrThrow(id);
        requireOwner(tournament, requesterId);
        return new RefereeJoinInfoResponse(tournament.getRefereeJoinToken(), buildJoinUrl(tournament.getRefereeJoinToken()));
    }

    /** The actual kill switch behind "regenerate" — see MatchService.requireCanManage, which
     *  compares a session's snapshot token against this column on every write. Old sessions
     *  don't need to be tracked/revoked individually; they simply stop matching. */
    @Transactional
    public RefereeJoinInfoResponse regenerateRefereeJoinToken(Long id, Long requesterId) {
        Tournament tournament = getOrThrow(id);
        requireOwner(tournament, requesterId);
        tournament.setRefereeJoinToken(generateRefereeJoinToken());
        return new RefereeJoinInfoResponse(tournament.getRefereeJoinToken(), buildJoinUrl(tournament.getRefereeJoinToken()));
    }

    /** Public — the token itself is the credential (see SecurityConfig). No account created;
     *  refereeName (optional) only ever lives inside the minted session JWT. */
    @Transactional(readOnly = true)
    public TournamentJoinResponse joinAsReferee(String token, String refereeName) {
        Tournament tournament = tournamentRepository.findByRefereeJoinToken(token)
                .orElseThrow(() -> new ResourceNotFoundException("Code invalide."));
        String sessionToken = jwtService.generateRefereeSessionToken(tournament.getId(), refereeName, token);
        return new TournamentJoinResponse(sessionToken, tournament.getId(), tournament.getName());
    }

    private String buildJoinUrl(String token) {
        return mobileProperties.url() + "/join/" + token;
    }

    private String generateRefereeJoinToken() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private void applyOptionalFields(Tournament tournament, TournamentRequest request) {
        if (request.description() != null) tournament.setDescription(request.description());
        if (request.format() != null) tournament.setFormat(request.format());
        if (request.splitEnabled() != null) tournament.setSplitEnabled(request.splitEnabled());
        if (request.terrains() != null) tournament.setTerrains(request.terrains());
        if (request.rules() != null) {
            boolean hasContent = !request.rules().isBlank();
            if (hasContent && !PlanLimits.of(tournament.getOrganizer().getPlan()).customRules()) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Le règlement personnalisé est réservé au plan Pro.");
            }
            tournament.setRules(request.rules());
        }
        if (request.gender() != null) tournament.setGender(request.gender());
        applyPoints(tournament, request);
        applySponsorFields(tournament, request);
    }

    /** Vérifié ici plutôt que par annotation : la mise à jour ne passe pas par @Valid. */
    private void applyPoints(Tournament tournament, TournamentRequest request) {
        if (request.pointsWin() != null) tournament.setPointsWin(checkedPoints(request.pointsWin()));
        if (request.pointsDraw() != null) tournament.setPointsDraw(checkedPoints(request.pointsDraw()));
        if (request.pointsLoss() != null) tournament.setPointsLoss(checkedPoints(request.pointsLoss()));
    }

    private int checkedPoints(int points) {
        if (points < 0 || points > 10) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Le barème doit être compris entre 0 et 10 points.");
        }
        return points;
    }

    /** All three sponsor fields share one Pro gate: leaving any of them non-blank without the
     *  plan is rejected, but clearing them (blank) is always allowed regardless of plan — e.g. a
     *  downgraded organizer must still be able to remove a banner they can no longer configure. */
    private void applySponsorFields(Tournament tournament, TournamentRequest request) {
        boolean touchesSponsor = request.sponsorName() != null || request.sponsorLogoUrl() != null
                || request.sponsorClickUrl() != null;
        if (!touchesSponsor) return;

        boolean hasContent = hasText(request.sponsorName()) || hasText(request.sponsorLogoUrl())
                || hasText(request.sponsorClickUrl());
        if (hasContent && !PlanLimits.of(tournament.getOrganizer().getPlan()).sponsorBanner()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "La bannière sponsor est réservée au plan Pro.");
        }
        ImageDataUrl.validate(request.sponsorLogoUrl(), MAX_SPONSOR_LOGO_BYTES, "Le logo sponsor");

        if (request.sponsorName() != null) tournament.setSponsorName(request.sponsorName());
        if (request.sponsorLogoUrl() != null) tournament.setSponsorLogoUrl(request.sponsorLogoUrl());
        if (request.sponsorClickUrl() != null) tournament.setSponsorClickUrl(request.sponsorClickUrl());
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private Tournament getOrThrow(Long id) {
        return tournamentRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Tournoi introuvable."));
    }

    private void requireOwner(Tournament tournament, Long requesterId) {
        if (!tournament.getOrganizer().getId().equals(requesterId)) {
            throw new ForbiddenException();
        }
    }
}
