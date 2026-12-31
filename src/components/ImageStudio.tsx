import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { copyToClipboard, slugifyFilename } from '../lib/format';
import {
  type AspectRatioOption,
  type ImageQuality,
  type ImageResolution,
  VISUAL_STYLES,
  type VisualStyleId,
} from '../lib/mediaConstants';

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  aspectRatio: AspectRatioOption;
  style: VisualStyleId;
  quality: ImageQuality;
  imageSize: ImageResolution;
  imageDataUrl: string;
  createdAt: string;
}

interface ImageStudioProps {
  onSendImageToVideo: (item: { prompt: string; imageDataUrl: string; aspectRatio: AspectRatioOption }) => void;
}

const ASPECT_OPTIONS: { id: AspectRatioOption; label: string }[] = [
  { id: '16:9', label: '16:9 Paysage' },
  { id: '9:16', label: '9:16 Vertical' },
  { id: '1:1', label: '1:1 Carré' },
  { id: '4:3', label: '4:3 Photo' },
  { id: '3:4', label: '3:4 Portrait' },
  { id: '21:9', label: '21:9 Cinéma' },
];

const PROMPT_PRESETS = [
  'Barista versant un latte art dans un café parisien au lever du soleil, rayons de lumière dorés',
  'Chercheuse en laboratoire observant une plante bioluminescente, éclairage cinématographique réaliste',
  'Vue aérienne réaliste d’une ville africaine moderne au crépuscule, architecture verre et verdure',
  'Bureau minimaliste en bois clair avec ordinateur portable, tasse de café et lumière de fenêtre',
];

export function ImageStudio({ onSendImageToVideo }: ImageStudioProps) {
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('16:9');
  const [style, setStyle] = useState<VisualStyleId>('photorealistic');
  const [quality, setQuality] = useState<ImageQuality>('ultra');
  const [imageSize, setImageSize] = useState<ImageResolution>('2K');
  const [enhanceRealism, setEnhanceRealism] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [gallery, setGallery] = useState<GeneratedImageItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copiedTimerRef = useRef<number | null>(null);
  const activeImage = gallery.find((item) => item.id === activeId) ?? gallery[0] ?? null;

  const handleGenerate = async () => {
    const clean = prompt.trim();
    if (clean.length < 4 || generating) return;
    setGenerating(true);
    setErrorMsg('');

    try {
      const response = await fetch('/api/ai/realistic-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          aspectRatio,
          style,
          quality,
          imageSize,
          enhanceRealism,
        }),
      });
      const data = (await response.json()) as {
        imageDataUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.imageDataUrl) {
        throw new Error(data.error || 'Impossible de générer cette image.');
      }

      const item: GeneratedImageItem = {
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        prompt: clean,
        aspectRatio,
        style,
        quality,
        imageSize,
        imageDataUrl: data.imageDataUrl,
        createdAt: new Date().toISOString(),
      };
      setGallery((prev) => [item, ...prev].slice(0, 20));
      setActiveId(item.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la création de l’image.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleGenerate();
    }
  };

  const handleCopyPrompt = async (item: GeneratedImageItem) => {
    const ok = await copyToClipboard(item.prompt);
    if (!ok) return;
    setCopiedId(item.id);
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedId(null), 1600);
  };

  const handleDownload = (item: GeneratedImageItem) => {
    const link = document.createElement('a');
    link.href = item.imageDataUrl;
    link.download = `${slugifyFilename(item.prompt, 'crescendo-image')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDelete = (id: string) => {
    setGallery((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (activeId === id) setActiveId(next[0]?.id ?? null);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Studio d’images réalistes
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Générez des visuels photoréalistes haute définition prêts pour vos miniatures, publications ou vidéos explicatives.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
        {/* Controls */}
        <section className="card-3d h-fit space-y-5 rounded-2xl p-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="realistic-image-prompt"
                className="text-xs font-semibold text-[var(--text-primary)]"
              >
                Description de la scène
              </label>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {prompt.length}/1000
              </span>
            </div>
            <textarea
              id="realistic-image-prompt"
              rows={4}
              maxLength={1000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Décrivez précisément le sujet, l’ambiance, l’éclairage, le décor…"
              className="studio-input w-full resize-none rounded-xl px-3.5 py-2.5 text-sm leading-relaxed"
            />
            <div className="flex flex-wrap gap-1.5">
              {PROMPT_PRESETS.slice(0, 2).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPrompt(preset)}
                  className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-left text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  {preset.slice(0, 42)}…
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="img-style" className="text-xs font-medium text-[var(--text-secondary)]">
                Style visuel
              </label>
              <select
                id="img-style"
                value={style}
                onChange={(e) => setStyle(e.target.value as VisualStyleId)}
                className="studio-input w-full rounded-xl px-3 py-2 text-xs font-medium"
              >
                {VISUAL_STYLES.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="img-aspect" className="text-xs font-medium text-[var(--text-secondary)]">
                Format
              </label>
              <select
                id="img-aspect"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioOption)}
                className="studio-input w-full rounded-xl px-3 py-2 text-xs font-medium"
              >
                {ASPECT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Qualité & résolution</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setQuality('ultra')}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                  quality === 'ultra'
                    ? 'border-[#0d0d0d] bg-[#0d0d0d] text-white'
                    : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <p className="font-semibold">Ultra-réaliste</p>
                <p className={quality === 'ultra' ? 'text-[10.5px] text-white/75' : 'text-[10.5px] text-[var(--text-muted)]'}>
                  Nano Banana 3
                </p>
              </button>
              <button
                type="button"
                onClick={() => setQuality('standard')}
                className={`cursor-pointer rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                  quality === 'standard'
                    ? 'border-[#0d0d0d] bg-[#0d0d0d] text-white'
                    : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <p className="font-semibold">Rapide</p>
                <p className={quality === 'standard' ? 'text-[10.5px] text-white/75' : 'text-[10.5px] text-[var(--text-muted)]'}>
                  Flash Lite Image
                </p>
              </button>
            </div>

            {quality === 'ultra' && (
              <div className="flex items-center gap-2 pt-1">
                {(['1K', '2K'] as ImageResolution[]).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setImageSize(size)}
                    className={`flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      imageSize === size
                        ? 'border-[#0d0d0d] bg-[var(--surface-raised)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {size === '2K' ? '2K Haute Définition' : '1K Standard'}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={enhanceRealism}
              onChange={(e) => setEnhanceRealism(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--border-strong)] accent-[#0d0d0d]"
            />
            <span>Optimiser automatiquement la lumière et le photoréalisme</span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating || prompt.trim().length < 4}
            className="btn-3d flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Création en cours…</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Générer l’image</span>
              </>
            )}
          </button>
        </section>

        {/* Preview & Gallery */}
        <section className="space-y-4">
          <div className="card-3d overflow-hidden rounded-2xl">
            {activeImage ? (
              <div>
                <div className="flex items-center justify-center bg-[var(--surface-raised)] p-3">
                  <img
                    src={activeImage.imageDataUrl}
                    alt={activeImage.prompt}
                    className="max-h-[540px] w-auto rounded-xl object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {activeImage.prompt}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {activeImage.aspectRatio} · {activeImage.quality === 'ultra' ? `Ultra ${activeImage.imageSize}` : 'Rapide'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDownload(activeImage)}
                      className="btn-3d flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Télécharger PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSendImageToVideo({
                          prompt: activeImage.prompt,
                          imageDataUrl: activeImage.imageDataUrl,
                          aspectRatio: activeImage.aspectRatio,
                        })
                      }
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)]"
                    >
                      <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Utiliser en vidéo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(activeImage)}
                      className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                    >
                      {copiedId === activeImage.id ? (
                        <Check className="h-3.5 w-3.5 text-[#16a34a]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedId === activeImage.id ? 'Copié' : 'Prompt'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(activeImage.id)}
                      aria-label="Supprimer cette image"
                      className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[380px] flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-raised)] text-[var(--text-muted)]">
                  <ImageIcon className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Votre galerie apparaîtra ici
                  </p>
                  <p className="max-w-xs text-xs text-[var(--text-muted)]">
                    Décrivez une scène à gauche et lancez la génération pour obtenir une image photoréaliste prête à télécharger ou intégrer au montage vidéo.
                  </p>
                </div>
              </div>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Historique de la session ({gallery.length})
              </p>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
                {gallery.map((item) => {
                  const selected = activeImage?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      className={`group relative cursor-pointer overflow-hidden rounded-xl border transition-all ${
                        selected
                          ? 'border-[#0d0d0d] ring-2 ring-[#0d0d0d]/15'
                          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <img
                        src={item.imageDataUrl}
                        alt={item.prompt}
                        className="aspect-video w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
