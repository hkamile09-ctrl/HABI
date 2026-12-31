import {
  Check,
  Copy,
  Download,
  Film,
  Loader2,
  Mic,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { copyToClipboard, slugifyFilename } from '../lib/format';
import {
  formatTimecode,
  NARRATION_TONES,
  type NarrationToneId,
  type TtsVoiceId,
  VOICE_OPTIONS,
} from '../lib/mediaConstants';

interface VoiceoverTake {
  id: string;
  text: string;
  voice: TtsVoiceId;
  tone: NarrationToneId;
  language: string;
  customStyle: string;
  audioUrl: string;
  createdAt: string;
  sizeBytes: number;
}

interface VoiceoverStudioProps {
  prefill?: {
    text?: string;
    voice?: TtsVoiceId;
    tone?: NarrationToneId;
    nonce: number;
  } | null;
  onSendToVideo?: (topic: string) => void;
}

const LANGUAGE_OPTIONS: { id: string; label: string }[] = [
  { id: 'fr-FR', label: 'Français' },
  { id: 'en-US', label: 'Anglais' },
  { id: 'es-ES', label: 'Espagnol' },
  { id: 'de-DE', label: 'Allemand' },
  { id: 'it-IT', label: 'Italien' },
  { id: 'pt-BR', label: 'Portugais' },
];

const EXAMPLE_SCRIPTS: { label: string; tone: NarrationToneId; text: string }[] = [
  {
    label: 'Accroche TikTok',
    tone: 'dynamique',
    text: 'Tu publies toutes les semaines mais tes vidéos stagnent sous les 200 vues ? Arrête d’expliquer le sujet dès la première seconde. Ouvre plutôt avec une tension claire, montre le résultat avant la méthode, et coupe chaque phrase inutile. Tu vas voir ta rétention changer dès la prochaine vidéo.',
  },
  {
    label: 'Documentaire',
    tone: 'documentaire',
    text: 'Bien avant l’invention de la montre moderne, les navigateurs lisaient la hauteur du soleil pour traverser des océans entiers. Chaque degré comptait. Aujourd’hui encore, nos écrans suivent la même logique discrète : transformer une information complexe en un repère immédiat, calme et lisible.',
  },
  {
    label: 'Tutoriel calme',
    tone: 'educatif',
    text: 'Dans cette courte leçon, nous allons voir trois réglages simples pour obtenir un son propre sans studio. D’abord, placez le micro à vingt centimètres et légèrement sur le côté. Ensuite, éliminez les surfaces dures derrière vous. Enfin, gardez un rythme régulier et laissez une respiration entre deux idées.',
  },
];

const SPEED_OPTIONS = [0.85, 1, 1.15, 1.25] as const;

export function VoiceoverStudio({ prefill, onSendToVideo }: VoiceoverStudioProps) {
  const [text, setText] = useState(
    'Bienvenue dans ce studio voix off. Écrivez ou collez votre texte ici, choisissez une voix naturelle, puis générez un fichier audio prêt pour votre montage vidéo.'
  );
  const [voice, setVoice] = useState<TtsVoiceId>('Charon');
  const [tone, setTone] = useState<NarrationToneId>('educatif');
  const [language, setLanguage] = useState('fr-FR');
  const [customStyle, setCustomStyle] = useState('');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [takes, setTakes] = useState<VoiceoverTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!prefill) return;
    if (prefill.text) setText(prefill.text.slice(0, 4500));
    if (prefill.voice) setVoice(prefill.voice);
    if (prefill.tone) setTone(prefill.tone);
  }, [prefill]);

  useEffect(() => {
    const urls = urlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, activeTakeId]);

  const activeTake = takes.find((t) => t.id === activeTakeId) ?? takes[0] ?? null;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const estimatedSec = Math.max(0, Math.round((wordCount / 135) * 60));

  const handleGenerate = async () => {
    const clean = text.trim();
    if (clean.length < 3) {
      setErrorMsg('Saisissez au moins quelques mots pour générer la voix off.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg('');
    try {
      const resp = await fetch('/api/ai/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          voice,
          tone,
          language,
          customStyle: customStyle.trim(),
        }),
      });

      if (!resp.ok) {
        let msg = 'Impossible de générer la voix off.';
        try {
          const j = (await resp.json()) as { error?: string };
          if (j?.error) msg = j.error;
        } catch {
          // ignore parse error
        }
        throw new Error(msg);
      }

      const blob = await resp.blob();
      if (blob.size < 100) {
        throw new Error('Le fichier audio retourné est vide. Réessayez.');
      }

      const url = URL.createObjectURL(blob);
      urlsRef.current.add(url);

      const newTake: VoiceoverTake = {
        id: `vo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: clean,
        voice,
        tone,
        language,
        customStyle: customStyle.trim(),
        audioUrl: url,
        createdAt: new Date().toISOString(),
        sizeBytes: blob.size,
      };
      setTakes((prev) => [newTake, ...prev]);
      setActiveTakeId(newTake.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Une erreur est survenue pendant la génération audio.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = (take: VoiceoverTake) => {
    const a = document.createElement('a');
    a.href = take.audioUrl;
    a.setAttribute('download', `${slugifyFilename(take.text.slice(0, 36), 'voix-off')}.wav`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDeleteTake = (id: string) => {
    const target = takes.find((t) => t.id === id);
    if (target) {
      URL.revokeObjectURL(target.audioUrl);
      urlsRef.current.delete(target.audioUrl);
    }
    const next = takes.filter((t) => t.id !== id);
    setTakes(next);
    if (activeTakeId === id) {
      setActiveTakeId(next[0]?.id ?? null);
    }
  };

  const handleCopyText = async (take: VoiceoverTake) => {
    const ok = await copyToClipboard(take.text);
    if (ok) {
      setCopiedId(take.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === take.id ? null : prev)), 1500);
    }
  };

  const toneLabel = (id: NarrationToneId) =>
    NARRATION_TONES.find((t) => t.id === id)?.label ?? id;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-[var(--text-primary)]">
            Studio voix off
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-[var(--text-secondary)]">
            Transformez vos scripts en narration réaliste prête à télécharger en WAV ou à intégrer directement dans vos montages vidéo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {EXAMPLE_SCRIPTS.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => {
                setText(ex.text);
                setTone(ex.tone);
                setErrorMsg('');
              }}
              className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[#f4f2eb] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              {ex.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Script editor & controls */}
        <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-white p-5 lg:col-span-7">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="voiceover-script"
                className="text-sm font-medium text-[var(--text-primary)]"
              >
                Texte à lire
              </label>
              <span className="font-mono-num text-xs text-[var(--text-muted)]">
                {wordCount} mots · ~{formatTimecode(estimatedSec)} · {text.length}/4500
              </span>
            </div>
            <textarea
              id="voiceover-script"
              rows={8}
              maxLength={4500}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Écrivez ou collez votre texte ici…"
              className="studio-input w-full resize-y rounded-xl p-4 font-display text-[15.5px] leading-7"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="voiceover-voice"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Voix
              </label>
              <select
                id="voiceover-voice"
                value={voice}
                onChange={(e) => setVoice(e.target.value as TtsVoiceId)}
                className="studio-input w-full cursor-pointer rounded-lg px-3 py-2 text-sm"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} — {v.description}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="voiceover-tone"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Ton
              </label>
              <select
                id="voiceover-tone"
                value={tone}
                onChange={(e) => setTone(e.target.value as NarrationToneId)}
                className="studio-input w-full cursor-pointer rounded-lg px-3 py-2 text-sm"
              >
                {NARRATION_TONES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="voiceover-lang"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Langue
              </label>
              <select
                id="voiceover-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="studio-input w-full cursor-pointer rounded-lg px-3 py-2 text-sm"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="voiceover-style"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Indication de jeu (optionnel)
            </label>
            <input
              id="voiceover-style"
              type="text"
              maxLength={220}
              value={customStyle}
              onChange={(e) => setCustomStyle(e.target.value)}
              placeholder="Ex. : Rythme calme et chaleureux, marque une courte pause avant la dernière phrase"
              className="studio-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-4 py-2.5 text-xs font-medium text-[#b42318]"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={isGenerating || text.trim().length < 3}
              className="flex cursor-pointer items-center gap-2 rounded-xl bg-[#c96442] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#b55736] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Génération en cours…</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Générer la voix off</span>
                </>
              )}
            </button>

            {onSendToVideo && (
              <button
                type="button"
                onClick={() => onSendToVideo(text.trim().slice(0, 360))}
                disabled={text.trim().length < 6}
                className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[#f4f2eb] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[#eae7dc] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Créer la vidéo avec ce script</span>
              </button>
            )}
          </div>
        </section>

        {/* Right: Active audio player & session takes */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-5">
            <h2 className="font-display text-lg font-medium text-[var(--text-primary)]">
              Écoute & export
            </h2>

            {!activeTake ? (
              <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[#faf9f5] px-5 py-10 text-center">
                <Mic className="mx-auto h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                  Aucun audio généré
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Lancez une première prise à gauche pour l’écouter et la télécharger au format WAV.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span>
                    Voix {activeTake.voice} · {toneLabel(activeTake.tone)} · {activeTake.language}
                  </span>
                  <span className="font-mono-num">
                    {Math.max(1, Math.round(activeTake.sizeBytes / 1024))} Ko
                  </span>
                </div>

                <audio
                  ref={audioRef}
                  controls
                  src={activeTake.audioUrl}
                  className="w-full"
                  onPlay={() => {
                    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f2eb] p-1">
                    {SPEED_OPTIONS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setPlaybackRate(sp)}
                        className={`cursor-pointer rounded-md px-2 py-1 font-mono-num text-[11px] font-medium transition-colors ${
                          playbackRate === sp
                            ? 'bg-white text-[var(--text-primary)] shadow-sm'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyText(activeTake)}
                      className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[#f4f2eb]"
                    >
                      {copiedId === activeTake.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#16a34a]" aria-hidden="true" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Texte</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownload(activeTake)}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#141413] px-3 py-1.5 text-xs font-medium text-[#faf9f5] transition-colors hover:bg-[#2c2b28]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Télécharger WAV</span>
                    </button>
                  </div>
                </div>

                <p className="max-h-28 overflow-y-auto rounded-lg bg-[#faf9f5] p-3 font-display text-sm leading-6 text-[var(--text-secondary)]">
                  {activeTake.text}
                </p>
              </div>
            )}
          </div>

          {takes.length > 0 && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4">
              <p className="mb-2.5 text-xs font-medium text-[var(--text-muted)]">
                Prises de cette session ({takes.length})
              </p>
              <div className="space-y-1.5">
                {takes.map((t) => {
                  const isActive = activeTake?.id === t.id;
                  return (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                        isActive
                          ? 'border-[#c96442] bg-[#f8f1ec]'
                          : 'border-[var(--border-subtle)] bg-[#faf9f5] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveTakeId(t.id)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {t.text.slice(0, 64)}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t.voice} · {toneLabel(t.tone)} · {t.language}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(t)}
                        aria-label="Télécharger cette prise"
                        className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-primary)]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTake(t.id)}
                        aria-label="Supprimer cette prise"
                        className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-black/5 hover:text-[#b42318]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
