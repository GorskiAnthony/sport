import { slugify, tournamentShareSlug } from './slug';
import { formatDateFr } from './date';
import { setCanonical, setJsonLd } from './seo';

describe('liens, dates et métadonnées', () => {
  it('produit un identifiant d’URL sans accents ni balises', () => {
    expect(slugify('Coupe d’Été <script>')).toBe('coupe-d-ete-script');
    expect(tournamentShareSlug(7, '!!!')).toBe('7');
  });

  it('ne décale pas le jour d’une date sans heure', () => {
    expect(formatDateFr('2026-11-01')).toContain('1 nov. 2026');
  });

  it('remplace le bloc JSON-LD au lieu de l’empiler, sans créer d’élément exécutable', () => {
    setJsonLd(document, { name: 'ancien' }, 'test');
    setJsonLd(document, { name: '</script><img src=x onerror=alert(1)>' }, 'test');

    const blocks = document.querySelectorAll('#app-json-ld-test');
    expect(blocks).toHaveLength(1);
    expect(blocks[0].getAttribute('type')).toBe('application/ld+json');
    expect(document.head.querySelector('img')).toBeNull();
  });

  it('garde une seule URL canonique', () => {
    setCanonical(document, 'https://exemple.invalid/a');
    setCanonical(document, 'https://exemple.invalid/b');

    const links = document.querySelectorAll('link[rel="canonical"]');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://exemple.invalid/b');
  });
});
