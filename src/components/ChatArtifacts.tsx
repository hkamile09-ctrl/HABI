import {
  Check,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Film,
  Layers,
  Mic,
  SearchCheck,
  Sparkles,
  CalendarClock,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { copyToClipboard, slugifyFilename } from '../lib/format';
import {
  type AspectRatioOption,
  NARRATION_TONES,
  type NarrationToneId,
  type TtsVoiceId,
} from '../lib/mediaConstants';
import { type AutopilotPlan } from './AIAutopilot';
import { type ChannelAudit } from './ChannelAuditStudio';
import { type ChannelKit } from './ChannelCreatorStudio';
import { type VideoScript } from './ShortScriptStudio';

export interface ImageArtifact {
  imageDataUrl: string;
  prompt: string;
  aspectRatio: AspectRatioOption;
  quality: 'ultra' | 'standard';
  imageSize: '1K' | '2K';
}

export interface OptimizeArtifact {
  networkId: string;
  variants: Array<{ tone: string; text: string; whyItWorks: string }>;
}

export interface VoiceoverArtifact {
  text: string;
  voice: TtsVoiceId;
  tone: NarrationToneId;
  language: string;
  audioUrl: string;
  sizeBytes: number;
}

function MiniCopyBtn({ text, label = 'Copier' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void copyToClipboard(text).then((ok) => {
          if (!ok) return;
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        });
      }}
      className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-[#16a34a]" aria-hidden="true" />
          <span>Copié</span>
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" aria-hidden="true" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

export function ImageArtifactCard({
  artifact,
  onUseInVideo,
}: {
  artifact: ImageArtifact;
  onUseInVideo: (artifact: ImageArtifact) => void;
}) {
  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = artifact.imageDataUrl;
    a.download = `${slugifyFilename(artifact.prompt, 'crescendo-image')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="w-full max-w-[560px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm">
      <div className="bg-[var(--surface-raised)]">
        <img
          src={artifact.imageDataUrl}
          alt={artifact.prompt}
          className="max-h-[460px] w-full object-contain"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-3.5 py-2.5">
        <span className="text-[11px] text-[var(--text-muted)]">
          {artifact.aspectRatio} · {artifact.quality === 'ultra' ? `Ultra ${artifact.imageSize}` : 'Rapide'}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownload}
            className="btn-3d flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>Télécharger</span>
          </button>
          <button
            type="button"
            onClick={() => onUseInVideo(artifact)}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
          >
            <Film className="h-3 w-3" aria-hidden="true" />
            <span>Animer en vidéo</span>
          </button>
          <MiniCopyBtn text={artifact.prompt} label="Prompt" />
        </div>
      </div>
    </div>
  );
}

export function ScriptArtifactCard({
  script,
  onOpenStudio,
}: {
  script: VideoScript;
  onOpenStudio: () => void;
}) {
  const fullText = [
    script.title,
    '',
    `Hook : ${script.hook}`,
    '',
    ...script.beats.map((b) => `[${b.timecode}] ${b.voiceover} (Écran : ${b.onScreenText})`),
    '',
    `CTA : ${script.cta}`,
  ].join('\n');

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--sidebar-bg)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Clapperboard className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
            {script.title}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <MiniCopyBtn text={fullText} />
          <button
            type="button"
            onClick={onOpenStudio}
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
          >
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            <span>Téléprompteur</span>
          </button>
        </div>
      </div>
      <div className="space-y-2.5 p-4 text-xs">
        <p className="rounded-lg bg-[var(--surface-raised)] px-3 py-2 font-medium text-[var(--text-primary)]">
          Accroche : {script.hook}
        </p>
        <div className="space-y-2">
          {script.beats.map((beat, idx) => (
            <div key={idx} className="flex gap-3">
              <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[var(--text-muted)]">
                {beat.timecode}
              </span>
              <div className="space-y-0.5">
                <p className="text-[var(--text-primary)]">{beat.voiceover}</p>
                {beat.onScreenText && (
                  <p className="text-[11px] text-[var(--text-muted)]">Écran : {beat.onScreenText}</p>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="border-t border-[var(--border-subtle)] pt-2 text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">CTA :</strong> {script.cta}
        </p>
      </div>
    </div>
  );
}

export function ChannelKitArtifactCard({
  kit,
  onOpenStudio,
}: {
  kit: ChannelKit;
  onOpenStudio: () => void;
}) {
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--sidebar-bg)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
            Kit de chaîne · {kit.nameIdeas[kit.selectedNameIndex]?.name ?? kit.niche}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenStudio}
          className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
        >
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          <span>Ouvrir le kit</span>
        </button>
      </div>
      <div className="space-y-3 p-4 text-xs">
        <p className="text-[var(--text-secondary)]">{kit.positioningSummary}</p>
        <div className="space-y-1.5">
          <p className="font-semibold text-[var(--text-primary)]">Noms proposés</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {kit.nameIdeas.slice(0, 4).map((n, i) => (
              <div key={i} className="rounded-lg bg-[var(--surface-raised)] px-3 py-2">
                <p className="font-semibold text-[var(--text-primary)]">{n.name}</p>
                <p className="font-mono-num text-[11px] text-[var(--text-muted)]">{n.handle}</p>
              </div>
            ))}
          </div>
        </div>
        {kit.platformBios.length > 0 && (
          <div className="space-y-1.5">
            <p className="font-semibold text-[var(--text-primary)]">Bios prêtes à publier</p>
            {kit.platformBios.slice(0, 2).map((b, i) => (
              <div key={i} className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {b.networkId}
                  </p>
                  <p className="text-[var(--text-primary)]">{b.description}</p>
                </div>
                <MiniCopyBtn text={b.description} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AuditArtifactCard({
  audit,
  onOpenStudio,
}: {
  audit: ChannelAudit;
  onOpenStudio: () => void;
}) {
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--sidebar-bg)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <SearchCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
            Audit · {audit.handleOrName || audit.topic}
          </p>
          <span className="font-mono-num shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]">
            {audit.score}/100
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenStudio}
          className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
        >
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          <span>Détails</span>
        </button>
      </div>
      <div className="space-y-3 p-4 text-xs">
        <p className="text-[var(--text-secondary)]">{audit.summary}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">Points forts</p>
            <ul className="list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
              {audit.strengths.slice(0, 3).map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">À corriger</p>
            <ul className="list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
              {audit.issues.slice(0, 3).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlanArtifactCard({
  plan,
  onOpenStudio,
}: {
  plan: AutopilotPlan;
  onOpenStudio: () => void;
}) {
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--sidebar-bg)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
            {plan.title || `Plan éditorial · ${plan.durationDays ?? 30} jours`}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenStudio}
          className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
        >
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
          <span>Calendrier complet</span>
        </button>
      </div>
      <div className="space-y-2.5 p-4 text-xs">
        <p className="text-[var(--text-secondary)]">{plan.positioning}</p>
        <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
          {plan.calendar.slice(0, 5).map((item, i) => (
            <div key={i} className="flex items-start justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <p className="font-medium text-[var(--text-primary)]">
                  {item.day} · {item.format} — {item.hook}
                </p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">{item.cta}</p>
              </div>
              <span className="shrink-0 text-[10.5px] uppercase text-[var(--text-muted)]">
                {item.networkId}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function OptimizeArtifactCard({ artifact }: { artifact: OptimizeArtifact }) {
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--sidebar-bg)] px-4 py-2.5">
        <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
          3 variantes optimisées ({artifact.networkId})
        </p>
      </div>
      <div className="divide-y divide-[var(--border-subtle)]">
        {artifact.variants.map((v, i) => (
          <div key={i} className="space-y-1.5 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text-primary)]">{v.tone}</span>
              <MiniCopyBtn text={v.text} />
            </div>
            <p className="whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">{v.text}</p>
            <p className="text-[11px] text-[var(--text-muted)]">{v.whyItWorks}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const VO_SPEEDS = [0.85, 1, 1.15, 1.25] as const;

export function VoiceoverArtifactCard({
  artifact,
  onOpenStudio,
  onSendToVideo,
}: {
  artifact: VoiceoverArtifact;
  onOpenStudio?: (artifact: VoiceoverArtifact) => void;
  onSendToVideo?: (topic: string) => void;
}) {
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const toneLabel =
    NARRATION_TONES.find((t) => t.id === artifact.tone)?.label ?? artifact.tone;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, artifact.audioUrl]);

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = artifact.audioUrl;
    a.setAttribute('download', `${slugifyFilename(artifact.text.slice(0, 36), 'voix-off')}.wav`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--sidebar-bg)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Mic className="h-4 w-4 shrink-0 text-[#c96442]" aria-hidden="true" />
          <p className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
            Voix off · {artifact.voice}
          </p>
        </div>
        <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
          {toneLabel} · {artifact.language} · {Math.max(1, Math.round(artifact.sizeBytes / 1024))} Ko
        </span>
      </div>

      <div className="space-y-4 p-4">
        <audio
          ref={audioRef}
          controls
          src={artifact.audioUrl}
          className="w-full"
          onPlay={() => {
            if (audioRef.current) audioRef.current.playbackRate = playbackRate;
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#f4f2eb] p-1">
            {VO_SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setPlaybackRate(sp)}
                className={`cursor-pointer rounded-md px-2 py-0.5 font-mono-num text-[11px] font-medium transition-colors ${
                  playbackRate === sp
                    ? 'bg-white text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sp}×
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <MiniCopyBtn text={artifact.text} label="Script" />
            <button
              type="button"
              onClick={handleDownload}
              className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#141413] px-2.5 py-1 text-[11px] font-medium text-[#faf9f5] transition-colors hover:bg-[#2c2b28]"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>Télécharger WAV</span>
            </button>
          </div>
        </div>

        <p className="max-h-40 overflow-y-auto rounded-xl bg-[#faf9f5] p-3 font-display text-sm leading-6 text-[var(--text-secondary)]">
          {artifact.text}
        </p>

        {(onOpenStudio || onSendToVideo) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
            {onOpenStudio && (
              <button
                type="button"
                onClick={() => onOpenStudio(artifact)}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[#f4f2eb]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ouvrir dans Studio voix off</span>
              </button>
            )}
            {onSendToVideo && (
              <button
                type="button"
                onClick={() => onSendToVideo(artifact.text.slice(0, 360))}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[#f4f2eb] px-3 py-1.5 text-[11.5px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[#eae7dc]"
              >
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Créer la vidéo</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

