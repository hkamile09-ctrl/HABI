import {
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Trash2,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { downloadTextFile, slugifyFilename } from '../lib/format';
import type { ChannelTone } from './ChannelCreatorStudio';
import { ShareActions } from './ShareActions';
import { StudioSkeleton } from './StudioSkeleton';

export type ShortVideoNetwork = 'instagram' | 'tiktok' | 'youtube';

export interface ScriptBeat {
  timecode: string;
  voiceover: string;
  onScreenText: string;
  visualCue: string;
}

export interface VideoScript {
  id: string;
  createdAt: string;
  topic: string;
  networkId: ShortVideoNetwork;
  durationSec: 15 | 30 | 60;
  tone: ChannelTone;
  title: string;
  hook: string;
  beats: ScriptBeat[];
  cta: string;
  caption: string;
  hashtags: string;
  filmingTips: string[];
}

interface ShortScriptStudioProps {
  activeScript: VideoScript | null;
  savedScripts: VideoScript[];
  prefill: { topic: string; networkId: ShortVideoNetwork; nonce: number } | null;
  onSaveScript: (script: VideoScript) => void;
  onSelectScript: (id: string) => void;
  onDeleteScript: (id: string) => void;
}

const FORMAT_OPTIONS: { id: ShortVideoNetwork; label: string }[] = [
  { id: 'tiktok', label: 'TikTok' },
  { id: 'instagram', label: 'Reel Instagram' },
  { id: 'youtube', label: 'YouTube Short' },
];

const DURATIONS: (15 | 30 | 60)[] = [15, 30, 60];

const TONES: { id: ChannelTone; label: string }[] = [
  { id: 'dynamique', label: 'Dynamique' },
  { id: 'educatif', label: 'Éducatif' },
  { id: 'professionnel', label: 'Professionnel' },
  { id: 'premium', label: 'Premium' },
];

const SCRIPT_PRESETS = [
  {
    label: '3 erreurs débutant',
    topic: '3 erreurs qui empêchent une nouvelle chaîne d’obtenir ses 1 000 premiers abonnés',
  },
  {
    label: 'Astuce express',
    topic: 'Comment doubler le taux de lecture sur vos vidéos grâce aux 2 premières secondes',
  },
];

export function ShortScriptStudio({
  activeScript,
  savedScripts,
  prefill,
  onSaveScript,
  onSelectScript,
  onDeleteScript,
}: ShortScriptStudioProps) {
  const [networkId, setNetworkId] = useState<ShortVideoNetwork>('tiktok');
  const [durationSec, setDurationSec] = useState<15 | 30 | 60>(30);
  const [tone, setTone] = useState<ChannelTone>('dynamique');
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Teleprompter state
  const [prompterMode, setPrompterMode] = useState(false);
  const [prompterPlaying, setPrompterPlaying] = useState(false);
  const [prompterSpeed, setPrompterSpeed] = useState<1 | 2 | 3>(2);
  const prompterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefill) {
      setTopic(prefill.topic);
      setNetworkId(prefill.networkId);
    }
  }, [prefill]);

  useEffect(() => {
    setPrompterMode(false);
    setPrompterPlaying(false);
  }, [activeScript?.id]);

  useEffect(() => {
    if (!prompterMode || !prompterPlaying) return;
    const container = prompterRef.current;
    if (!container) return;

    const pxPerTick = prompterSpeed === 1 ? 0.55 : prompterSpeed === 2 ? 1.05 : 1.75;
    let rafId = 0;
    const tick = () => {
      if (!container) return;
      if (container.scrollTop + container.clientHeight >= container.scrollHeight - 2) {
        setPrompterPlaying(false);
        return;
      }
      container.scrollTop += pxPerTick;
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [prompterMode, prompterPlaying, prompterSpeed]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (topic.trim().length < 5) {
      setErrorMsg('Précisez le sujet de la vidéo courte à rédiger.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai/short-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          networkId,
          durationSec,
          tone,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Impossible de générer ce script.');
      }

      const script: VideoScript = {
        id: `script-${Date.now()}`,
        createdAt: new Date().toISOString(),
        topic: topic.trim(),
        networkId,
        durationSec,
        tone,
        title: data.title,
        hook: data.hook,
        beats: data.beats ?? [],
        cta: data.cta,
        caption: data.caption,
        hashtags: data.hashtags,
        filmingTips: data.filmingTips ?? [],
      };
      onSaveScript(script);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la création du script.'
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

  const fullScriptText = useMemo(
    () =>
      activeScript
        ? [
            `${activeScript.title} (${activeScript.durationSec}s)`,
            `Hook : ${activeScript.hook}`,
            '',
            ...activeScript.beats.map(
              (b) => `[${b.timecode}] ${b.voiceover} (Écran : ${b.onScreenText})`
            ),
            '',
            `CTA : ${activeScript.cta}`,
            '',
            activeScript.caption,
            activeScript.hashtags,
          ].join('\n')
        : '',
    [activeScript]
  );

  const handleExportTxt = () => {
    if (!activeScript) return;
    downloadTextFile(
      `script-${slugifyFilename(activeScript.title, 'video')}.txt`,
      fullScriptText,
      'text/plain;charset=utf-8;'
    );
  };

  const handleResetPrompter = () => {
    setPrompterPlaying(false);
    if (prompterRef.current) prompterRef.current.scrollTop = 0;
  };

  return (
    <section className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance text-[var(--text-primary)]">
          Scripts vidéo courts
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Générez des scripts minutés pour Reels, Shorts et TikTok, puis passez en mode
          téléprompteur pour enregistrer directement face caméra.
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
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNetworkId(opt.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    networkId === opt.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Durée
            </label>
            <div className="grid grid-cols-3 gap-2">
              {DURATIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setDurationSec(sec)}
                  className={`font-mono-num cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    durationSec === sec
                      ? 'border-[var(--accent-border)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {sec} s
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Ton
            </label>
            <div className="grid grid-cols-2 gap-2">
              {TONES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTone(t.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    tone === t.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label
                htmlFor="script-topic"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Sujet de la vidéo
              </label>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {topic.length}/300
              </span>
            </div>
            <textarea
              id="script-topic"
              rows={3}
              maxLength={300}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={handleKeySubmit}
              placeholder="Ex. 3 erreurs qui empêchent une nouvelle chaîne YouTube d’obtenir ses 1 000 premiers abonnés"
              className="studio-input w-full resize-none rounded-xl px-3.5 py-2.5 text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SCRIPT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setTopic(p.topic)}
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
            <span>{loading ? 'Écriture du script…' : 'Générer le script vidéo'}</span>
          </button>

          {savedScripts.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <p className="mb-2 text-xs font-medium text-[var(--text-muted)]">
                Scripts sauvegardés ({savedScripts.length})
              </p>
              <div className="space-y-1.5">
                {savedScripts.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      activeScript?.id === item.id
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectScript(item.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      <span className="font-mono-num shrink-0 text-[var(--text-muted)]">
                        {item.durationSec}s
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteScript(item.id)}
                      aria-label="Supprimer ce script"
                      className="cursor-pointer text-[var(--text-muted)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>

        <div className="xl:col-span-7">
          {loading ? (
            <StudioSkeleton rows={4} title="Rédaction du script en cours" />
          ) : !activeScript ? (
            <div className="card-3d flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl p-8 text-center">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Aucun script généré
              </h2>
              <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
                Choisissez votre format (TikTok, Reel ou Short), la durée et le sujet pour obtenir
                un découpage prêt à tourner.
              </p>
            </div>
          ) : (
            <div className="card-3d space-y-6 rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    {FORMAT_OPTIONS.find((f) => f.id === activeScript.networkId)?.label} ·{' '}
                    <span className="font-mono-num">{activeScript.durationSec} s</span>
                  </p>
                  <h2 className="font-display mt-1 text-xl font-semibold text-[var(--text-primary)]">
                    {activeScript.title}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPrompterMode((prev) => !prev);
                      setPrompterPlaying(false);
                    }}
                    className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      prompterMode
                        ? 'border-[var(--accent-border)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <ScrollText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{prompterMode ? 'Vue script' : 'Téléprompteur'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportTxt}
                    className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>TXT</span>
                  </button>
                </div>
              </div>

              {prompterMode ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-input)] px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPrompterPlaying((p) => !p)}
                        className="btn-3d inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                      >
                        {prompterPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Défiler</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleResetPrompter}
                        aria-label="Revenir au début"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Début</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 rounded-lg bg-white p-0.5 border border-[var(--border-subtle)]">
                      {([1, 2, 3] as const).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPrompterSpeed(spd)}
                          className={`font-mono-num cursor-pointer rounded-md px-2 py-1 text-xs font-medium ${
                            prompterSpeed === spd
                              ? 'bg-[var(--accent)] text-white'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {spd === 1 ? 'Lent' : spd === 2 ? 'Moyen' : 'Rapide'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    ref={prompterRef}
                    className="max-h-[420px] space-y-6 overflow-y-auto rounded-2xl bg-[#0f172a] p-8 text-white"
                  >
                    <p className="text-xl font-semibold leading-relaxed text-[#e2e8f0]">
                      {activeScript.hook}
                    </p>
                    {activeScript.beats.map((beat, idx) => (
                      <div key={idx} className="space-y-1">
                        <p className="font-mono-num text-xs text-[#94a3b8]">{beat.timecode}</p>
                        <p className="text-2xl font-medium leading-snug">{beat.voiceover}</p>
                      </div>
                    ))}
                    <p className="border-t border-white/15 pt-6 text-xl font-semibold leading-relaxed text-[#93c5fd]">
                      {activeScript.cta}
                    </p>
                    <div className="h-32" aria-hidden="true" />
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-[var(--surface-input)] p-4">
                    <p className="text-xs font-semibold text-[var(--text-muted)]">
                      Accroche (0–2 s)
                    </p>
                    <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                      « {activeScript.hook} »
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                          <th className="py-2 pr-3 font-medium">Temps</th>
                          <th className="py-2 pr-3 font-medium">Voix-off / Face caméra</th>
                          <th className="py-2 pr-3 font-medium">Texte écran</th>
                          <th className="py-2 font-medium">Cadrage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {activeScript.beats.map((beat, idx) => (
                          <tr key={idx} className="align-top">
                            <td className="font-mono-num py-3 pr-3 font-semibold whitespace-nowrap text-[var(--text-primary)]">
                              {beat.timecode}
                            </td>
                            <td className="py-3 pr-3 leading-relaxed text-[var(--text-primary)]">
                              {beat.voiceover}
                            </td>
                            <td className="py-3 pr-3 font-medium text-[var(--text-secondary)]">
                              {beat.onScreenText}
                            </td>
                            <td className="py-3 text-[var(--text-muted)]">{beat.visualCue}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-xl bg-[var(--surface-input)] p-4">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Légende & hashtags
                      </p>
                      <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[var(--text-secondary)]">
                        {activeScript.caption}
                      </p>
                      <p className="mt-2 font-mono-num text-xs text-[var(--text-primary)]">
                        {activeScript.hashtags}
                      </p>
                    </div>

                    <div className="rounded-xl bg-[var(--surface-input)] p-4">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Conseils de tournage
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {activeScript.filmingTips.map((tip, i) => (
                          <li key={i}>• {tip}</li>
                        ))}
                      </ul>
                      <p className="mt-3 border-t border-[var(--border-subtle)] pt-2 text-xs text-[var(--text-primary)]">
                        <span className="font-semibold">CTA :</span> {activeScript.cta}
                      </p>
                    </div>
                  </div>
                </>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                <span className="text-xs text-[var(--text-muted)]">Partager le script</span>
                <ShareActions text={fullScriptText} />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
