-- Genre facultatif (les tournois existants restent "non précisé") et barème de points par tournoi.
-- Les valeurs par défaut reproduisent le 3 / 1 / 0 appliqué jusqu'ici : aucun classement existant ne change.
ALTER TABLE tournaments ADD COLUMN gender VARCHAR(20);
ALTER TABLE tournaments ADD COLUMN points_win INTEGER NOT NULL DEFAULT 3;
ALTER TABLE tournaments ADD COLUMN points_draw INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tournaments ADD COLUMN points_loss INTEGER NOT NULL DEFAULT 0;
