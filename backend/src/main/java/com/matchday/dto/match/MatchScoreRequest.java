package com.matchday.dto.match;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record MatchScoreRequest(
        @NotNull @Min(0) Integer homeScore,
        @NotNull @Min(0) Integer awayScore,
        @Min(0) @Max(10) Integer homeFairPlay,
        @Min(0) @Max(10) Integer awayFairPlay,
        Integer homePenalties,
        Integer awayPenalties
) {
    public MatchScoreRequest(Integer homeScore, Integer awayScore, Integer homeFairPlay, Integer awayFairPlay) {
        this(homeScore, awayScore, homeFairPlay, awayFairPlay, null, null);
    }
}
