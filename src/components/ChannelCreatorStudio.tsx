import { ArrowRight, Check, Clapperboard, Copy, Download, Loader2, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { SOCIAL_NETWORK_MAP, SOCIAL_NETWORKS, type NetworkId } from '../data/networks';
import {
  copyToClipboard,
  downloadTextFile,
  formatShortDateFr,
  slugifyFilename,
} from '../lib/format';
import { ChannelVisualGenerator } from './ChannelVisualGenerator';
import { StudioSkeleton } from './StudioSkeleton';

export type ChannelTone = 'professionnel' | 'dynamique' | 'educatif' | 'premium';

export interface ChannelNameIdea {
  name: string;
  handle: string;
  style: string;
  rationale: string;
}

export interface PlatformBioItem {
  networkId: NetworkId;
  headline: string;
  description: string;
  maxChars: number;
  cta: string;
}

export interface ContentPillar {
  title: string;
  sharePercent: number;
  description: string;
  exampleTitle: string;
}

export interface ChannelKit {
  id: string;
  createdAt: string;
  niche: string;
  region: string;
  tone: ChannelTone;
  networks: NetworkId[];
  selectedNameIndex: number;
  tagline: string;
  positioningSummary: string;
  nameIdeas: ChannelNameIdea[];
  platformBios: PlatformBioItem[];
  seoKeywords: string[];
  channelTags: string[];
  hashtags: string[];
  contentPillars: ContentPillar[];
  visualDirection: {
    palette: string;
    avatarIdea: string;
    bannerIdea: string;
  };
  launchChecklist: string[];
  completedChecks: number[];
}

interface ChannelCreatorStudioProps {
  selectedNetworks: NetworkId[];
  onToggleNetwork: (id: NetworkId) => void;
  activeKit: ChannelKit | null;
  savedKits: ChannelKit[];
  onSaveKit: (kit: ChannelKit) => void;
  onSelectKit: (id: string) => void;
  onDeleteKit: (id: string) => void;
  onChooseName: (kitId: string, nameIndex: number) => void;
  onToggleCheck: (kitId: string, checkIndex: number) => void;
  onSendToAutopilot: (payload: { topic: string; handle: string; networks: NetworkId[] }) => void;
  onSendToScripts: (payload: { topic: string; networkId?: NetworkId }) => void;
}

const TONE_OPTIONS: { id: ChannelTone; label: string }[] = [
  { id: 'professionnel', label: 'Professionnel' },
  { id: 'dynamique', label: 'Dynamique' },
  { id: 'educatif', label: 'Éducatif' },
  { id: 'premium', label: 'Premium' },
];

const NICHE_PRESETS = [
  {
    label: 'Finance & épargne',
    value: 'Finance personnelle, budget mensuel et épargne simple pour jeunes actifs francophones',
  },
  {
    label: 'E-commerce local',
    value: 'Conseils e-commerce, vente sur WhatsApp et marketing digital pour PME en Afrique francophone',
  },
  {
    label: 'Cuisine rapide',
    value: 'Recettes rapides, saines et économiques en moins de 15 minutes pour étudiants et actifs',
  },
];

type KitTab = 'noms' | 'visuels' | 'descriptions' | 'seo' | 'lancement';

export function ChannelCreatorStudio({
  selectedNetworks,
  onToggleNetwork,
  activeKit,
  savedKits,
  onSaveKit,
  onSelectKit,
  onDeleteKit,
  onChooseName,
  onToggleCheck,
  onSendToAutopilot,
  onSendToScripts,
}: ChannelCreatorStudioProps) {
  const [niche, setNiche] = useState(activeKit?.niche ?? '');
  const [region, setRegion] = useState(activeKit?.region ?? 'France & francophonie');
  const [tone, setTone] = useState<ChannelTone>(activeKit?.tone ?? 'professionnel');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState<KitTab>('noms');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (niche.trim().length < 4) {
      setErrorMsg('Décrivez le concept ou la thématique de votre future chaîne.');
      return;
    }
    if (selectedNetworks.length === 0) {
      setErrorMsg('Sélectionnez au moins un réseau social.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai/channel-kit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          niche: niche.trim(),
          region: region.trim() || 'France & francophonie',
          tone,
          networks: selectedNetworks,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Impossible de générer le kit de chaîne.');
      }

      const kit: ChannelKit = {
        id: `${Date.now()}`,
        createdAt: new Date().toISOString(),
        niche: niche.trim(),
        region: region.trim() || 'France & francophonie',
        tone,
        networks: [...selectedNetworks],
        selectedNameIndex: 0,
        tagline: data.tagline,
        positioningSummary: data.positioningSummary,
        nameIdeas: data.nameIdeas,
        platformBios: data.platformBios,
        seoKeywords: data.seoKeywords,
        channelTags: data.channelTags,
        hashtags: data.hashtags,
        contentPillars: data.contentPillars,
        visualDirection: data.visualDirection,
        launchChecklist: data.launchChecklist,
        completedChecks: [],
      };

      onSaveKit(kit);
      setActiveTab('noms');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Une erreur est survenue lors de la génération du kit.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleKeySubmit = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setCopiedKey(key);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const getNetMeta = (id: NetworkId) => SOCIAL_NETWORK_MAP[id] ?? SOCIAL_NETWORKS[0];

  const chosenIdea =
    activeKit?.nameIdeas[activeKit.selectedNameIndex] ?? activeKit?.nameIdeas[0] ?? null;

  const handleExportTxt = () => {
    if (!activeKit) return;
    const lines: string[] = [
      `KIT DE CRÉATION DE CHAÎNE — ${chosenIdea?.name ?? activeKit.niche}`,
      `Identifiant : ${chosenIdea?.handle ?? ''}`,
      `Slogan : ${activeKit.tagline}`,
      `Positionnement : ${activeKit.positioningSummary}`,
      '',
      '=== PROPOSITIONS DE NOMS ===',
      ...activeKit.nameIdeas.map(
        (n, i) => `${i + 1}. ${n.name} (${n.handle}) — ${n.style} : ${n.rationale}`
      ),
      '',
      '=== DESCRIPTIONS & BIOS ===',
      ...activeKit.platformBios.map((b) => {
        const meta = getNetMeta(b.networkId);
        return `[${meta.name}]\nEn-tête : ${b.headline}\n${b.description}\nCTA : ${b.cta}\n`;
      }),
      '=== MOTS-CLÉS SEO ===',
      activeKit.seoKeywords.join(', '),
      '',
      '=== TAGS DE CHAÎNE ===',
      activeKit.channelTags.join(', '),
      '',
      '=== HASHTAGS ===',
      activeKit.hashtags.join(' '),
      '',
      '=== DIRECTION VISUELLE ===',
      `Palette : ${activeKit.visualDirection.palette}`,
      `Photo de profil : ${activeKit.visualDirection.avatarIdea}`,
      `Bannière : ${activeKit.visualDirection.bannerIdea}`,
      '',
      '=== CHECKLIST ===',
      ...activeKit.launchChecklist.map(
        (c, i) => `[${activeKit.completedChecks.includes(i) ? 'X' : ' '}] ${c}`
      ),
    ];

    downloadTextFile(
      `kit-chaine-${slugifyFilename(chosenIdea?.name ?? 'crescendo')}.txt`,
      lines.join('\n'),
      'text/plain;charset=utf-8;'
    );
  };

  const completedChecks = activeKit?.completedChecks.length ?? 0;
  const totalChecks = activeKit?.launchChecklist.length ?? 0;
  const checkPct = totalChecks > 0 ? Math.round((completedChecks / totalChecks) * 100) : 0;

  return (
    <section className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance text-[var(--text-primary)] lg:text-4xl">
          Créateur de chaîne IA
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Générez vos noms de chaînes, @handles, descriptions calibrées par réseau, tags et
          mots-clés SEO prêts à publier.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Form card */}
        <form
          onSubmit={handleGenerate}
          className="card-3d space-y-5 rounded-2xl p-6 xl:col-span-4"
          noValidate
        >
          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label
                htmlFor="kit-niche"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Thématique de la chaîne
              </label>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {niche.length}/300
              </span>
            </div>
            <textarea
              id="kit-niche"
              rows={3}
              maxLength={300}
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              onKeyDown={handleKeySubmit}
              placeholder="Ex. Astuces finance personnelle et épargne simple pour jeunes actifs..."
              className="studio-input w-full resize-none rounded-xl px-3.5 py-2.5 text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {NICHE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setNiche(preset.value)}
                  className="cursor-pointer rounded-md bg-[var(--surface-raised)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="kit-region"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Zone / public cible
            </label>
            <input
              id="kit-region"
              type="text"
              maxLength={120}
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="France & francophonie"
              className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              Ton éditorial
            </p>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--surface-input)] p-1 border border-[var(--border-subtle)]">
              {TONE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTone(opt.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    tone === opt.id
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-border)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              Réseaux ({selectedNetworks.length}/{SOCIAL_NETWORKS.length})
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {SOCIAL_NETWORKS.map((net) => {
                const active = selectedNetworks.includes(net.id);
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => onToggleNetwork(net.id)}
                    className={`flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: net.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{net.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-[var(--danger)]">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-3d flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{loading ? 'Génération en cours...' : 'Générer le kit IA'}</span>
          </button>

          {savedKits.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <p className="mb-2 text-xs font-medium text-[var(--text-muted)]">
                Historique ({savedKits.length})
              </p>
              <div className="space-y-1.5">
                {savedKits.slice(0, 5).map((k) => {
                  const isCurrent = activeKit?.id === k.id;
                  const label = k.nameIdeas[k.selectedNameIndex]?.name || k.niche;
                  return (
                    <div
                      key={k.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        isCurrent
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-input)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectKit(k.id)}
                        className="flex-1 cursor-pointer truncate text-left hover:text-[var(--text-primary)]"
                      >
                        <span className="font-medium text-[var(--text-primary)]">{label}</span>
                        <span className="ml-2 text-[var(--text-muted)]">
                          {formatShortDateFr(k.createdAt)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteKit(k.id)}
                        aria-label={`Supprimer ${label}`}
                        className="cursor-pointer p-0.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>

        {/* Output workspace */}
        <div className="xl:col-span-8">
          {loading ? (
            <StudioSkeleton rows={5} title="Génération du kit de chaîne en cours" />
          ) : !activeKit ? (
            <div className="card-3d rounded-2xl p-8 lg:p-10">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Votre dossier de création apparaîtra ici
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
                Saisissez votre idée à gauche pour obtenir une identité complète, cohérente et
                optimisée pour la recherche sur chaque plateforme choisie.
              </p>

              <div className="mt-8 grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-6 sm:grid-cols-2">
                <div>
                  <p className="font-mono-num text-xs text-[var(--accent)]">01.</p>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    5 noms & @handles
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Unifiés et prêts à réserver sur tous vos réseaux.
                  </p>
                </div>
                <div>
                  <p className="font-mono-num text-xs text-[var(--accent)]">02.</p>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    Bios & descriptions exactes
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Calibrées aux limites de chaque plateforme.
                  </p>
                </div>
                <div>
                  <p className="font-mono-num text-xs text-[var(--accent)]">03.</p>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    Tags & mots-clés SEO
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Copie en un clic pour être trouvé naturellement.
                  </p>
                </div>
                <div>
                  <p className="font-mono-num text-xs text-[var(--accent)]">04.</p>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                    Identité & checklist
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Palette, idée de logo/bannière et étapes de lancement.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="card-3d rounded-2xl p-6 lg:p-8">
              <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 md:flex-row md:items-start">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {chosenIdea?.handle} · {activeKit.region}
                  </p>
                  <h2 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                    {chosenIdea?.name ?? activeKit.niche}
                  </h2>
                  <p className="mt-1 text-sm font-medium text-[var(--accent)]">
                    {activeKit.tagline}
                  </p>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                    {activeKit.positioningSummary}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportTxt}
                    className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Exporter TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToAutopilot({
                        topic: `${chosenIdea?.name ?? ''} — ${activeKit.niche}`,
                        handle: chosenIdea?.handle ?? '',
                        networks: activeKit.networks,
                      })
                    }
                    className="btn-3d flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <span>Planifier 30 jours</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div
                className="mt-5 flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-1"
                role="tablist"
              >
                {[
                  { id: 'noms' as const, label: 'Noms & Identité' },
                  { id: 'visuels' as const, label: 'Visuels IA' },
                  {
                    id: 'descriptions' as const,
                    label: `Descriptions (${activeKit.platformBios.length})`,
                  },
                  { id: 'seo' as const, label: 'Tags & Mots-clés' },
                  {
                    id: 'lancement' as const,
                    label: `Lancement (${completedChecks}/${totalChecks})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-subtle)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'noms' && (
                <div className="mt-6 space-y-6">
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {activeKit.nameIdeas.map((idea, idx) => {
                      const selected = idx === activeKit.selectedNameIndex;
                      const key = `name-${idx}`;
                      return (
                        <div
                          key={idx}
                          className="flex flex-col justify-between gap-3 py-4 first:pt-0 sm:flex-row sm:items-center"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-baseline gap-2.5">
                              <span className="font-display text-lg font-semibold text-[var(--text-primary)]">
                                {idea.name}
                              </span>
                              <span className="font-mono-num text-xs font-medium text-[var(--accent)]">
                                {idea.handle}
                              </span>
                              <span className="text-xs text-[var(--text-muted)]">{idea.style}</span>
                            </div>
                            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                              {idea.rationale}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopy(`${idea.name} (${idea.handle})`, key)}
                              className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                            >
                              {copiedKey === key ? (
                                <Check className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{copiedKey === key ? 'Copié' : 'Copier'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onChooseName(activeKit.id, idx)}
                              className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                                selected
                                  ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                  : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {selected ? 'Retenu' : 'Choisir'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'descriptions' && (
                <div className="mt-6 divide-y divide-[var(--border-subtle)]">
                  {activeKit.platformBios.map((bio, idx) => {
                    const meta = getNetMeta(bio.networkId);
                    const key = `bio-${idx}`;
                    return (
                      <article key={bio.networkId} className="py-5 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: meta.accentHex }}
                              aria-hidden="true"
                            />
                            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                              {meta.name}
                            </h3>
                            <span className="font-mono-num text-xs text-[var(--text-muted)]">
                              {bio.description.length} / {bio.maxChars} car.
                              {bio.description.length <= bio.maxChars
                                ? ' · OK'
                                : ` · +${bio.description.length - bio.maxChars} car.`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(bio.description, key)}
                            className="flex cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent)]"
                          >
                            {copiedKey === key ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                                <span className="text-[var(--accent)]">Copié</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copier</span>
                              </>
                            )}
                          </button>
                        </div>

                        <p className="mt-2 text-xs font-medium text-[var(--accent)]">
                          {bio.headline}
                        </p>
                        <p className="mt-2 whitespace-pre-line rounded-xl bg-[var(--surface-input)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)]">
                          {bio.description}
                        </p>
                        <p className="mt-2 text-xs text-[var(--text-muted)]">
                          Appel à l’action : {bio.cta}
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}

              {activeTab === 'seo' && (
                <div className="mt-6 space-y-6">
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        Mots-clés SEO
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleCopy(activeKit.seoKeywords.join(', '), 'seo-kw')}
                        className="flex cursor-pointer items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent)]"
                      >
                        {copiedKey === 'seo-kw' ? (
                          <span className="text-[var(--accent)]">Copié</span>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="rounded-xl bg-[var(--surface-input)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)]">
                      {activeKit.seoKeywords.join(' · ')}
                    </p>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        Tags de chaîne
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleCopy(activeKit.channelTags.join(', '), 'tags')}
                        className="flex cursor-pointer items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent)]"
                      >
                        {copiedKey === 'tags' ? (
                          <span className="text-[var(--accent)]">Copié</span>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copier la liste</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="rounded-xl bg-[var(--surface-input)] p-3.5 font-mono-num text-xs leading-relaxed text-[var(--text-primary)]">
                      {activeKit.channelTags.join(', ')}
                    </p>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        Hashtags
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleCopy(activeKit.hashtags.join(' '), 'hashtags')}
                        className="flex cursor-pointer items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent)]"
                      >
                        {copiedKey === 'hashtags' ? (
                          <span className="text-[var(--accent)]">Copié</span>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="rounded-xl bg-[var(--surface-input)] p-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {activeKit.hashtags.join(' ')}
                    </p>
                  </div>

                  <div className="border-t border-[var(--border-subtle)] pt-6">
                    <h3 className="font-display mb-4 text-sm font-semibold text-[var(--text-primary)]">
                      Piliers de contenu
                    </h3>
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                      {activeKit.contentPillars.map((pillar, idx) => (
                        <div key={idx} className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                              {pillar.title}
                            </p>
                            <span className="font-mono-num text-xs font-medium text-[var(--accent)]">
                              {pillar.sharePercent} %
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                            {pillar.description}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            Ex. « {pillar.exampleTitle} »
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              onSendToScripts({
                                topic: pillar.exampleTitle,
                                networkId: activeKit.networks[0],
                              })
                            }
                            className="mt-1 inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--accent-brand)] hover:underline"
                          >
                            <Clapperboard className="h-3 w-3" aria-hidden="true" />
                            <span>Écrire le script</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'lancement' && (
                <div className="mt-6 space-y-5">
                  <div className="flex items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
                    <span>Checklist de mise en ligne</span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-[var(--text-primary)]">
                        {completedChecks}/{totalChecks} ({checkPct} %)
                      </span>
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--accent-soft)]">
                        <div
                          className="h-full bg-[var(--accent)] transition-all duration-300"
                          style={{ width: `${checkPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)]">
                    {activeKit.launchChecklist.map((step, idx) => {
                      const done = activeKit.completedChecks.includes(idx);
                      return (
                        <div key={idx} className="flex items-start gap-3 py-3.5 first:pt-0">
                          <button
                            type="button"
                            onClick={() => onToggleCheck(activeKit.id, idx)}
                            aria-label={done ? 'Décocher' : 'Cocher comme fait'}
                            className={`mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors ${
                              done
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'border-[var(--border-strong)] hover:border-[var(--accent)]'
                            }`}
                          >
                            {done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          </button>
                          <p
                            className={`text-sm leading-relaxed ${
                              done
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {step}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {activeTab === 'visuels' && (
                <div className="mt-6 space-y-5">
                  <ChannelVisualGenerator
                    brandName={chosenIdea?.name ?? activeKit.niche}
                    niche={activeKit.niche}
                    paletteHint={activeKit.visualDirection.palette}
                    avatarHint={activeKit.visualDirection.avatarIdea}
                    bannerHint={activeKit.visualDirection.bannerIdea}
                  />
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="rounded-xl bg-[var(--surface-input)] p-3.5">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">Palette</p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {activeKit.visualDirection.palette}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--surface-input)] p-3.5">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">Logo / Avatar</p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {activeKit.visualDirection.avatarIdea}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--surface-input)] p-3.5">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">Bannière</p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {activeKit.visualDirection.bannerIdea}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
