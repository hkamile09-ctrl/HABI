import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Loader2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { SOCIAL_NETWORK_MAP, SOCIAL_NETWORKS, type NetworkId } from '../data/networks';
import { ShareActions } from './ShareActions';
import { StudioSkeleton } from './StudioSkeleton';

export interface ChannelAudit {
  id: string;
  createdAt: string;
  handleOrName: string;
  networkId: NetworkId;
  topic: string;
  currentBio: string;
  score: number;
  summary: string;
  strengths: string[];
  issues: string[];
  rewrittenBio: string;
  quickWins: string[];
  contentAngles: string[];
}

interface ChannelAuditStudioProps {
  activeAudit: ChannelAudit | null;
  savedAudits: ChannelAudit[];
  onSaveAudit: (audit: ChannelAudit) => void;
  onSelectAudit: (id: string) => void;
  onDeleteAudit: (id: string) => void;
  onSendToAutopilot: (payload: { topic: string; handle: string; networks: NetworkId[] }) => void;
  onSendToScripts: (payload: { topic: string; networkId?: NetworkId }) => void;
}

const AUDIT_PRESETS = [
  {
    label: 'Créateur tech',
    networkId: 'youtube' as NetworkId,
    handle: '@studio.horizon',
    topic: 'Tutoriels IA, productivité et outils no-code pour entrepreneurs',
    bio: 'Vidéos chaque semaine sur la tech et les outils digitaux. Abonnez-vous !',
  },
  {
    label: 'Boutique locale',
    networkId: 'instagram' as NetworkId,
    handle: '@atelier.soleil',
    topic: 'Mode minimaliste et accessoires faits main livrés rapidement',
    bio: 'Créations artisanales · Commandes en DM',
  },
];

export function ChannelAuditStudio({
  activeAudit,
  savedAudits,
  onSaveAudit,
  onSelectAudit,
  onDeleteAudit,
  onSendToAutopilot,
  onSendToScripts,
}: ChannelAuditStudioProps) {
  const [networkId, setNetworkId] = useState<NetworkId>('instagram');
  const [handleOrName, setHandleOrName] = useState('');
  const [topic, setTopic] = useState('');
  const [currentBio, setCurrentBio] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (handleOrName.trim().length < 2 && topic.trim().length < 4) {
      setErrorMsg('Indiquez un @nom de chaîne ou décrivez son sujet principal.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai/channel-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          networkId,
          handleOrName: handleOrName.trim(),
          topic: topic.trim(),
          currentBio: currentBio.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Impossible de réaliser l’audit.');
      }
      const audit: ChannelAudit = {
        id: `audit-${Date.now()}`,
        createdAt: new Date().toISOString(),
        handleOrName: handleOrName.trim() || topic.trim().slice(0, 40),
        networkId,
        topic: topic.trim(),
        currentBio: currentBio.trim(),
        score: data.score,
        summary: data.summary,
        strengths: data.strengths ?? [],
        issues: data.issues ?? [],
        rewrittenBio: data.rewrittenBio ?? '',
        quickWins: data.quickWins ?? [],
        contentAngles: data.contentAngles ?? [],
      };
      onSaveAudit(audit);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la génération de l’audit.'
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

  const shareText = useMemo(
    () =>
      activeAudit
        ? [
            `Audit Crescendo — ${activeAudit.handleOrName} (${activeAudit.score}/100)`,
            activeAudit.summary,
            '',
            `Bio optimisée :\n${activeAudit.rewrittenBio}`,
          ].join('\n')
        : '',
    [activeAudit]
  );

  return (
    <section className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance text-[var(--text-primary)]">
          Audit de chaîne existante
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Analysez votre positionnement actuel, repérez les freins SEO et obtenez une biographie
          réécrite ainsi que 4 actions prioritaires sous 48 heures.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="card-3d space-y-5 rounded-2xl p-6 xl:col-span-5"
          noValidate
        >
          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Plateforme
            </label>
            <div className="grid grid-cols-3 gap-2">
              {SOCIAL_NETWORKS.map((net) => {
                const active = networkId === net.id;
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => setNetworkId(net.id)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {net.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="audit-handle"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Nom ou @identifiant de la chaîne
            </label>
            <input
              id="audit-handle"
              type="text"
              maxLength={160}
              value={handleOrName}
              onChange={(e) => setHandleOrName(e.target.value)}
              placeholder="Ex. @atelier.koffi"
              className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="audit-topic"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Thématique / type de contenus publiés
            </label>
            <input
              id="audit-topic"
              type="text"
              maxLength={300}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ex. Tutoriels business, e-commerce Afrique & astuces Reels"
              className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label
                htmlFor="audit-bio"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Biographie actuelle (optionnel)
              </label>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {currentBio.length}/600
              </span>
            </div>
            <textarea
              id="audit-bio"
              rows={3}
              maxLength={600}
              value={currentBio}
              onChange={(e) => setCurrentBio(e.target.value)}
              onKeyDown={handleKeySubmit}
              placeholder="Collez ici la bio actuelle pour une réécriture ciblée..."
              className="studio-input w-full resize-none rounded-xl px-3.5 py-2.5 text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {AUDIT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setNetworkId(p.networkId);
                    setHandleOrName(p.handle);
                    setTopic(p.topic);
                    setCurrentBio(p.bio);
                  }}
                  className="cursor-pointer rounded-md bg-[var(--surface-raised)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                >
                  Ex. {p.label}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-[var(--danger)]" role="alert">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-3d flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{loading ? 'Analyse en cours…' : 'Lancer l’audit IA'}</span>
          </button>

          {savedAudits.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <p className="mb-2 text-xs font-medium text-[var(--text-muted)]">
                Audits récents ({savedAudits.length})
              </p>
              <div className="space-y-1.5">
                {savedAudits.map((item) => {
                  const selected = activeAudit?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        selected
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectAudit(item.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {item.handleOrName}
                        </span>
                        <span className="font-mono-num shrink-0 text-[var(--text-secondary)]">
                          {item.score}/100
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAudit(item.id)}
                        aria-label="Supprimer cet audit"
                        className="cursor-pointer text-[var(--text-muted)] hover:text-[var(--danger)]"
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

        <div className="xl:col-span-7">
          {loading ? (
            <StudioSkeleton rows={4} title="Analyse de la chaîne en cours" />
          ) : !activeAudit ? (
            <div className="card-3d flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl p-8 text-center">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Aucun audit sélectionné
              </h2>
              <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
                Renseignez le @nom ou la thématique de votre chaîne pour obtenir un diagnostic
                complet, une bio réécrite et des actions rapides.
              </p>
            </div>
          ) : (
            <div className="card-3d space-y-6 rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    {SOCIAL_NETWORK_MAP[activeAudit.networkId]?.name}
                  </p>
                  <h2 className="font-display mt-1 text-xl font-semibold text-[var(--text-primary)]">
                    {activeAudit.handleOrName}
                  </h2>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
                    {activeAudit.summary}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[var(--text-muted)]">Score indicatif</p>
                  <p className="font-mono-num text-3xl font-semibold text-[var(--text-primary)]">
                    {activeAudit.score}
                    <span className="text-base font-normal text-[var(--text-muted)]">/100</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl bg-[var(--surface-input)] p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#15803d]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Points forts</span>
                  </h3>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[var(--text-primary)]">
                    {activeAudit.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl bg-[var(--surface-input)] p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#b91c1c]">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Points bloquants</span>
                  </h3>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[var(--text-primary)]">
                    {activeAudit.issues.map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-xl bg-[var(--surface-input)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Biographie optimisée recommandée
                  </h3>
                  <ShareActions text={activeAudit.rewrittenBio} compact />
                </div>
                <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                  {activeAudit.rewrittenBio}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Actions rapides (48 h)
                  </h3>
                  <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {activeAudit.quickWins.map((w, i) => (
                      <li key={i}>
                        <span className="font-mono-num mr-1.5 font-semibold text-[var(--text-primary)]">
                          {i + 1}.
                        </span>
                        {w}
                      </li>
                    ))}
                  </ol>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Angles de contenu prioritaires
                  </h3>
                  <ul className="mt-2 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {activeAudit.contentAngles.map((angle, i) => (
                      <li key={i} className="space-y-1">
                        <p>• {angle}</p>
                        <button
                          type="button"
                          onClick={() =>
                            onSendToScripts({
                              topic: angle,
                              networkId: activeAudit.networkId,
                            })
                          }
                          className="ml-2.5 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[var(--accent-brand)] hover:underline"
                        >
                          <Clapperboard className="h-3 w-3" aria-hidden="true" />
                          <span>Transformer en script</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSendToAutopilot({
                        topic: activeAudit.topic || activeAudit.handleOrName,
                        handle: activeAudit.handleOrName,
                        networks: [activeAudit.networkId],
                      })
                    }
                    className="btn-3d inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    <span>Planifier 30 jours</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <ShareActions text={shareText} />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
