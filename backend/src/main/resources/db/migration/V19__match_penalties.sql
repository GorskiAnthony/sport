-- Tirs au but : renseignés uniquement quand un match à élimination directe finit à égalité.
ALTER TABLE matches ADD COLUMN home_penalties INTEGER;
ALTER TABLE matches ADD COLUMN away_penalties INTEGER;
