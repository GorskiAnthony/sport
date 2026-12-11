export type TournamentGender = 'MASCULIN' | 'FEMININ' | 'MIXTE';

export const GENDERS: { id: TournamentGender; label: string }[] = [
  { id: 'MASCULIN', label: 'Masculin' },
  { id: 'FEMININ', label: 'Féminin' },
  { id: 'MIXTE', label: 'Mixte' },
];

export interface PointsScale {
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
}

export const DEFAULT_POINTS: PointsScale = { pointsWin: 3, pointsDraw: 1, pointsLoss: 0 };

// Valeurs de départ usuelles, modifiables par tournoi : à vérifier dans le règlement de chaque
// compétition. Les bonus (rugby) et le décompte par sets (volley) ne sont pas gérés.
const POINTS_BY_SPORT: Record<string, PointsScale> = {
  basketball: { pointsWin: 2, pointsDraw: 0, pointsLoss: 1 },
  handball: { pointsWin: 3, pointsDraw: 2, pointsLoss: 1 },
  rugby: { pointsWin: 4, pointsDraw: 2, pointsLoss: 0 },
  volleyball: { pointsWin: 3, pointsDraw: 0, pointsLoss: 0 },
};

export function defaultPoints(sport: string): PointsScale {
  return POINTS_BY_SPORT[sport] ?? DEFAULT_POINTS;
}

/** Valeur saisie vers un entier de 0 à 10 ; champ vide ou invalide : valeur de repli. */
export function toPoints(value: string, fallback: number): number {
  const points = Number(value);
  return value.trim() !== '' && Number.isInteger(points) && points >= 0 && points <= 10 ? points : fallback;
}

/** « · Féminin » à accoler à la catégorie ; vide si le genre n'est pas précisé. */
export function genderSuffix(gender?: TournamentGender | null): string {
  const label = GENDERS.find((g) => g.id === gender)?.label;
  return label ? ` · ${label}` : '';
}
