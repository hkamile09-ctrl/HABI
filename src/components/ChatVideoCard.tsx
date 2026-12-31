import {
  Check,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Square,
  Subtitles,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { downloadTextFile, slugifyFilename } from '../lib/format';
import {
  buildSrtContent,
  formatTimecode,
  getSupportedRecorderMime,
  type NarrationToneId,
  type SceneMotion,
  type TransitionStyle,
  type TtsVoiceId,
  type VideoFormat,
  type VisualStyleId,
} from '../lib/mediaConstants';
import {
  getCanvasDimensions,
  loadImageElement,
  locateSceneAtTime,
  renderFrame,
} from '../lib/videoRenderer';

export interface ChatVideoScene {
  id: string;
  title: string;
  durationSec: number;
  narration: string;
  imagePrompt: string;
  caption: string;
  motion: SceneMotion;
  imageDataUrl?: string;
  audioUrl?: string;
  imageStatus?: 'idle' | 'loading' | 'done' | 'error';
  audioStatus?: 'idle' | 'loading' | 'done' | 'error';
  errorNote?: string;
}

export interface ChatVideoArtifact {
  title: string;
  summary: string;
  format: VideoFormat;
  visualStyle: VisualStyleId;
  voice: TtsVoiceId;
  tone: NarrationToneId;
  quality: 'ultra' | 'standard';
  scenes: ChatVideoScene[];
}

interface ChatVideoCardProps {
  artifact: ChatVideoArtifact;
  onUpdate: (next: ChatVideoArtifact) => void;
  onOpenFullEditor?: (artifact: ChatVideoArtifact) => void;
}

export function ChatVideoCard({
  artifact,
  onUpdate,
  onOpenFullEditor,
}: ChatVideoCardProps) {
  const [tab, setTab] = useState<'scenes' | 'montage'>('scenes');
  const [batchRunning, setBatchRunning] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [transition, setTransition] = useState<TransitionStyle>('fade');
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedExt, setExportedExt] = useState<'mp4' | 'webm'>('webm');
  const [errorMsg, setErrorMsg] = useState('');

  const artifactRef = useRef(artifact);
  artifactRef.current = artifact;

  const cancelBatchRef = useRef(false);
  const cancelExportRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const audioBufCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const rafRef = useRef<number | null>(null);
  const startPerfRef = useRef(0);
  const offsetRef = useRef(0);
  const blobUrlsRef = useRef<Set<string>>(new Set());

  const totalSec = useMemo(
    () => artifact.scenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0),
    [artifact.scenes]
  );

  const imgReady = artifact.scenes.filter((s) => Boolean(s.imageDataUrl)).length;
  const audReady = artifact.scenes.filter((s) => Boolean(s.audioUrl)).length;

  const getAudioCtx = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext();
    }
    return audioCtxRef.current;
  }, []);

  const stopAudio = useCallback(() => {
    for (const n of activeNodesRef.current) {
      try {
        n.stop();
      } catch {
        // ignore
      }
      n.disconnect();
    }
    activeNodesRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      cancelBatchRef.current = true;
      cancelExportRef.current = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopAudio();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
      for (const u of blobUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
    };
  }, [stopAudio]);

  // Preload cached images for existing data URLs
  useEffect(() => {
    for (const sc of artifact.scenes) {
      if (sc.imageDataUrl && !imgCacheRef.current.has(sc.id)) {
        void loadImageElement(sc.imageDataUrl)
          .then((el) => {
            imgCacheRef.current.set(sc.id, el);
          })
          .catch(() => undefined);
      }
    }
  }, [artifact.scenes]);

  const patchScene = useCallback(
    (sceneId: string, patch: Partial<ChatVideoScene>) => {
      const current = artifactRef.current;
      const next: ChatVideoArtifact = {
        ...current,
        scenes: current.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
      };
      artifactRef.current = next;
      onUpdate(next);
    },
    [onUpdate]
  );

  const paintAt = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const current = artifactRef.current;
      const dims = getCanvasDimensions(current.format);
      if (canvas.width !== dims.width || canvas.height !== dims.height) {
        canvas.width = dims.width;
        canvas.height = dims.height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderFrame(
        ctx,
        current.scenes.map((s) => ({
          id: s.id,
          title: s.title,
          durationSec: s.durationSec,
          narration: s.narration,
          caption: s.caption,
          motion: s.motion,
          imageElement: imgCacheRef.current.get(s.id) ?? null,
        })),
        timeSec,
        {
          format: current.format,
          transition,
          transitionSec: 0.4,
          showSubtitles,
          showTitleOverlay: true,
          projectTitle: current.title,
        }
      );
    },
    [showSubtitles, transition]
  );

  useEffect(() => {
    if (tab === 'montage' && !isPlaying && !exporting) {
      paintAt(playheadSec);
    }
  }, [artifact.scenes, exporting, isPlaying, paintAt, playheadSec, showSubtitles, tab, transition]);

  const genImage = useCallback(
    async (sc: ChatVideoScene): Promise<boolean> => {
      patchScene(sc.id, { imageStatus: 'loading', errorNote: undefined });
      try {
        const current = artifactRef.current;
        const resp = await fetch('/api/ai/realistic-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: sc.imagePrompt,
            aspectRatio: current.format,
            style: current.visualStyle,
            quality: current.quality,
            imageSize: '1K',
            enhanceRealism: true,
          }),
        });
        const data = (await resp.json()) as { imageDataUrl?: string; error?: string };
        if (!resp.ok || !data.imageDataUrl) {
          throw new Error(data.error || 'Échec image');
        }
        const imgEl = await loadImageElement(data.imageDataUrl);
        imgCacheRef.current.set(sc.id, imgEl);
        patchScene(sc.id, { imageDataUrl: data.imageDataUrl, imageStatus: 'done' });
        return true;
      } catch (err) {
        patchScene(sc.id, {
          imageStatus: 'error',
          errorNote: err instanceof Error ? err.message : 'Erreur image',
        });
        return false;
      }
    },
    [patchScene]
  );

  const genAudio = useCallback(
    async (sc: ChatVideoScene): Promise<boolean> => {
      patchScene(sc.id, { audioStatus: 'loading', errorNote: undefined });
      try {
        const current = artifactRef.current;
        const resp = await fetch('/api/ai/voiceover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: sc.narration,
            voice: current.voice,
            tone: current.tone,
          }),
        });
        if (!resp.ok) {
          let errText = 'Échec audio';
          try {
            const j = (await resp.json()) as { error?: string };
            if (j?.error) errText = j.error;
          } catch {
            // ignore
          }
          throw new Error(errText);
        }
        const blob = await resp.blob();
        const buf = await blob.arrayBuffer();
        const ctx = getAudioCtx();
        const decoded = await ctx.decodeAudioData(buf.slice(0));
        audioBufCacheRef.current.set(sc.id, decoded);

        const nextUrl = URL.createObjectURL(blob);
        blobUrlsRef.current.add(nextUrl);
        const syncedDur = Math.max(4, Math.min(45, Math.ceil((decoded.duration + 0.35) * 10) / 10));
        patchScene(sc.id, {
          audioUrl: nextUrl,
          durationSec: syncedDur,
          audioStatus: 'done',
        });
        return true;
      } catch (err) {
        patchScene(sc.id, {
          audioStatus: 'error',
          errorNote: err instanceof Error ? err.message : 'Erreur voix off',
        });
        return false;
      }
    },
    [getAudioCtx, patchScene]
  );

  const handleGenerateAll = async () => {
    if (batchRunning) return;
    cancelBatchRef.current = false;
    setBatchRunning(true);
    setErrorMsg('');

    const list = [...artifactRef.current.scenes];
    let failures = 0;

    for (let i = 0; i < list.length; i++) {
      if (cancelBatchRef.current) break;
      const sc = artifactRef.current.scenes[i] ?? list[i];
      if (!sc.imageDataUrl) {
        setStatusNote(`Scène ${i + 1}/${list.length} · image réaliste…`);
        if (!(await genImage(sc))) failures++;
      }
      if (cancelBatchRef.current) break;
      if (!sc.audioUrl && sc.narration.trim().length > 2) {
        setStatusNote(`Scène ${i + 1}/${list.length} · voix off française…`);
        if (!(await genAudio(sc))) failures++;
      }
    }

    setBatchRunning(false);
    if (cancelBatchRef.current) {
      setStatusNote('Génération interrompue.');
    } else if (failures > 0) {
      setStatusNote(`Terminé avec ${failures} erreur(s).`);
    } else {
      setStatusNote('Prêt pour le montage.');
      setTab('montage');
    }
  };

  const scheduleFrom = useCallback((offsetSec: number, dest: AudioNode, ctx: AudioContext) => {
    const now = ctx.currentTime;
    let cursor = 0;
    const nodes: AudioBufferSourceNode[] = [];
    for (const sc of artifactRef.current.scenes) {
      const start = cursor;
      const dur = Math.max(1, sc.durationSec);
      const end = start + dur;
      cursor = end;
      const buffer = audioBufCacheRef.current.get(sc.id);
      if (!buffer || end <= offsetSec) continue;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(dest);
      if (start >= offsetSec) {
        src.start(now + (start - offsetSec));
      } else {
        const skip = offsetSec - start;
        if (skip < buffer.duration) src.start(now, skip);
      }
      nodes.push(src);
    }
    return nodes;
  }, []);

  const stopPlay = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopAudio();
    setIsPlaying(false);
  }, [stopAudio]);

  const togglePlay = async () => {
    if (exporting) return;
    if (isPlaying) {
      stopPlay();
      return;
    }
    const startOffset = playheadSec >= totalSec - 0.1 ? 0 : playheadSec;
    offsetRef.current = startOffset;
    startPerfRef.current = performance.now();
    setIsPlaying(true);

    if (!isMuted && audioBufCacheRef.current.size > 0) {
      try {
        const ctx = getAudioCtx();
        if (ctx.state === 'suspended') await ctx.resume();
        activeNodesRef.current = scheduleFrom(startOffset, ctx.destination, ctx);
      } catch {
        // ignore
      }
    }

    const tick = () => {
      const t = offsetRef.current + (performance.now() - startPerfRef.current) / 1000;
      if (t >= totalSec) {
        paintAt(totalSec);
        setPlayheadSec(totalSec);
        stopPlay();
        return;
      }
      paintAt(t);
      setPlayheadSec(t);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleExport = async () => {
    if (exporting || !canvasRef.current) return;
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Votre navigateur ne prend pas en charge l’export vidéo.');
      return;
    }
    stopPlay();
    cancelExportRef.current = false;
    setErrorMsg('');
    setExporting(true);
    setExportPct(0);
    if (exportedUrl) {
      URL.revokeObjectURL(exportedUrl);
      blobUrlsRef.current.delete(exportedUrl);
      setExportedUrl(null);
    }

    try {
      const mime = getSupportedRecorderMime();
      const ext: 'mp4' | 'webm' = mime.includes('mp4') ? 'mp4' : 'webm';
      setExportedExt(ext);
      paintAt(0);
      const tracks: MediaStreamTrack[] = [...canvasRef.current.captureStream(30).getVideoTracks()];
      if (audioBufCacheRef.current.size > 0) {
        const ctx = getAudioCtx();
        if (ctx.state === 'suspended') await ctx.resume();
        const dest = ctx.createMediaStreamDestination();
        activeNodesRef.current = scheduleFrom(0, dest, ctx);
        tracks.push(...dest.stream.getAudioTracks());
      }
      const stream = new MediaStream(tracks);
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 })
        : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime || 'video/webm' }));
      });
      recorder.start(250);
      const startPerf = performance.now();

      await new Promise<void>((resolve) => {
        const loop = () => {
          if (cancelExportRef.current) {
            resolve();
            return;
          }
          const t = (performance.now() - startPerf) / 1000;
          if (t >= totalSec) {
            paintAt(totalSec);
            setPlayheadSec(totalSec);
            setExportPct(100);
            resolve();
            return;
          }
          paintAt(t);
          setPlayheadSec(t);
          setExportPct(Math.min(99, Math.round((t / Math.max(1, totalSec)) * 100)));
          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      });

      stopAudio();
      if (recorder.state !== 'inactive') recorder.stop();
      const blob = await done;
      if (!cancelExportRef.current && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        blobUrlsRef.current.add(url);
        setExportedUrl(url);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur d’export vidéo.');
    } finally {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopAudio();
      setExporting(false);
    }
  };

  const activeIdx = artifact.scenes.length > 0 ? locateSceneAtTime(artifact.scenes, playheadSec).index : 0;

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--sidebar-bg)] px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 shrink-0 text-[var(--text-primary)]" aria-hidden="true" />
            <h3 className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
              {artifact.title}
            </h3>
            <span className="font-mono-num shrink-0 rounded-md bg-white px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] ring-1 ring-[var(--border-subtle)]">
              {formatTimecode(totalSec)} · {artifact.format}
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
            {artifact.scenes.length} scènes · {imgReady}/{artifact.scenes.length} images · {audReady}/{artifact.scenes.length} voix off
            {statusNote ? ` — ${statusNote}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-lg bg-white p-0.5 ring-1 ring-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setTab('scenes')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium ${
                tab === 'scenes'
                  ? 'bg-[#0d0d0d] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Scènes
            </button>
            <button
              type="button"
              onClick={() => setTab('montage')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium ${
                tab === 'montage'
                  ? 'bg-[#0d0d0d] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Montage
            </button>
          </div>
          {onOpenFullEditor && (
            <button
              type="button"
              onClick={() => onOpenFullEditor(artifact)}
              title="Ouvrir l’éditeur plein écran"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="border-b border-[#fecaca] bg-[#fef2f2] px-4 py-2 text-xs font-medium text-[#b91c1c]">
          {errorMsg}
        </div>
      )}

      {/* Scenes Tab */}
      {tab === 'scenes' && (
        <div className="space-y-3 p-4">
          {artifact.summary && (
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{artifact.summary}</p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {batchRunning ? (
              <button
                type="button"
                onClick={() => {
                  cancelBatchRef.current = true;
                }}
                className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#b91c1c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#991b1b]"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Arrêter la génération</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleGenerateAll()}
                className="btn-3d flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tout générer (images + voix off)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setTab('montage')}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-white px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Prévisualiser le montage</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `${slugifyFilename(artifact.title, 'sous-titres')}.srt`,
                  buildSrtContent(artifact.scenes),
                  'text/plain;charset=utf-8'
                )
              }
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
            >
              <Subtitles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>.SRT</span>
            </button>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
            {artifact.scenes.map((sc, idx) => (
              <div key={sc.id} className="grid gap-3 p-3 sm:grid-cols-[120px_1fr]">
                <div className="space-y-1.5">
                  <div className="relative overflow-hidden rounded-lg bg-[var(--surface-raised)]">
                    {sc.imageDataUrl ? (
                      <img
                        src={sc.imageDataUrl}
                        alt={sc.title}
                        className="aspect-video w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-video w-full items-center justify-center text-[var(--text-muted)]">
                        {sc.imageStatus === 'loading' ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                    )}
                    <span className="font-mono-num absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                      {idx + 1} · {Math.round(sc.durationSec)}s
                    </span>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={sc.imageStatus === 'loading'}
                      onClick={() => void genImage(sc)}
                      className="flex flex-1 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] py-1 text-[10.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
                      title="Générer / régénérer l’image"
                    >
                      {sc.imageStatus === 'loading' ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : sc.imageDataUrl ? (
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={sc.audioStatus === 'loading'}
                      onClick={() => void genAudio(sc)}
                      className="flex flex-1 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] py-1 text-[10.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
                      title="Générer / régénérer la voix off"
                    >
                      {sc.audioStatus === 'loading' ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : sc.audioUrl ? (
                        <Check className="h-3 w-3 text-[#16a34a]" aria-hidden="true" />
                      ) : (
                        <Mic className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{sc.title}</p>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{sc.narration}</p>
                  {sc.audioUrl && (
                    <audio controls src={sc.audioUrl} className="mt-1 h-7 w-full" preload="metadata" />
                  )}
                  {sc.errorNote && (
                    <p className="text-[11px] font-medium text-[#b91c1c]">{sc.errorNote}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Montage Tab */}
      {tab === 'montage' && (
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-center overflow-hidden rounded-xl bg-[#0d0d0d] p-2">
            <canvas
              ref={canvasRef}
              className={`w-auto rounded-lg ${
                artifact.format === '9:16'
                  ? 'max-h-[420px] aspect-[9/16]'
                  : 'max-h-[360px] max-w-full aspect-video'
              }`}
            />
          </div>

          <input
            type="range"
            min={0}
            max={Math.max(1, totalSec)}
            step={0.05}
            value={playheadSec}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (isPlaying) stopPlay();
              setPlayheadSec(next);
              paintAt(next);
            }}
            className="w-full cursor-pointer accent-[#0d0d0d]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void togglePlay()}
                className="btn-3d flex h-8 w-8 cursor-pointer items-center justify-center rounded-full disabled:opacity-50"
                aria-label={isPlaying ? 'Pause' : 'Lire'}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5 translate-x-[0.5px]" aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={() => setIsMuted((p) => !p)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
              >
                {isMuted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
              </button>
              <span className="font-mono-num text-xs text-[var(--text-primary)]">
                {formatTimecode(playheadSec)} / {formatTimecode(totalSec)} · S{activeIdx + 1}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={transition}
                onChange={(e) => setTransition(e.target.value as TransitionStyle)}
                className="studio-input rounded-lg px-2 py-1 text-[11px]"
                aria-label="Transition"
              >
                <option value="fade">Fondu</option>
                <option value="dip">Noir</option>
                <option value="cut">Coupe</option>
              </select>
              <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={showSubtitles}
                  onChange={(e) => setShowSubtitles(e.target.checked)}
                  className="h-3 w-3 accent-[#0d0d0d]"
                />
                <span>Sous-titres</span>
              </label>

              {exporting ? (
                <button
                  type="button"
                  onClick={() => {
                    cancelExportRef.current = true;
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#b91c1c] px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>{exportPct}%</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleExport()}
                  className="btn-3d flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exporter</span>
                </button>
              )}
            </div>
          </div>

          {exportedUrl && (
            <a
              href={exportedUrl}
              download={`${slugifyFilename(artifact.title, 'crescendo-video')}.${exportedExt}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#16a34a] bg-[#f0fdf4] px-3 py-2 text-xs font-semibold text-[#15803d] hover:bg-[#dcfce7]"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Télécharger la vidéo (.{exportedExt})</span>
            </a>
          )}

          {/* Compact timeline strip */}
          <div className="flex gap-1 overflow-x-auto pb-1">
            {artifact.scenes.map((sc, idx) => {
              const pct = Math.max(8, (sc.durationSec / Math.max(1, totalSec)) * 100);
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    let cur = 0;
                    for (let i = 0; i < idx; i++) cur += Math.max(1, artifact.scenes[i].durationSec);
                    if (isPlaying) stopPlay();
                    setPlayheadSec(cur);
                    paintAt(cur);
                  }}
                  style={{ minWidth: '58px', width: `${pct}%` }}
                  className={`relative h-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border ${
                    activeIdx === idx
                      ? 'border-[#0d0d0d] ring-2 ring-[#0d0d0d]/20'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  {sc.imageDataUrl ? (
                    <img src={sc.imageDataUrl} alt={sc.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[var(--surface-raised)] text-[10px] text-[var(--text-muted)]">
                      S{idx + 1}
                    </div>
                  )}
                  <span className="absolute bottom-0.5 left-1 rounded bg-black/65 px-1 text-[9px] text-white">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
