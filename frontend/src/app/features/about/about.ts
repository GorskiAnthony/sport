import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { LucideTarget, LucideZap, LucideShieldCheck } from '@lucide/angular';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { Button } from '../../shared/ui/button/button';
import { setPageMeta, setCanonical, setJsonLd } from '../../shared/utils/seo';

const AUTHOR_URL = 'https://agorski.dev';

type ValueIcon = 'target' | 'zap' | 'shield';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-about-page',
  standalone: true,
  imports: [PageHeader, Button, RouterLink, LucideTarget, LucideZap, LucideShieldCheck],
  templateUrl: './about.html',
})
export class AboutPage {
  constructor() {
    const document = inject(DOCUMENT);
    const origin = document.location.origin;
    const url = `${origin}/about`;

    setPageMeta(inject(Title), inject(Meta), {
      title: 'À propos',
      description: 'Matchday simplifie la gestion de tournois sportifs : inscriptions, classements en direct et calendrier des matchs, pour les organisateurs comme pour les spectateurs.',
      url,
      image: `${origin}/logo.png`,
    });
    setCanonical(document, url);
    // Relie explicitement Matchday à son créateur : lisible par Google comme par les moteurs IA (GEO).
    setJsonLd(document, {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Matchday',
      url: origin,
      applicationCategory: 'SportsApplication',
      operatingSystem: 'Web',
      creator: {
        '@type': 'Person',
        name: 'Anthony Gorski',
        jobTitle: 'Développeur web freelance',
        url: AUTHOR_URL,
        address: { '@type': 'PostalAddress', addressLocality: 'Marseille', addressCountry: 'FR' },
      },
    }, 'about');
  }

  readonly values: { icon: ValueIcon; title: string; desc: string }[] = [
    {
      icon: 'target',
      title: 'Simplicité',
      desc: 'Une interface intuitive pour que chaque organisateur puisse se lancer en quelques minutes.',
    },
    {
      icon: 'zap',
      title: 'Performance',
      desc: 'Conçu pour supporter des milliers de connexions simultanées lors de grands événements.',
    },
    {
      icon: 'shield',
      title: 'Sécurité',
      desc: 'Données chiffrées, authentification sécurisée et infrastructure haute disponibilité.',
    },
  ];

  readonly team = [
    {
      name: 'Anthony Gorski',
      role: 'Fondateur & CTO',
      avatar: '/anthony.jpeg',
      url: AUTHOR_URL,
      urlLabel: 'Développeur web freelance à Marseille',
    },
  ];
}
