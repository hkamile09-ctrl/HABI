import { Loader2 } from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  OBJECTIVE_OPTIONS,
  SOCIAL_NETWORKS,
  type CampaignObjective,
  type NetworkId,
} from '../data/networks';
import { ShareActions } from './ShareActions';
import { StudioSkeleton } from './StudioSkeleton';

interface OptimizedVariant {
  tone: string;
  text: string;
  whyItWorks: string;
}

interface OptimizeResult {
  variants: OptimizedVariant[];
  improvements: string[];
  bestWindow: string;
  tags: string[];
}

export function AIPostOptimizer() {
  const [networkId, setNetworkId] = useState<NetworkId>('instagram');
  const [objective, setObjective] = useState<CampaignObjective>('engagement');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<OptimizeResult | null>(null);

  const handleOptimize = async (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim().length < 10) {
      setErrorMsg('Saisissez au moins une phrase de brouillon à optimiser.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai/optimize-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draft: draft.trim(),
          networkId,
          objective,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Impossible d’optimiser cette publication.');
      }
      setResult(data as OptimizeResult);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Une erreur est survenue lors de l’optimisation IA.'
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

  return (
    <section className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance text-[var(--text-primary)] lg:text-4xl">
          Optimiseur de publications
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Collez un brouillon pour obtenir trois variantes prêtes à diffuser selon la plateforme
          et l’objectif ciblé.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleOptimize}
          className="card-3d space-y-5 rounded-2xl p-6 xl:col-span-5"
          noValidate
        >
          <div>
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              Plateforme cible
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SOCIAL_NETWORKS.map((net) => {
                const active = networkId === net.id;
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => setNetworkId(net.id)}
                    className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: net.accentHex }}
                      aria-hidden="true"
                    />
                    <span>{net.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Objectif</p>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-1">
              {(Object.keys(OBJECTIVE_OPTIONS) as CampaignObjective[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setObjective(key)}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                    objective === key
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {OBJECTIVE_OPTIONS[key].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label
                htmlFor="post-draft"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Brouillon ou idée de post
              </label>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {draft.length}/1200
              </span>
            </div>
            <textarea
              id="post-draft"
              rows={5}
              maxLength={1200}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeySubmit}
              placeholder="Ex. Nouvelle vidéo où j’explique comment économiser 200 € par mois sans se priver..."
              className="studio-input w-full resize-none rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-[var(--danger)]">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-3d flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{loading ? 'Réécriture...' : 'Optimiser'}</span>
          </button>
        </form>

        <div className="xl:col-span-7">
          {loading ? (
            <StudioSkeleton rows={3} title="Optimisation en cours" />
          ) : !result ? (
            <div className="card-3d flex h-full min-h-[280px] flex-col justify-center rounded-2xl p-8">
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Trois variantes calibrées pour l’engagement
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
                Chaque proposition améliore l’accroche, la lisibilité et l’appel à l’action sans
                dénaturer votre ton.
              </p>
            </div>
          ) : (
            <div className="card-3d space-y-6 rounded-2xl p-6 lg:p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
                <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  Variantes optimisées
                </h2>
                <span className="text-xs text-[var(--text-muted)]">
                  Créneau conseillé : {result.bestWindow}
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {result.variants.map((variant, idx) => (
                  <div key={idx} className="py-4 first:pt-0">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-[var(--accent)]">
                        {variant.tone}
                      </span>
                      <ShareActions text={variant.text} />
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                      {variant.text}
                    </p>
                    <p className="mt-2 text-xs text-[var(--text-muted)]">{variant.whyItWorks}</p>
                  </div>
                ))}
              </div>

              {result.improvements.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-4">
                  <p className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
                    Améliorations appliquées
                  </p>
                  <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                    {result.improvements.map((imp, idx) => (
                      <li key={idx}>· {imp}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.tags.length > 0 && (
                <p className="border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)]">
                  Tags : <span className="text-[var(--text-secondary)]">{result.tags.join(' · ')}</span>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
