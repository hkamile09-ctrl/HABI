export type NetworkId =
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'linkedin'
  | 'x'
  | 'facebook';

export type CampaignObjective = 'visibilite' | 'engagement' | 'acquisition';

export interface SocialNetwork {
  id: NetworkId;
  name: string;
  accentHex: string;
  description: string;
  bioLimit: string;
  bestFormat: string;
  seoTip: string;
}

export const SOCIAL_NETWORKS: SocialNetwork[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    accentHex: '#e1306c',
    description:
      'Diffusion ciblée auprès d’audiences actives affinitaires pour développer une communauté engagée et durable.',
    bioLimit: '150 car.',
    bestFormat: 'Reels 30–45 s & carrousels',
    seoTip: 'Placez votre mot-clé principal dans le champ Nom et la 1re ligne de bio.',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    accentHex: '#0f766e',
    description:
      'Optimisation des accroches et du rythme pour maximiser le visionnage complet et déclencher la recommandation.',
    bioLimit: '80 car.',
    bestFormat: 'Vidéos courtes haute rétention',
    seoTip: 'Prononcez et affichez le sujet dès les 3 premières secondes pour l’indexation.',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    accentHex: '#dc2626',
    description:
      'Valorisation des formats à forte valeur ajoutée pour fidéliser un public qualifié et pérenniser le référencement vidéo.',
    bioLimit: '1 000 car.',
    bestFormat: 'Vidéos longues SEO + Shorts',
    seoTip: 'Intégrez 3 à 5 mots-clés naturels dans les deux premières lignes À propos.',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    accentHex: '#1d4ed8',
    description:
      'Prises de parole structurées et ciblage décideurs pour transformer la visibilité organique en opportunités commerciales.',
    bioLimit: '2 600 car.',
    bestFormat: 'Posts structurés & carrousels PDF',
    seoTip: 'Un titre orienté bénéfice augmente fortement les visites de profil.',
  },
  {
    id: 'x',
    name: 'X',
    accentHex: '#0f172a',
    description:
      'Animation continue des conversations sectorielles et amplification des messages clés auprès des profils influents.',
    bioLimit: '160 car.',
    bestFormat: 'Fils synthétiques & réactivité',
    seoTip: 'Épinglez votre meilleur fil de présentation pour convertir les curieux.',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    accentHex: '#2563eb',
    description:
      'Activation de communautés régionales et relance d’audience qualifiée pour générer du trafic et des prises de contact.',
    bioLimit: '255 car.',
    bestFormat: 'Pages locales, Reels & groupes',
    seoTip: 'Complétez la catégorie exacte et la zone géographique pour la recherche locale.',
  },
];

export const SOCIAL_NETWORK_MAP: Record<NetworkId, SocialNetwork> = SOCIAL_NETWORKS.reduce(
  (acc, net) => {
    acc[net.id] = net;
    return acc;
  },
  {} as Record<NetworkId, SocialNetwork>
);

export const OBJECTIVE_OPTIONS: Record<CampaignObjective, { label: string }> = {
  visibilite: { label: 'Visibilité' },
  engagement: { label: 'Engagement' },
  acquisition: { label: 'Acquisition' },
};
