export interface CategoryOption {
  id: string;
  label: string;
}

/** Toutes les catégories connues : sert aux libellés. Les listes proposées à la saisie dépendent
 *  du sport (voir categoriesForSport). */
export const CATEGORIES: CategoryOption[] = [
  { id: 'baby', label: 'Baby' },
  { id: 'mini', label: 'Mini' },
  ...[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23].map((age) => ({ id: `u${age}`, label: `U${age}` })),
  ...[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 21].map((age) => ({ id: `m${age}`, label: `M${age}` })),
  { id: 'm15f', label: 'M15F' },
  { id: 'poussin', label: 'Poussin' },
  { id: 'benjamin', label: 'Benjamin' },
  { id: 'minime', label: 'Minime' },
  { id: 'cadet', label: 'Cadet' },
  { id: 'junior', label: 'Junior' },
  { id: 'senior', label: 'Senior' },
  { id: 'veteran', label: 'Vétéran' },
  { id: 'masters', label: 'Masters' },
  { id: 'loisir', label: 'Loisir / Open' },
];

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `u${from + i}`);

const FOOTBALL = [...range(6, 20), 'senior', 'veteran'];
const AGE_NAMES = ['baby', 'poussin', 'benjamin', 'minime', 'cadet', 'junior', 'senior', 'veteran'];
const GENERIC = ['baby', ...range(6, 21), 'senior', 'veteran'];

// Grilles de la saison 2026-2027. Handball, basket, tennis de table et athlétisme viennent de
// sources non officielles ; judo et badminton restent à confirmer auprès des fédérations.
const BY_SPORT: Record<string, string[]> = {
  football: FOOTBALL,
  futsal: FOOTBALL,
  handball: ['baby', 'mini', 'u11', 'u13', 'u15', 'u18', 'senior'],
  basketball: ['u7', 'u9', 'u11', 'u13', 'u15', 'u18', 'u20', 'u21', 'senior'],
  volleyball: ['baby', 'm7', 'm9', 'm11', 'm13', 'm15', 'm18', 'm21', 'senior', 'masters'],
  rugby: ['m5', 'm6', 'm8', 'm10', 'm12', 'm14', 'm15f', 'm16', 'm19', 'senior'],
  tennis_de_table: AGE_NAMES,
  badminton: AGE_NAMES,
  judo: AGE_NAMES,
  athletisme: ['u7', 'u10', 'u12', 'u14', 'u16', 'u18', 'u20', 'u23', 'senior', 'masters'],
};

const LABELS = new Map(CATEGORIES.map((category) => [category.id, category.label]));

/** `current` (identifiant ou libellé) reste proposé même hors grille, pour ne pas effacer la
 *  valeur d'un tournoi ou d'une équipe déjà enregistrés. */
export function categoriesForSport(sport: string, current = ''): CategoryOption[] {
  const ids = [...(BY_SPORT[sport] ?? GENERIC), 'loisir'];
  const options = ids.map((id) => ({ id, label: LABELS.get(id) ?? id }));
  if (current && !options.some((option) => option.id === current || option.label === current)) {
    const known = CATEGORIES.find((category) => category.id === current || category.label === current);
    options.push(known ?? { id: current, label: current });
  }
  return options;
}

export function defaultTeamCategory(sport: string, tournamentCategory: string): string {
  const known = LABELS.get(tournamentCategory);
  if (known) return known;
  const options = categoriesForSport(sport);
  return (options.find((c) => c.id === 'u15') ?? options[0]).label;
}

/** Rapproche une saisie libre (import CSV) du libellé officiel : « poussin » devient « Poussin ». */
export function normalizeCategoryLabel(value: string): string {
  const typed = value.trim().toLowerCase();
  return CATEGORIES.find((category) => category.label.toLowerCase() === typed)?.label ?? value.trim().toUpperCase();
}
