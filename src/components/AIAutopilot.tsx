import { Check, Clapperboard, Copy, Download, Loader2, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  OBJECTIVE_OPTIONS,
  SOCIAL_NETWORK_MAP,
  SOCIAL_NETWORKS,
  type CampaignObjective,
  type NetworkId,
} from '../data/networks';
import {
  copyToClipboard,
  downloadTextFile,
  escapeCsvCell,
  formatShortDateFr,
} from '../lib/format';
import { ShareActions } from './ShareActions';
import { StudioSkeleton } from './StudioSkeleton';

export interface AutopilotAllocation {
  networkId: NetworkId;
  sharePercent: number;
  boostWeight: number;
  bestWindow: string;
  audienceTarget: string;
}

export interface AutopilotCalendarItem {
  day: string;
  time: string;
  networkId: NetworkId;
  format: string;
  hook: string;
  script: string;
  cta: string;
  hashtags: string;
}

export interface AutopilotPlan {
  id: string;
  createdAt: string;
  topic: string;
  handle: string;
  durationDays?: 14 | 30;
  objective: CampaignObjective;
  title: string;
  positioning: string;
  optimizedBio: string;
  pinnedComment: string;
  recommendedIntensity: number;
  allocations: AutopilotAllocation[];
  calendar: AutopilotCalendarItem[];
  engagementRoutines: Array<{
    timing: string;
    task: string;
    whyRealGrowth: string;
  }>;
  completedIndices: number[];
}

interface AIAutopilotProps {
  selectedCampaignIds: NetworkId[];
  onToggleCampaignNetwork: (id: NetworkId) => void;
  objective: CampaignObjective;
  onChangeObjective: (obj: CampaignObjective) => void;
  activePlan: AutopilotPlan | null;
  savedPlans: AutopilotPlan[];
  prefill: { topic: string; handle: string; nonce?: number } | null;
  onSaveAndApply: (plan: AutopilotPlan) => void;
  onSelectPlan: (plan: AutopilotPlan) => void;
  onToggleCalendarDone: (planId: string, idx: number) => void;
  onDeletePlan: (planId: string) => void;
  onSendToScripts: (payload: { topic: string; networkId?: NetworkId }) => void;
}

type AutopilotTab = 'calendrier' | 'routage' | 'conversion';
type StatusFilter = 'all' | 'pending' | 'done';

export function AIAutopilot({
  selectedCampaignIds,
  onToggleCampaignNetwork,
  objective,
  onChangeObjective,
  activePlan,
  savedPlans,
  prefill,
  onSaveAndApply,
  onSelectPlan,
  onToggleCalendarDone,
  onDeletePlan,
  onSendToScripts,
}: AIAutopilotProps) {
  const [topic, setTopic] = useState(activePlan?.topic ?? '');
  const [handle, setHandle] = useState(activePlan?.handle ?? '');
  const [durationDays, setDurationDays] = useState<14 | 30>(30);
  const [networkFilter, setNetworkFilter] = useState<NetworkId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState<AutopilotTab>('calendrier');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (prefill) {
      setTopic(prefill.topic);
      setHandle(prefill.handle);
    }
  }, [prefill]);

  useEffect(() => {
    setNetworkFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  }, [activePlan?.id]);

  const handleLaunch = async (e: FormEvent) => {
    e.preventDefault();
    if (topic.trim().length < 5) {
      setErrorMsg('Décrivez votre chaîne, compte ou activité.');
      return;
    }
    if (selectedCampaignIds.length === 0) {
      setErrorMsg('Sélectionnez au moins un réseau social.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai/autopilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          handle: handle.trim(),
          objective,
          durationDays,
          networks: selectedCampaignIds,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Impossible de générer le plan.');
      }

      const plan: AutopilotPlan = {
        id: `${Date.now()}`,
        createdAt: new Date().toISOString(),
        topic: topic.trim(),
        handle: handle.trim(),
        durationDays: data.durationDays === 14 ? 14 : 30,
        objective,
        title: data.title,
        positioning: data.positioning,
        optimizedBio: data.optimizedBio,
        pinnedComment: data.pinnedComment,
        recommendedIntensity: data.recommendedIntensity,
        allocations: data.allocations,
        calendar: data.calendar,
        engagementRoutines: data.engagementRoutines,
        completedIndices: [],
      };

      setNetworkFilter('all');
      onSaveAndApply(plan);
      setActiveTab('calendrier');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Une erreur est survenue lors de la connexion au moteur IA.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setCopiedKey(key);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleExportCsv = () => {
    if (!activePlan) return;
    const header = [
      'Jour',
      'Heure',
      'Réseau',
      'Format',
      'Accroche',
      'Script',
      'Appel à l’action',
      'Hashtags',
      'Statut',
    ]
      .map(escapeCsvCell)
      .join(',');

    const rows = activePlan.calendar.map((item, idx) => {
      const netName = SOCIAL_NETWORK_MAP[item.networkId]?.name ?? item.networkId;
      const done = activePlan.completedIndices.includes(idx) ? 'Publié' : 'À publier';
      return [
        item.day,
        item.time,
        netName,
        item.format,
        item.hook,
        item.script,
        item.cta,
        item.hashtags,
        done,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csv = '\uFEFF' + [header, ...rows].join('\n');
    downloadTextFile(
      `crescendo-calendrier-${activePlan.durationDays ?? 30}j.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  };

  const getNetMeta = (id: NetworkId) => SOCIAL_NETWORK_MAP[id] ?? SOCIAL_NETWORKS[0];

  const networkCounts = useMemo(() => {
    const counts = new Map<NetworkId, number>();
    for (const item of activePlan?.calendar ?? []) {
      counts.set(item.networkId, (counts.get(item.networkId) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [activePlan?.calendar]);

  const filteredCalendar = useMemo(() => {
    if (!activePlan) return [];
    const q = searchQuery.trim().toLowerCase();
    return activePlan.calendar
      .map((item, idx) => ({ item, idx }))
      .filter(({ item, idx }) => {
        if (networkFilter !== 'all' && item.networkId !== networkFilter) return false;
        const done = activePlan.completedIndices.includes(idx);
        if (statusFilter === 'pending' && done) return false;
        if (statusFilter === 'done' && !done) return false;
        if (q) {
          const hay = `${item.day} ${item.format} ${item.hook} ${item.script} ${item.hashtags}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [activePlan, networkFilter, searchQuery, statusFilter]);

  const completedCount = activePlan?.completedIndices.length ?? 0;
  const totalItems = activePlan?.calendar.length ?? 0;
  const progressPct = totalItems > 0 ? Math.round((completedCount / totalItems) * 100) : 0;

  return (
    <section className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance text-[var(--text-primary)] lg:text-4xl">
          Pilote 30 jours
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Un calendrier sur 14 ou 30 jours filtrable par réseau, avec scripts complets,
          répartition du trafic et partage direct vers WhatsApp, X et LinkedIn.
        </p>
      </div>

      <form
        onSubmit={handleLaunch}
        className="card-3d space-y-5 rounded-2xl p-6"
        noValidate
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <label
              htmlFor="autopilot-topic"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Chaîne ou projet
            </label>
            <input
              id="autopilot-topic"
              type="text"
              maxLength={300}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ex. Cuisine rapide et économique pour étudiants"
              className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="autopilot-handle"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Identifiant @
            </label>
            <input
              id="autopilot-handle"
              type="text"
              maxLength={120}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@votrecompte"
              className="studio-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex items-end lg:col-span-3">
            <button
              type="submit"
              disabled={loading}
              className="btn-3d flex h-[42px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{loading ? 'Planification...' : 'Générer le plan'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {SOCIAL_NETWORKS.map((net) => {
              const active = selectedCampaignIds.includes(net.id);
              return (
                <button
                  key={net.id}
                  type="button"
                  onClick={() => onToggleCampaignNetwork(net.id)}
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

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-1">
              {([14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setDurationDays(days)}
                  className={`font-mono-num cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    durationDays === days
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {days} jours
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-1">
              {(Object.keys(OBJECTIVE_OPTIONS) as CampaignObjective[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeObjective(key)}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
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
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-[var(--danger)]">
            {errorMsg}
          </p>
        )}
      </form>

      {savedPlans.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <span>Historique :</span>
          {savedPlans.slice(0, 5).map((p) => (
            <div
              key={p.id}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 ${
                activePlan?.id === p.id
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-secondary)]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPlan(p)}
                className="max-w-[180px] cursor-pointer truncate hover:text-[var(--text-primary)]"
              >
                {p.topic}
              </button>
              <button
                type="button"
                onClick={() => onDeletePlan(p.id)}
                aria-label={`Supprimer ${p.topic}`}
                className="cursor-pointer p-0.5 text-[var(--text-muted)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <StudioSkeleton rows={5} title="Génération du calendrier en cours" />
      ) : activePlan && (
        <div className="card-3d rounded-2xl p-6 lg:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 md:flex-row md:items-start">
            <div>
              <p className="text-xs text-[var(--text-muted)]">
                {OBJECTIVE_OPTIONS[activePlan.objective].label} ·{' '}
                {formatShortDateFr(activePlan.createdAt)}
              </p>
              <h2 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {activePlan.title}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                {activePlan.positioning}
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Exporter CSV</span>
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div
              className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-1"
              role="tablist"
            >
              {[
                { id: 'calendrier' as const, label: `Calendrier (${totalItems})` },
                { id: 'routage' as const, label: 'Répartition & Ciblage' },
                { id: 'conversion' as const, label: 'Conversion' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeTab === tab.id
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="font-mono-num">
                {completedCount}/{totalItems} publiés ({progressPct} %)
              </span>
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--accent-soft)]">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {activeTab === 'calendrier' && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div className="relative flex-1 md:max-w-xs">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher un post, hook, hashtag…"
                    className="studio-input w-full rounded-lg py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-input)] p-0.5">
                  {([
                    { id: 'all' as const, label: 'Tous' },
                    { id: 'pending' as const, label: 'À publier' },
                    { id: 'done' as const, label: 'Publiés' },
                  ]).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        statusFilter === st.id
                          ? 'bg-white text-[var(--text-primary)] shadow-sm'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setNetworkFilter('all')}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    networkFilter === 'all'
                      ? 'border-[var(--accent-border)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  Tous ({activePlan.calendar.length})
                </button>
                {networkCounts.map(([netId, count]) => {
                  const meta = getNetMeta(netId);
                  const active = networkFilter === netId;
                  return (
                    <button
                      key={netId}
                      type="button"
                      onClick={() => setNetworkFilter(netId)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {meta.name} ({count})
                    </button>
                  );
                })}
              </div>

              {filteredCalendar.length === 0 ? (
                <div className="rounded-xl bg-[var(--surface-input)] p-6 text-center text-xs text-[var(--text-muted)]">
                  Aucune publication ne correspond à ces filtres.
                </div>
              ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {filteredCalendar.map(({ item, idx }) => {
                    const meta = getNetMeta(item.networkId);
                    const isDone = activePlan.completedIndices.includes(idx);
                    const copyText = `${item.hook}\n\n${item.script}\n\n${item.cta}\n\n${item.hashtags}`;
                    return (
                      <article key={idx} className={`py-5 first:pt-2 ${isDone ? 'opacity-60' : ''}`}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => onToggleCalendarDone(activePlan.id, idx)}
                              aria-label={isDone ? 'Marquer à publier' : 'Marquer publié'}
                              className={`flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors ${
                                isDone
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                                  : 'border-[var(--border-strong)] hover:border-[var(--accent)]'
                              }`}
                            >
                              {isDone && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                            </button>
                            <span className="font-mono-num text-xs font-medium text-[var(--text-primary)]">
                              {item.day} · {item.time}
                            </span>
                            <span className="text-xs text-[var(--text-muted)]">
                              <span style={{ color: meta.accentHex }}>{meta.name}</span>
                              {' · '}
                              {item.format}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onSendToScripts({
                                  topic: `${item.hook} — ${item.script.slice(0, 140)}`,
                                  networkId: item.networkId,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--accent-brand)] hover:border-[var(--accent-brand)]"
                            >
                              <Clapperboard className="h-3 w-3" aria-hidden="true" />
                              <span>Script vidéo</span>
                            </button>
                            <ShareActions text={copyText} />
                          </div>
                        </div>

                        <p
                          className={`mt-3 text-sm font-semibold text-[var(--text-primary)] ${
                            isDone ? 'line-through' : ''
                          }`}
                        >
                          « {item.hook} »
                        </p>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
                          {item.script}
                        </p>
                        <p className="mt-2 text-xs text-[var(--text-primary)]">
                          Appel à l’action : {item.cta}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">{item.hashtags}</p>
                      </article>
                    );
                  })}
              </div>
              )}
            </div>
          )}

          {activeTab === 'routage' && (
            <div className="mt-6 space-y-5">
              {activePlan.allocations
                .slice()
                .sort((a, b) => b.sharePercent - a.sharePercent)
                .map((alloc) => {
                  const meta = getNetMeta(alloc.networkId);
                  return (
                    <div
                      key={alloc.networkId}
                      className="space-y-2 border-b border-[var(--border-subtle)] pb-5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: meta.accentHex }}
                            aria-hidden="true"
                          />
                          <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                            {meta.name}
                          </span>
                          <span className="text-[var(--text-muted)]">{alloc.bestWindow}</span>
                        </div>
                        <span className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">
                          {alloc.sharePercent} %
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--accent-soft)]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${alloc.sharePercent}%`,
                            backgroundColor: meta.accentHex,
                          }}
                        />
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        Audience ciblée : {alloc.audienceTarget}
                      </p>
                    </div>
                  );
                })}
            </div>
          )}

          {activeTab === 'conversion' && (
            <div className="mt-6 space-y-7">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xs font-semibold text-[var(--accent)]">Bio optimisée</h3>
                    <button
                      type="button"
                      onClick={() => handleCopy(activePlan.optimizedBio, 'bio')}
                      className="flex cursor-pointer items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent)]"
                    >
                      {copiedKey === 'bio' ? (
                        <span className="text-[var(--accent)]">Copié</span>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                    {activePlan.optimizedBio}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xs font-semibold text-[var(--accent)]">Commentaire épinglé</h3>
                    <button
                      type="button"
                      onClick={() => handleCopy(activePlan.pinnedComment, 'pin')}
                      className="flex cursor-pointer items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent)]"
                    >
                      {copiedKey === 'pin' ? (
                        <span className="text-[var(--accent)]">Copié</span>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-primary)]">
                    {activePlan.pinnedComment}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="font-display mb-4 text-base font-semibold text-[var(--text-primary)]">
                  Routines d’interactions réelles (10 min / jour)
                </h3>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {activePlan.engagementRoutines.map((r, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 py-3.5 first:pt-0 sm:grid-cols-12"
                    >
                      <span className="font-mono-num text-xs font-medium text-[var(--accent)] sm:col-span-3">
                        {r.timing}
                      </span>
                      <div className="sm:col-span-9">
                        <p className="text-sm text-[var(--text-primary)]">{r.task}</p>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {r.whyRealGrowth}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
