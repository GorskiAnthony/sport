import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Button } from '../button/button';

/** Nombre de places de l'offre « Clubs fondateurs ». */
export const FOUNDER_SPOTS = 10;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-founder-offer',
  standalone: true,
  imports: [Button],
  templateUrl: './founder-offer.html',
})
export class FounderOffer {
  /** `compact` pour un bandeau discret (page tarifs), `full` pour une section mise en avant. */
  readonly variant = input<'full' | 'compact'>('full');

  readonly spots = FOUNDER_SPOTS;
}
