import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Square,
  Subtitles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { downloadTextFile, slugifyFilename } from '../lib/format';
import {
  type AspectRatioOption,
  buildSrtContent,
  DURATION_PRESETS,
  formatTimecode,
  getSupportedRecorderMime,
  type ImageQuality,
  MOTION_OPTIONS,
  NARRATION_TONES,
  type NarrationToneId,
  type SceneMotion,
  type TransitionStyle,
  type TtsVoiceId,
  type VideoFormat,
  VISUAL_STYLES,
  type VisualStyleId,
  VOICE_OPTIONS,
} from '../lib/mediaConstants';
import {
  getCanvasDimensions,
  loadImageElement,
  locateSceneAtTime,
  renderFrame,
} from '../lib/videoRenderer';
import { type ChatVideoArtifact } from './ChatVideoCard';

export interface ExplainerScene {
  id: string;
  title: string;
  durationSec: number;
  narration: string;
  imagePrompt: string;
  caption: string;
  motion: SceneMotion;
  imageDataUrl?: string;
  audioUrl?: string;
  audioDurationSec?: number;
  imageStatus?: 'idle' | 'loading' | 'done' | 'error';
  audioStatus?: 'idle' | 'loading' | 'done' | 'error';
  errorNote?: string;
}

export interface VideoPrefill {
  topic?: string;
  imageDataUrl?: string;
  aspectRatio?: AspectRatioOption;
  initialArtifact?: ChatVideoArtifact;
  nonce: number;
}

interface ExplainerVideoStudioProps {
  prefill?: VideoPrefill | null;
}

type PipelineStep = 'brief' | 'storyboard' | 'montage';

const MAX_VIDEO_SEC = 300; // 5 minutes max

const TOPIC_EXAMPLES = [
  'Comment fonctionne l’intelligence artificielle générative en termes simples',
  'L’histoire fascinante du café depuis l’Éthiopie jusqu’à nos jours',
  '5 habitudes concrètes pour mieux gérer son argent au quotidien',
  'Comment le soleil produit de l’énergie et éclaire la Terre',
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function ExplainerVideoStudio({ prefill }: ExplainerVideoStudioProps) {
  // Brief / config state
  const [step, setStep] = useState<PipelineStep>('brief');
  const [topic, setTopic] = useState('');
  const [targetDurationSec, setTargetDurationSec] = useState(60);
  const [format, setFormat] = useState<VideoFormat>('16:9');
  const [visualStyle, setVisualStyle] = useState<VisualStyleId>('photorealistic');
  const [imageQuality, setImageQuality] = useState<ImageQuality>('ultra');
  const [voice, setVoice] = useState<TtsVoiceId>('Charon');
  const [tone, setTone] = useState<NarrationToneId>('educatif');

  // Storyboard state
  const [projectTitle, setProjectTitle] = useState('');
  const [projectSummary, setProjectSummary] = useState('');
  const [scenes, setScenes] = useState<ExplainerScene[]>([]);
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);

  // Generation state
  const [planningBusy, setPlanningBusy] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchLog, setBatchLog] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');
  const cancelBatchRef = useRef(false);

  // Montage / timeline player state
  const [transition, setTransition] = useState<TransitionStyle>('fade');
  const [transitionSec, setTransitionSec] = useState(0.45);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [showTitleOverlay, setShowTitleOverlay] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);

  // Export state
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [exportedExt, setExportedExt] = useState<'mp4' | 'webm'>('webm');
  const cancelExportRef = useRef(false);

  // Media caches (decoded HTMLImageElement + AudioBuffer kept out of React state for smooth 30fps playback)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const audioBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const rafRef = useRef<number | null>(null);
  const playbackStartPerfRef = useRef(0);
  const playbackOffsetRef = useRef(0);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const lastPrefillNonceRef = useRef<number>(0);

  const totalDurationSec = useMemo(
    () => scenes.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0),
    [scenes]
  );

  const selectedScene = scenes.find((s) => s.id === selectedSceneId) ?? scenes[0] ?? null;

  const imagesReadyCount = scenes.filter((s) => Boolean(s.imageDataUrl)).length;
  const voicesReadyCount = scenes.filter((s) => Boolean(s.audioUrl)).length;

  const getAudioContext = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext();
    }
    return audioCtxRef.current;
  }, []);

  const stopActiveAudio = useCallback(() => {
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
      } catch {
        // Ignore already stopped sources
      }
      node.disconnect();
    }
    activeSourcesRef.current = [];
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelBatchRef.current = true;
      cancelExportRef.current = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      stopActiveAudio();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
      }
      for (const url of objectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
    };
  }, [stopActiveAudio]);

  // Handle handoff from ImageStudio or ChatStudio
  useEffect(() => {
    if (!prefill || prefill.nonce === lastPrefillNonceRef.current) return;
    lastPrefillNonceRef.current = prefill.nonce;

    if (prefill.topic) {
      setTopic(prefill.topic);
    }
    if (prefill.aspectRatio === '9:16') {
      setFormat('9:16');
    } else if (prefill.aspectRatio) {
      setFormat('16:9');
    }

    if (prefill.initialArtifact) {
      const art = prefill.initialArtifact;
      setProjectTitle(art.title);
      setProjectSummary(art.summary);
      setFormat(art.format);
      setVisualStyle(art.visualStyle);
      setImageQuality(art.quality);
      setVoice(art.voice);
      setTone(art.tone);
      setScenes(art.scenes.map((s) => ({ ...s })));
      setSelectedSceneId(art.scenes[0]?.id ?? null);
      setStep(art.scenes.some((s) => Boolean(s.imageDataUrl)) ? 'montage' : 'storyboard');
      for (const sc of art.scenes) {
        if (sc.imageDataUrl) {
          void loadImageElement(sc.imageDataUrl)
            .then((img) => {
              imageCacheRef.current.set(sc.id, img);
            })
            .catch(() => undefined);
        }
        if (sc.audioUrl) {
          void fetch(sc.audioUrl)
            .then((r) => r.arrayBuffer())
            .then((ab) => getAudioContext().decodeAudioData(ab))
            .then((buf) => {
              audioBufferCacheRef.current.set(sc.id, buf);
            })
            .catch(() => undefined);
        }
      }
      return;
    }

    if (prefill.imageDataUrl) {
      const id = makeId('scene');
      const newScene: ExplainerScene = {
        id,
        title: 'Scène importée',
        durationSec: 6,
        narration: prefill.topic?.slice(0, 220) || 'Découvrez cette scène en détail.',
        imagePrompt: prefill.topic || 'Photorealistic scene',
        caption: prefill.topic?.slice(0, 90) || 'Scène principale',
        motion: 'zoom-in',
        imageDataUrl: prefill.imageDataUrl,
        imageStatus: 'done',
        audioStatus: 'idle',
      };
      void loadImageElement(prefill.imageDataUrl)
        .then((img) => {
          imageCacheRef.current.set(id, img);
          paintFrameAt(0);
        })
        .catch(() => undefined);

      setScenes((prev) => {
        if (prev.length === 0) {
          setProjectTitle('Projet vidéo explicative');
          setStep('storyboard');
          return [newScene];
        }
        return [...prev, newScene];
      });
      setSelectedSceneId(id);
    }
  }, [prefill]);

  const paintFrameAt = useCallback(
    (timeSec: number, list: ExplainerScene[] = scenes) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dims = getCanvasDimensions(format);
      if (canvas.width !== dims.width || canvas.height !== dims.height) {
        canvas.width = dims.width;
        canvas.height = dims.height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      renderFrame(
        ctx,
        list.map((s) => ({
          id: s.id,
          title: s.title,
          durationSec: s.durationSec,
          narration: s.narration,
          caption: s.caption,
          motion: s.motion,
          imageElement: imageCacheRef.current.get(s.id) ?? null,
        })),
        timeSec,
        {
          format,
          transition,
          transitionSec,
          showSubtitles,
          showTitleOverlay,
          projectTitle,
        }
      );
    },
    [format, projectTitle, scenes, showSubtitles, showTitleOverlay, transition, transitionSec]
  );

  // Re-paint preview canvas whenever visual settings or playhead change while paused
  useEffect(() => {
    if (!isPlaying && !exporting) {
      paintFrameAt(playheadSec);
    }
  }, [exporting, isPlaying, paintFrameAt, playheadSec, step]);

  // Step 1: Generate structured storyboard via Gemini
  const handleCreateStoryboard = async () => {
    const clean = topic.trim();
    if (clean.length < 6 || planningBusy) return;

    setPlanningBusy(true);
    setErrorMsg('');
    setIsPlaying(false);
    stopActiveAudio();
    setPlayheadSec(0);
    if (exportedUrl) {
      URL.revokeObjectURL(exportedUrl);
      objectUrlsRef.current.delete(exportedUrl);
      setExportedUrl(null);
    }

    try {
      const response = await fetch('/api/ai/explainer-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: clean,
          durationSec: targetDurationSec,
          aspectRatio: format,
          visualStyle,
          tone,
        }),
      });
      const data = (await response.json()) as {
        title?: string;
        summary?: string;
        scenes?: ExplainerScene[];
        error?: string;
      };
      if (!response.ok || !Array.isArray(data.scenes) || data.scenes.length === 0) {
        throw new Error(data.error || 'Impossible de générer le scénario.');
      }

      // Clean old object URLs
      for (const s of scenes) {
        if (s.audioUrl) {
          URL.revokeObjectURL(s.audioUrl);
          objectUrlsRef.current.delete(s.audioUrl);
        }
      }
      imageCacheRef.current.clear();
      audioBufferCacheRef.current.clear();

      const freshScenes: ExplainerScene[] = data.scenes.map((s) => ({
        ...s,
        imageStatus: 'idle',
        audioStatus: 'idle',
      }));

      setProjectTitle(data.title || clean.slice(0, 80));
      setProjectSummary(data.summary || '');
      setScenes(freshScenes);
      setSelectedSceneId(freshScenes[0]?.id ?? null);
      setStep('storyboard');
      setBatchLog('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la création du scénario.'
      );
    } finally {
      setPlanningBusy(false);
    }
  };

  // Generate realistic image for one scene
  const generateSceneImage = useCallback(
    async (scene: ExplainerScene): Promise<boolean> => {
      setScenes((prev) =>
        prev.map((s) =>
          s.id === scene.id ? { ...s, imageStatus: 'loading', errorNote: undefined } : s
        )
      );
      try {
        const response = await fetch('/api/ai/realistic-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: scene.imagePrompt,
            aspectRatio: format,
            style: visualStyle,
            quality: imageQuality,
            imageSize: '1K',
            enhanceRealism: true,
          }),
        });
        const data = (await response.json()) as {
          imageDataUrl?: string;
          error?: string;
        };
        if (!response.ok || !data.imageDataUrl) {
          throw new Error(data.error || 'Échec de création d’image.');
        }

        const imgEl = await loadImageElement(data.imageDataUrl);
        imageCacheRef.current.set(scene.id, imgEl);

        setScenes((prev) =>
          prev.map((s) =>
            s.id === scene.id
              ? { ...s, imageDataUrl: data.imageDataUrl, imageStatus: 'done', errorNote: undefined }
              : s
          )
        );
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur image';
        setScenes((prev) =>
          prev.map((s) =>
            s.id === scene.id ? { ...s, imageStatus: 'error', errorNote: message } : s
          )
        );
        return false;
      }
    },
    [format, imageQuality, visualStyle]
  );

  // Generate French TTS voiceover WAV for one scene & auto-sync duration
  const generateSceneAudio = useCallback(
    async (scene: ExplainerScene): Promise<boolean> => {
      setScenes((prev) =>
        prev.map((s) =>
          s.id === scene.id ? { ...s, audioStatus: 'loading', errorNote: undefined } : s
        )
      );
      try {
        const response = await fetch('/api/ai/voiceover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: scene.narration,
            voice,
            tone,
          }),
        });

        if (!response.ok) {
          let serverErr = 'Échec de génération audio.';
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson?.error) serverErr = errJson.error;
          } catch {
            // ignore
          }
          throw new Error(serverErr);
        }

        const blob = await response.blob();
        const arrayBuf = await blob.arrayBuffer();
        const ctx = getAudioContext();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        audioBufferCacheRef.current.set(scene.id, decoded);

        const nextUrl = URL.createObjectURL(blob);
        objectUrlsRef.current.add(nextUrl);

        const syncedDur = Math.max(4, Math.min(45, Math.ceil((decoded.duration + 0.35) * 10) / 10));

        setScenes((prev) => {
          const oldScene = prev.find((s) => s.id === scene.id);
          if (oldScene?.audioUrl) {
            URL.revokeObjectURL(oldScene.audioUrl);
            objectUrlsRef.current.delete(oldScene.audioUrl);
          }
          return prev.map((s) =>
            s.id === scene.id
              ? {
                  ...s,
                  audioUrl: nextUrl,
                  audioDurationSec: decoded.duration,
                  durationSec: syncedDur,
                  audioStatus: 'done',
                  errorNote: undefined,
                }
              : s
          );
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur audio';
        setScenes((prev) =>
          prev.map((s) =>
            s.id === scene.id ? { ...s, audioStatus: 'error', errorNote: message } : s
          )
        );
        return false;
      }
    },
    [getAudioContext, tone, voice]
  );

  // Batch pipeline: generate all missing images + voiceovers sequentially with live progress
  const handleGenerateAllAssets = async () => {
    if (batchRunning || scenes.length === 0) return;
    cancelBatchRef.current = false;
    setBatchRunning(true);
    setErrorMsg('');

    const snapshot = [...scenes];
    let failedCount = 0;

    for (let i = 0; i < snapshot.length; i++) {
      if (cancelBatchRef.current) break;
      const sc = snapshot[i];

      if (!sc.imageDataUrl) {
        setBatchLog(`Scène ${i + 1}/${snapshot.length} — génération de l’image réaliste…`);
        const okImg = await generateSceneImage(sc);
        if (!okImg) failedCount++;
      }
      if (cancelBatchRef.current) break;

      if (!sc.audioUrl && sc.narration.trim().length > 2) {
        setBatchLog(`Scène ${i + 1}/${snapshot.length} — génération de la voix off française…`);
        const okAud = await generateSceneAudio(sc);
        if (!okAud) failedCount++;
      }
    }

    setBatchRunning(false);
    if (cancelBatchRef.current) {
      setBatchLog('Génération interrompue.');
    } else if (failedCount > 0) {
      setBatchLog(`Terminé avec ${failedCount} erreur(s). Relancez les scènes signalées en rouge.`);
    } else {
      setBatchLog('Toutes les images et voix off sont prêtes pour le montage.');
      setStep('montage');
    }
  };

  const handleStopBatch = () => {
    cancelBatchRef.current = true;
  };

  // Upload custom image for any scene
  const handleUploadSceneImage = (sceneId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      try {
        const imgEl = await loadImageElement(dataUrl);
        imageCacheRef.current.set(sceneId, imgEl);
        setScenes((prev) =>
          prev.map((s) =>
            s.id === sceneId ? { ...s, imageDataUrl: dataUrl, imageStatus: 'done', errorNote: undefined } : s
          )
        );
      } catch {
        setErrorMsg('Impossible de lire ce fichier image.');
      }
    };
    reader.readAsDataURL(file);
  };

  // Scene CRUD & reorder
  const updateScene = (id: string, patch: Partial<ExplainerScene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const moveScene = (id: string, dir: -1 | 1) => {
    setScenes((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const deleteScene = (id: string) => {
    setScenes((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target?.audioUrl) {
        URL.revokeObjectURL(target.audioUrl);
        objectUrlsRef.current.delete(target.audioUrl);
      }
      imageCacheRef.current.delete(id);
      audioBufferCacheRef.current.delete(id);
      const next = prev.filter((s) => s.id !== id);
      if (selectedSceneId === id) setSelectedSceneId(next[0]?.id ?? null);
      return next;
    });
  };

  const addBlankScene = () => {
    if (totalDurationSec >= MAX_VIDEO_SEC) {
      setErrorMsg('La durée maximale est de 5 minutes (300 secondes).');
      return;
    }
    const id = makeId('scene');
    const added: ExplainerScene = {
      id,
      title: `Scène ${scenes.length + 1}`,
      durationSec: Math.min(8, Math.max(4, MAX_VIDEO_SEC - totalDurationSec)),
      narration: '',
      imagePrompt: 'Minimalist cinematic studio scene, natural soft lighting, crisp realism, zero text',
      caption: '',
      motion: 'zoom-in',
      imageStatus: 'idle',
      audioStatus: 'idle',
    };
    setScenes((prev) => [...prev, added]);
    setSelectedSceneId(id);
  };

  // Schedule Web Audio playback from a given timeline offset
  const scheduleAudioFrom = useCallback(
    (offsetSec: number, destinationNode: AudioNode, ctx: AudioContext) => {
      const now = ctx.currentTime;
      let cursor = 0;
      const nodes: AudioBufferSourceNode[] = [];

      for (const scene of scenes) {
        const sceneStart = cursor;
        const sceneDur = Math.max(1, scene.durationSec);
        const sceneEnd = cursor + sceneDur;
        cursor = sceneEnd;

        const buffer = audioBufferCacheRef.current.get(scene.id);
        if (!buffer || sceneEnd <= offsetSec) continue;

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(destinationNode);

        if (sceneStart >= offsetSec) {
          source.start(now + (sceneStart - offsetSec));
        } else {
          const skipInClip = offsetSec - sceneStart;
          if (skipInClip < buffer.duration) {
            source.start(now, skipInClip);
          }
        }
        nodes.push(source);
      }

      return nodes;
    },
    [scenes]
  );

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopActiveAudio();
    setIsPlaying(false);
  }, [stopActiveAudio]);

  const togglePlay = async () => {
    if (scenes.length === 0 || exporting) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }

    const startOffset = playheadSec >= totalDurationSec - 0.1 ? 0 : playheadSec;
    playbackOffsetRef.current = startOffset;
    playbackStartPerfRef.current = performance.now();
    setPlayheadSec(startOffset);
    setIsPlaying(true);

    if (!isMuted && audioBufferCacheRef.current.size > 0) {
      try {
        const ctx = getAudioContext();
        if (ctx.state === 'suspended') await ctx.resume();
        activeSourcesRef.current = scheduleAudioFrom(startOffset, ctx.destination, ctx);
      } catch {
        // Ignore audio resume errors on restricted browsers
      }
    }

    const tick = () => {
      const elapsed = (performance.now() - playbackStartPerfRef.current) / 1000;
      const nextTime = playbackOffsetRef.current + elapsed;
      if (nextTime >= totalDurationSec) {
        paintFrameAt(totalDurationSec);
        setPlayheadSec(totalDurationSec);
        stopPlayback();
        return;
      }
      paintFrameAt(nextTime);
      setPlayheadSec(nextTime);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleScrub = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(totalDurationSec, nextSec));
    if (isPlaying) stopPlayback();
    setPlayheadSec(clamped);
    paintFrameAt(clamped);
  };

  const jumpToScene = (idx: number) => {
    let cursor = 0;
    for (let i = 0; i < idx && i < scenes.length; i++) {
      cursor += Math.max(1, scenes[i].durationSec);
    }
    setSelectedSceneId(scenes[idx]?.id ?? null);
    handleScrub(cursor);
  };

  // Real browser video export (.mp4 or .webm) using Canvas captureStream + Web Audio + MediaRecorder
  const handleExportVideo = async () => {
    if (exporting || scenes.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Votre navigateur ne prend pas en charge l’export vidéo direct.');
      return;
    }

    stopPlayback();
    cancelExportRef.current = false;
    setErrorMsg('');
    setExporting(true);
    setExportProgress(0);
    if (exportedUrl) {
      URL.revokeObjectURL(exportedUrl);
      objectUrlsRef.current.delete(exportedUrl);
      setExportedUrl(null);
    }

    try {
      const mimeType = getSupportedRecorderMime();
      const ext: 'mp4' | 'webm' = mimeType.includes('mp4') ? 'mp4' : 'webm';
      setExportedExt(ext);

      paintFrameAt(0);
      const canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      const hasAudio = audioBufferCacheRef.current.size > 0;
      let ctx: AudioContext | null = null;
      let recordedNodes: AudioBufferSourceNode[] = [];

      if (hasAudio) {
        ctx = getAudioContext();
        if (ctx.state === 'suspended') await ctx.resume();
        const dest = ctx.createMediaStreamDestination();
        recordedNodes = scheduleAudioFrom(0, dest, ctx);
        activeSourcesRef.current = recordedNodes;
        tracks.push(...dest.stream.getAudioTracks());
      }

      const combinedStream = new MediaStream(tracks);
      const recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 4_000_000 })
        : new MediaRecorder(combinedStream);

      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        };
      });

      recorder.start(250);
      const exportStartPerf = performance.now();

      await new Promise<void>((resolve) => {
        const stepExport = () => {
          if (cancelExportRef.current) {
            resolve();
            return;
          }
          const t = (performance.now() - exportStartPerf) / 1000;
          if (t >= totalDurationSec) {
            paintFrameAt(totalDurationSec);
            setPlayheadSec(totalDurationSec);
            setExportProgress(100);
            resolve();
            return;
          }
          paintFrameAt(t);
          setPlayheadSec(t);
          setExportProgress(Math.min(99, Math.round((t / totalDurationSec) * 100)));
          rafRef.current = requestAnimationFrame(stepExport);
        };
        rafRef.current = requestAnimationFrame(stepExport);
      });

      stopActiveAudio();
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const blob = await donePromise;

      if (!cancelExportRef.current && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        objectUrlsRef.current.add(url);
        setExportedUrl(url);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur pendant le rendu vidéo.'
      );
    } finally {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopActiveAudio();
      setExporting(false);
    }
  };

  const handleDownloadSrt = () => {
    const content = buildSrtContent(scenes);
    downloadTextFile(`${slugifyFilename(projectTitle, 'sous-titres')}.srt`, content, 'text/plain;charset=utf-8');
  };

  const handleDownloadStoryboardJson = () => {
    const payload = {
      title: projectTitle,
      summary: projectSummary,
      format,
      visualStyle,
      voice,
      tone,
      totalDurationSec,
      scenes: scenes.map(({ imageDataUrl: _i, audioUrl: _a, ...rest }) => rest),
    };
    downloadTextFile(
      `${slugifyFilename(projectTitle, 'storyboard')}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const currentSceneIndex = scenes.length > 0 ? locateSceneAtTime(scenes, playheadSec).index : 0;

  return (
    <div className="space-y-6">
      {/* Header & Pipeline Stepper */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Studio vidéo explicative & montage
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Du scénario structuré aux images réalistes, voix off française et export vidéo jusqu’à 5 minutes.
          </p>
        </div>

        <nav aria-label="Étapes de création vidéo" className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-1">
          {(
            [
              { id: 'brief', label: '1. Brief' },
              { id: 'storyboard', label: '2. Scénario', disabled: scenes.length === 0 },
              { id: 'montage', label: '3. Montage', disabled: scenes.length === 0 },
            ] as const
          ).map((item) => {
            const active = step === item.id;
            const disabled = 'disabled' in item && item.disabled;
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => setStep(item.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'bg-white text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#b91c1c]"
        >
          {errorMsg}
        </div>
      )}

      {/* STEP 1: BRIEF */}
      {step === 'brief' && (
        <section className="card-3d mx-auto max-w-[760px] space-y-6 rounded-2xl p-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="explainer-topic" className="text-sm font-semibold text-[var(--text-primary)]">
                Que souhaitez-vous expliquer en vidéo ?
              </label>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {topic.length}/500
              </span>
            </div>
            <textarea
              id="explainer-topic"
              rows={3}
              maxLength={500}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ex. : Comment fonctionne l’énergie solaire et pourquoi elle devient accessible partout…"
              className="studio-input w-full resize-none rounded-xl px-4 py-3 text-sm leading-relaxed"
            />
            <div className="flex flex-wrap gap-1.5">
              {TOPIC_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setTopic(ex)}
                  className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-white px-3 py-1 text-[11.5px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  {ex.slice(0, 44)}…
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">Durée cible (5 min max)</p>
              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.sec}
                    type="button"
                    onClick={() => setTargetDurationSec(preset.sec)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      targetDurationSec === preset.sec
                        ? 'border-[#0d0d0d] bg-[#0d0d0d] text-white'
                        : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">Format vidéo</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: '16:9', label: '16:9 YouTube', sub: 'Paysage 1280×720' },
                    { id: '9:16', label: '9:16 Reels / TikTok', sub: 'Vertical 720×1280' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition-colors ${
                      format === opt.id
                        ? 'border-[#0d0d0d] bg-[#0d0d0d] text-white'
                        : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{opt.label}</p>
                    <p className={format === opt.id ? 'text-[10.5px] text-white/75' : 'text-[10.5px] text-[var(--text-muted)]'}>
                      {opt.sub}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="vid-style" className="text-xs font-medium text-[var(--text-secondary)]">
                Style des images
              </label>
              <select
                id="vid-style"
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value as VisualStyleId)}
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
              <label htmlFor="vid-voice" className="text-xs font-medium text-[var(--text-secondary)]">
                Voix off française
              </label>
              <select
                id="vid-voice"
                value={voice}
                onChange={(e) => setVoice(e.target.value as TtsVoiceId)}
                className="studio-input w-full rounded-xl px-3 py-2 text-xs font-medium"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} — {v.description}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="vid-tone" className="text-xs font-medium text-[var(--text-secondary)]">
                Ton de narration
              </label>
              <select
                id="vid-tone"
                value={tone}
                onChange={(e) => setTone(e.target.value as NarrationToneId)}
                className="studio-input w-full rounded-xl px-3 py-2 text-xs font-medium"
              >
                {NARRATION_TONES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Rendu images :</span>
              <button
                type="button"
                onClick={() => setImageQuality('ultra')}
                className={`cursor-pointer rounded-md px-2 py-1 text-xs font-medium ${
                  imageQuality === 'ultra'
                    ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] ring-1 ring-[#0d0d0d]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Ultra-réaliste
              </button>
              <button
                type="button"
                onClick={() => setImageQuality('standard')}
                className={`cursor-pointer rounded-md px-2 py-1 text-xs font-medium ${
                  imageQuality === 'standard'
                    ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] ring-1 ring-[#0d0d0d]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Rapide
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCreateStoryboard()}
              disabled={planningBusy || topic.trim().length < 6}
              className="btn-3d flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {planningBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Écriture du scénario…</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" aria-hidden="true" />
                  <span>Créer le scénario scène par scène</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: STORYBOARD & ASSET PIPELINE */}
      {step === 'storyboard' && scenes.length > 0 && (
        <div className="space-y-4">
          {/* Pipeline control bar */}
          <div className="card-3d flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={projectTitle}
                  maxLength={120}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  aria-label="Titre de la vidéo"
                  className="min-w-[200px] flex-1 bg-transparent font-display text-base font-semibold text-[var(--text-primary)] focus:outline-none"
                />
                <span className="font-mono-num rounded-md bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {formatTimecode(totalDurationSec)} / 5:00
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {scenes.length} scènes · {imagesReadyCount}/{scenes.length} images prêtes · {voicesReadyCount}/{scenes.length} voix off prêtes
              </p>
              {batchLog && (
                <p className="pt-1 text-xs font-medium text-[var(--accent-brand)]">{batchLog}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addBlankScene}
                className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ajouter scène</span>
              </button>

              {batchRunning ? (
                <button
                  type="button"
                  onClick={handleStopBatch}
                  className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#991b1b]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Arrêter</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleGenerateAllAssets()}
                  className="btn-3d flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tout générer (images + voix)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setStep('montage')}
                className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ouvrir le montage</span>
              </button>
            </div>
          </div>

          {/* Scenes list */}
          <div className="space-y-3">
            {scenes.map((scene, idx) => (
              <div
                key={scene.id}
                className="card-3d grid gap-4 rounded-2xl p-4 lg:grid-cols-[240px_1fr]"
              >
                {/* Media preview & individual controls */}
                <div className="space-y-2">
                  <div className="relative overflow-hidden rounded-xl bg-[var(--surface-raised)]">
                    {scene.imageDataUrl ? (
                      <img
                        src={scene.imageDataUrl}
                        alt={scene.title}
                        className={`w-full object-cover ${
                          format === '9:16' ? 'aspect-[9/16] max-h-[260px]' : 'aspect-video'
                        }`}
                      />
                    ) : (
                      <div
                        className={`flex w-full flex-col items-center justify-center gap-1.5 text-[var(--text-muted)] ${
                          format === '9:16' ? 'aspect-[9/16] max-h-[200px]' : 'aspect-video'
                        }`}
                      >
                        {scene.imageStatus === 'loading' ? (
                          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="h-5 w-5" aria-hidden="true" />
                        )}
                        <span className="text-[11px]">
                          {scene.imageStatus === 'loading' ? 'Rendu en cours…' : 'Image à générer'}
                        </span>
                      </div>
                    )}
                    <span className="font-mono-num absolute left-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[10.5px] font-medium text-white">
                      {idx + 1} · {scene.durationSec.toFixed(1).replace(/\.0$/, '')}s
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={scene.imageStatus === 'loading'}
                      onClick={() => void generateSceneImage(scene)}
                      className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
                    >
                      {scene.imageStatus === 'loading' ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : scene.imageDataUrl ? (
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{scene.imageDataUrl ? 'Régénérer' : 'Image'}</span>
                    </button>

                    <label className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]">
                      <Upload className="h-3 w-3" aria-hidden="true" />
                      <span>Importer</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadSceneImage(scene.id, e)}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={scene.audioStatus === 'loading' || scene.narration.trim().length < 3}
                      onClick={() => void generateSceneAudio(scene)}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
                    >
                      {scene.audioStatus === 'loading' ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : scene.audioUrl ? (
                        <Check className="h-3 w-3 text-[#16a34a]" aria-hidden="true" />
                      ) : (
                        <Mic className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{scene.audioUrl ? 'Voix prête' : 'Générer voix'}</span>
                    </button>
                  </div>

                  {scene.audioUrl && (
                    <audio controls src={scene.audioUrl} className="h-8 w-full" preload="metadata" />
                  )}

                  {scene.errorNote && (
                    <p className="text-[11px] font-medium text-[#b91c1c]">{scene.errorNote}</p>
                  )}
                </div>

                {/* Editable script & image prompt */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={scene.title}
                      maxLength={100}
                      onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                      className="min-w-[160px] flex-1 rounded-lg bg-[var(--surface-raised)] px-2.5 py-1.5 text-sm font-semibold text-[var(--text-primary)] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[var(--border-strong)]"
                    />
                    <div className="flex items-center gap-1">
                      <select
                        value={scene.motion}
                        aria-label="Mouvement caméra"
                        onChange={(e) => updateScene(scene.id, { motion: e.target.value as SceneMotion })}
                        className="studio-input rounded-lg px-2 py-1 text-[11px] font-medium"
                      >
                        {MOTION_OPTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveScene(scene.id, -1)}
                        aria-label="Monter la scène"
                        className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === scenes.length - 1}
                        onClick={() => moveScene(scene.id, 1)}
                        aria-label="Descendre la scène"
                        className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] disabled:opacity-30"
                      >
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteScene(scene.id)}
                        aria-label="Supprimer cette scène"
                        className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Voix off française
                    </label>
                    <textarea
                      rows={2}
                      maxLength={900}
                      value={scene.narration}
                      onChange={(e) => updateScene(scene.id, { narration: e.target.value })}
                      className="studio-input w-full resize-none rounded-xl px-3 py-2 text-xs leading-relaxed"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Sous-titre affiché
                      </label>
                      <input
                        type="text"
                        maxLength={140}
                        value={scene.caption}
                        onChange={(e) => updateScene(scene.id, { caption: e.target.value })}
                        className="studio-input w-full rounded-xl px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Durée ({scene.durationSec.toFixed(1).replace(/\.0$/, '')} s)
                      </label>
                      <input
                        type="range"
                        min={3}
                        max={35}
                        step={0.5}
                        value={scene.durationSec}
                        onChange={(e) =>
                          updateScene(scene.id, { durationSec: Number(e.target.value) })
                        }
                        className="w-full accent-[#0d0d0d]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Prompt d’image réaliste (anglais conseillé)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={700}
                      value={scene.imagePrompt}
                      onChange={(e) => updateScene(scene.id, { imagePrompt: e.target.value })}
                      className="studio-input w-full resize-none rounded-xl px-3 py-1.5 font-mono text-[11.5px] leading-relaxed"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 3: TIMELINE MONTAGE & EXPORT */}
      {step === 'montage' && scenes.length > 0 && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
            {/* Canvas Video Player */}
            <div className="card-3d overflow-hidden rounded-2xl">
              <div className="flex items-center justify-center bg-[#0d0d0d] p-3">
                <canvas
                  ref={canvasRef}
                  className={`w-auto rounded-lg ${
                    format === '9:16'
                      ? 'max-h-[480px] aspect-[9/16]'
                      : 'max-h-[440px] max-w-full aspect-video'
                  }`}
                />
              </div>

              {/* Transport controls */}
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] bg-white px-4 py-3">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, totalDurationSec)}
                  step={0.05}
                  value={playheadSec}
                  onChange={(e) => handleScrub(Number(e.target.value))}
                  aria-label="Position de lecture"
                  className="w-full cursor-pointer accent-[#0d0d0d]"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={() => void togglePlay()}
                      className="btn-3d flex h-9 w-9 cursor-pointer items-center justify-center rounded-full disabled:opacity-50"
                      aria-label={isPlaying ? 'Pause' : 'Lire'}
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-[1px]" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMuted((prev) => !prev)}
                      aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                    >
                      {isMuted ? (
                        <VolumeX className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <span className="font-mono-num text-xs font-medium text-[var(--text-primary)]">
                      {formatTimecode(playheadSec)} / {formatTimecode(totalDurationSec)}
                    </span>
                  </div>

                  <span className="text-xs text-[var(--text-muted)]">
                    Scène {currentSceneIndex + 1} sur {scenes.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Montage Settings & Export Panel */}
            <aside className="card-3d h-fit space-y-4 rounded-2xl p-4">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Réglages de montage
              </h2>

              <div className="space-y-1.5">
                <label htmlFor="tx-style" className="text-xs font-medium text-[var(--text-secondary)]">
                  Transition entre scènes
                </label>
                <select
                  id="tx-style"
                  value={transition}
                  onChange={(e) => setTransition(e.target.value as TransitionStyle)}
                  className="studio-input w-full rounded-xl px-3 py-2 text-xs font-medium"
                >
                  <option value="fade">Fondu enchaîné</option>
                  <option value="dip">Fondu au noir</option>
                  <option value="cut">Coupe franche</option>
                </select>
              </div>

              {transition !== 'cut' && (
                <div className="space-y-1">
                  <label className="text-xs text-[var(--text-secondary)]">
                    Durée transition ({transitionSec.toFixed(2)}s)
                  </label>
                  <input
                    type="range"
                    min={0.15}
                    max={1.0}
                    step={0.05}
                    value={transitionSec}
                    onChange={(e) => setTransitionSec(Number(e.target.value))}
                    className="w-full accent-[#0d0d0d]"
                  />
                </div>
              )}

              <div className="space-y-2 pt-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={showSubtitles}
                    onChange={(e) => setShowSubtitles(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0d0d0d]"
                  />
                  <span>Afficher les sous-titres</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={showTitleOverlay}
                    onChange={(e) => setShowTitleOverlay(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0d0d0d]"
                  />
                  <span>Titre d’ouverture (Scène 1)</span>
                </label>
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                {exporting ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
                      <span>Rendu en cours…</span>
                      <span className="font-mono-num">{exportProgress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-raised)]">
                      <div
                        className="h-full bg-[#0d0d0d] transition-all"
                        style={{ width: `${exportProgress}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        cancelExportRef.current = true;
                      }}
                      className="w-full cursor-pointer rounded-lg border border-[var(--border-subtle)] py-1.5 text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2]"
                    >
                      Annuler l’export
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleExportVideo()}
                    className="btn-3d flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Exporter la vidéo</span>
                  </button>
                )}

                {exportedUrl && (
                  <a
                    href={exportedUrl}
                    download={`${slugifyFilename(projectTitle, 'crescendo-video')}.${exportedExt}`}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#16a34a] bg-[#f0fdf4] px-3 py-2 text-xs font-semibold text-[#15803d] hover:bg-[#dcfce7]"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Télécharger .{exportedExt}</span>
                  </a>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadSrt}
                    className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                  >
                    <Subtitles className="h-3 w-3" aria-hidden="true" />
                    <span>Sous-titres .SRT</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadStoryboardJson}
                    className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                  >
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    <span>Projet .JSON</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>

          {/* Multi-track visual timeline */}
          <section className="card-3d space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Timeline multi-pistes
              </p>
              <button
                type="button"
                onClick={() => setStep('storyboard')}
                className="cursor-pointer text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Modifier les scènes
              </button>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="min-w-[640px] space-y-1.5">
                {/* Track 1: Images / Video clips */}
                <div className="flex items-stretch gap-1">
                  <div className="flex w-20 shrink-0 items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                    <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Images</span>
                  </div>
                  <div className="flex flex-1 gap-1">
                    {scenes.map((scene, idx) => {
                      const active = selectedScene?.id === scene.id;
                      const pct = Math.max(6, (scene.durationSec / Math.max(1, totalDurationSec)) * 100);
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => jumpToScene(idx)}
                          style={{ width: `${pct}%` }}
                          className={`group relative h-14 cursor-pointer overflow-hidden rounded-lg border text-left transition-all ${
                            active
                              ? 'border-[#0d0d0d] ring-2 ring-[#0d0d0d]/20'
                              : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          {scene.imageDataUrl ? (
                            <img
                              src={scene.imageDataUrl}
                              alt={scene.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-[var(--surface-raised)] text-[10px] text-[var(--text-muted)]">
                              S{idx + 1}
                            </div>
                          )}
                          <span className="absolute bottom-0.5 left-1 rounded bg-black/65 px-1 text-[9.5px] font-medium text-white">
                            {idx + 1}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Track 2: Voiceover */}
                <div className="flex items-center gap-1">
                  <div className="flex w-20 shrink-0 items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                    <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Voix off</span>
                  </div>
                  <div className="flex flex-1 gap-1">
                    {scenes.map((scene, idx) => {
                      const pct = Math.max(6, (scene.durationSec / Math.max(1, totalDurationSec)) * 100);
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => jumpToScene(idx)}
                          style={{ width: `${pct}%` }}
                          className={`h-7 cursor-pointer truncate rounded-md px-2 text-left text-[10.5px] font-medium transition-colors ${
                            scene.audioUrl
                              ? 'bg-[#e0f2fe] text-[#075985]'
                              : 'bg-[var(--surface-raised)] text-[var(--text-muted)]'
                          }`}
                        >
                          {scene.audioUrl ? `Voix ${idx + 1}` : 'Silence'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Track 3: Subtitles */}
                <div className="flex items-center gap-1">
                  <div className="flex w-20 shrink-0 items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                    <Subtitles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Titres</span>
                  </div>
                  <div className="flex flex-1 gap-1">
                    {scenes.map((scene, idx) => {
                      const pct = Math.max(6, (scene.durationSec / Math.max(1, totalDurationSec)) * 100);
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => jumpToScene(idx)}
                          style={{ width: `${pct}%` }}
                          className="h-6 cursor-pointer truncate rounded-md bg-[var(--surface-raised)] px-2 text-left text-[10px] text-[var(--text-secondary)] hover:bg-[var(--accent-soft)]"
                        >
                          {scene.caption || scene.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
