import {
  ArrowUp,
  Box,
  CalendarClock,
  Check,
  Clapperboard,
  Copy,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageCircle,
  Mic,
  PanelRightOpen,
  Plus,
  RotateCcw,
  SearchCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { Fragment, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { type CampaignObjective, type NetworkId } from '../data/networks';
import { copyToClipboard } from '../lib/format';
import {
  type AspectRatioOption,
  NARRATION_TONES,
  type NarrationToneId,
  type TtsVoiceId,
  type VideoFormat,
  type VisualStyleId,
  VOICE_OPTIONS,
} from '../lib/mediaConstants';
import { type AutopilotPlan } from './AIAutopilot';
import { type ChannelAudit } from './ChannelAuditStudio';
import { type ChannelKit } from './ChannelCreatorStudio';
import {
  AuditArtifactCard,
  ChannelKitArtifactCard,
  type ImageArtifact,
  ImageArtifactCard,
  type OptimizeArtifact,
  OptimizeArtifactCard,
  PlanArtifactCard,
  ScriptArtifactCard,
  type VoiceoverArtifact,
  VoiceoverArtifactCard,
} from './ChatArtifacts';
import { type ChatVideoArtifact, ChatVideoCard, type ChatVideoScene } from './ChatVideoCard';
import { type StudioView } from './FloatingSidebar';
import { type ShortVideoNetwork, type VideoScript } from './ShortScriptStudio';

export type ChatMode =
  | 'chat'
  | 'video'
  | 'voiceover'
  | 'image'
  | 'kit'
  | 'audit'
  | 'script'
  | 'plan'
  | 'optimize';

export type ChatArtifact =
  | { kind: 'video'; data: ChatVideoArtifact }
  | { kind: 'voiceover'; data: VoiceoverArtifact }
  | { kind: 'image'; data: ImageArtifact }
  | { kind: 'script'; data: VideoScript }
  | { kind: 'kit'; data: ChannelKit }
  | { kind: 'audit'; data: ChannelAudit }
  | { kind: 'plan'; data: AutopilotPlan }
  | { kind: 'optimize'; data: OptimizeArtifact };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  mode?: ChatMode;
  artifact?: ChatArtifact;
}

export interface ChatThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

interface ChatStudioProps {
  thread: ChatThread | null;
  requestedMode: ChatMode;
  modeNonce: number;
  selectedNetworks: NetworkId[];
  objective: CampaignObjective;
  onUpdateThread: (thread: ChatThread) => void;
  onSaveKit: (kit: ChannelKit) => void;
  onSaveAudit: (audit: ChannelAudit) => void;
  onSaveScript: (script: VideoScript) => void;
  onSavePlan: (plan: AutopilotPlan) => void;
  onOpenStudio: (view: Exclude<StudioView, 'chat'>) => void;
  onOpenVideoInFullEditor: (artifact: ChatVideoArtifact) => void;
  onSendImageToVideo: (img: ImageArtifact) => void;
  onOpenVoiceoverStudio?: (artifact: VoiceoverArtifact) => void;
  onSendVoiceoverToVideo?: (topic: string) => void;
}

const TOOL_MODES: {
  id: Exclude<ChatMode, 'chat'>;
  label: string;
  shortLabel: string;
  placeholder: string;
  heading: string;
  icon: typeof Film;
  starters: string[];
}[] = [
  {
    id: 'video',
    label: 'Vidéo explicative (5 min max)',
    shortLabel: 'Vidéo 5 min',
    placeholder: 'Décrivez la vidéo explicative à créer (ex. : Comment fonctionne l’IA en 2 min)…',
    heading: 'Quelle vidéo explicative créons-nous ?',
    icon: Film,
    starters: [
      'Comment fonctionne l’énergie solaire en 1 minute',
      'L’histoire du café depuis l’Éthiopie en 2 minutes',
      '5 habitudes financières clés en 90 secondes',
      'Comprendre la photosynthèse simplement en 60 secondes',
    ],
  },
  {
    id: 'voiceover',
    label: 'Voix off réaliste (WAV)',
    shortLabel: 'Voix off',
    placeholder: 'Collez ou écrivez le texte à lire en voix off naturelle…',
    heading: 'Quel texte transformons-nous en voix off ?',
    icon: Mic,
    starters: [
      'Bienvenue sur notre chaîne ! Aujourd’hui, trois astuces simples pour mieux filmer avec votre téléphone.',
      'Bien avant l’invention de la montre, les navigateurs lisaient la hauteur du soleil pour traverser les océans.',
      'Tu publies toutes les semaines mais tes vues stagnent ? Commence par changer tes trois premières secondes.',
    ],
  },
  {
    id: 'image',
    label: 'Image ultra-réaliste',
    shortLabel: 'Image',
    placeholder: 'Décrivez l’image réaliste à générer (sujet, décor, lumière)…',
    heading: 'Quelle image souhaitez-vous créer ?',
    icon: ImageIcon,
    starters: [
      'Barista versant un latte dans un café lumineux au lever du soleil',
      'Vue aérienne réaliste d’une ville moderne verte au crépuscule',
      'Chercheuse en laboratoire observant une plante, lumière cinéma',
      'Studio minimaliste bois clair, tasse de café et carnet ouvert',
    ],
  },
  {
    id: 'kit',
    label: 'Créer une chaîne',
    shortLabel: 'Chaîne',
    placeholder: 'Décrivez la niche et l’audience de votre future chaîne…',
    heading: 'Créons l’identité complète de votre chaîne',
    icon: Layers,
    starters: [
      'Chaîne YouTube de vulgarisation tech en français',
      'Compte Instagram de recettes africaines rapides',
      'Chaîne TikTok de conseils business pour débutants',
      'Profil LinkedIn sur l’automatisation et la productivité',
    ],
  },
  {
    id: 'audit',
    label: 'Audit de chaîne',
    shortLabel: 'Audit',
    placeholder: 'Indiquez votre @nom, réseau et ce que vous publiez actuellement…',
    heading: 'Quelle chaîne souhaitez-vous auditer ?',
    icon: SearchCheck,
    starters: [
      '@cuisine_rapide sur Instagram, recettes maison en 30s',
      '@tech_claire sur YouTube, tutoriels IA et outils web',
      '@atelier_bois sur TikTok, créations artisanales',
      'Ma page LinkedIn dédiée au coaching carrière',
    ],
  },
  {
    id: 'script',
    label: 'Script vidéo court',
    shortLabel: 'Script',
    placeholder: 'Sujet du Reel, Short ou TikTok à scripter…',
    heading: 'Quel script court préparons-nous ?',
    icon: Clapperboard,
    starters: [
      '3 erreurs qui bloquent votre visibilité sur TikTok',
      'Comment filmer une belle vidéo avec un smartphone',
      'Astuce simple pour doubler son temps de lecture',
      'Idée de vidéo virale autour d’un café matinal',
    ],
  },
  {
    id: 'plan',
    label: 'Plan éditorial 30 jours',
    shortLabel: 'Plan 30j',
    placeholder: 'Décrivez votre thématique pour générer un plan complet…',
    heading: 'Planifions vos 30 prochains jours de contenu',
    icon: CalendarClock,
    starters: [
      'Studio photo et montage vidéo pour entrepreneurs',
      'Marque de vêtements minimalistes en Afrique de l’Ouest',
      'Chaîne éducative sur les finances personnelles',
      'Compte de bien-être et routine matinale',
    ],
  },
  {
    id: 'optimize',
    label: 'Optimiser une publication',
    shortLabel: 'Optimiser',
    placeholder: 'Collez votre brouillon de post à réécrire en 3 variantes…',
    heading: 'Collez le texte que vous voulez améliorer',
    icon: Sparkles,
    starters: [
      'J’ai lancé mon nouveau projet cette semaine, venez voir !',
      'Voici 3 conseils pour mieux gérer votre temps au travail.',
      'Pourquoi il faut rester régulier quand on débute une chaîne.',
      'Nouvelle vidéo en ligne sur mon compte, abonnez-vous.',
    ],
  },
];

const DEFAULT_STARTERS = [
  'Crée une vidéo explicative de 1 minute sur l’IA',
  'Génère une image réaliste d’un studio créatif',
  'Propose des idées de noms de chaîne YouTube',
  'Fais un plan de contenu sur 30 jours',
];

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function buildThreadTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 44) return cleaned;
  return `${cleaned.slice(0, 44).trimEnd()}…`;
}

function detectIntentFromPrompt(
  raw: string,
  currentMode: ChatMode
): { mode: ChatMode; durationSec?: number; format?: VideoFormat } {
  if (currentMode !== 'chat') return { mode: currentMode };
  const lower = raw.toLowerCase();

  // Video intent
  if (/(cr[ée]e|fais|g[ée]n[èe]re|produis|r[ée]alise).{0,25}(vid[ée]o|documentaire|explicatif)/i.test(lower)) {
    let durationSec = 60;
    const minMatch = lower.match(/(\d)\s*(min|minute)/);
    const secMatch = lower.match(/(\d{2,3})\s*(s|sec|seconde)/);
    if (minMatch) {
      durationSec = Math.min(300, Math.max(30, Number(minMatch[1]) * 60));
    } else if (secMatch) {
      durationSec = Math.min(300, Math.max(30, Number(secMatch[1])));
    }
    const format: VideoFormat = /9:16|vertical|tiktok|reel|short/i.test(lower) ? '9:16' : '16:9';
    return { mode: 'video', durationSec, format };
  }

  // Voiceover intent
  if (
    /(g[ée]n[èe]re|cr[ée]e|fais|produis|enregistre|transforme).{0,25}(voix[\s-]?off|narration|audio)/i.test(lower) ||
    /^lis\s+(ce\s+texte|le\s+texte|ça|ceci)/i.test(lower)
  ) {
    return { mode: 'voiceover' };
  }

  // Image intent
  if (/(cr[ée]e|fais|g[ée]n[èe]re|dessine|photographie).{0,25}(image|photo|visuel|illustration)/i.test(lower)) {
    return { mode: 'image' };
  }

  return { mode: 'chat' };
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-[var(--text-primary)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="rounded-md bg-[var(--surface-raised)] px-1.5 py-0.5 font-mono text-[13px] text-[var(--text-primary)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key++} className="italic">{token.slice(1, -1)}</em>);
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#f4f2eb]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[#eceae0] px-3.5 py-1.5">
        <span className="font-mono text-[11px] font-medium text-[var(--text-secondary)]">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopyCode()}
          className="flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#16a34a]" aria-hidden="true" />
              <span>Copié</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copier</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-[var(--text-primary)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MarkdownContent({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split('\n');
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(<CodeBlock key={key++} code={codeLines.join('\n')} language={lang} />);
      continue;
    }

    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push(<hr key={key++} className="my-4 border-[var(--border-subtle)]" />);
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = renderInline(headingMatch[2]);
      blocks.push(
        level === 1 ? (
          <h2 key={key++} className="mb-2 mt-5 text-lg font-semibold text-[var(--text-primary)] first:mt-0">
            {content}
          </h2>
        ) : level === 2 ? (
          <h3 key={key++} className="mb-2 mt-4 text-base font-semibold text-[var(--text-primary)] first:mt-0">
            {content}
          </h3>
        ) : (
          <h4 key={key++} className="mb-1.5 mt-3 text-[15px] font-semibold text-[var(--text-primary)] first:mt-0">
            {content}
          </h4>
        )
      );
      i++;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={key++} className="my-2.5 list-disc space-y-1.5 pl-5 text-[15px] leading-7">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={key++} className="my-2.5 list-decimal space-y-1.5 pl-5 text-[15px] leading-7">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('```') ||
        /^#{1,3}\s+/.test(next) ||
        /^[-*•]\s+/.test(next) ||
        /^\d+[.)]\s+/.test(next) ||
        /^[-*_]{3,}$/.test(next)
      ) {
        break;
      }
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={key++} className="my-2.5 text-[15px] leading-7 text-[var(--text-primary)] first:mt-0 last:mb-0">
        {paraLines.map((pl, idx) => (
          <Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(pl)}
          </Fragment>
        ))}
      </p>
    );
  }

  return <div className="claude-prose space-y-0.5">{blocks}</div>;
}

function ClaudeSunburstMark({ size = 34 }: { size?: number }) {
  const rays = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {rays.map((deg, idx) => (
        <rect
          key={deg}
          x="18.3"
          y={idx % 2 === 0 ? '3.5' : '6.5'}
          width="3.4"
          height={idx % 2 === 0 ? '13.5' : '10.5'}
          rx="1.7"
          fill="#c96442"
          transform={`rotate(${deg} 20 20)`}
        />
      ))}
      <circle cx="20" cy="20" r="3.4" fill="#c96442" />
    </svg>
  );
}

const ARTIFACT_LABELS: Record<ChatArtifact['kind'], string> = {
  video: 'Vidéo explicative',
  voiceover: 'Voix off WAV',
  image: 'Image réaliste',
  script: 'Script vidéo court',
  kit: 'Kit de chaîne',
  audit: 'Audit de chaîne',
  plan: 'Plan éditorial',
  optimize: 'Optimisation de post',
};

export function ChatStudio({
  thread,
  requestedMode,
  modeNonce,
  selectedNetworks,
  objective,
  onUpdateThread,
  onSaveKit,
  onSaveAudit,
  onSaveScript,
  onSavePlan,
  onOpenStudio,
  onOpenVideoInFullEditor,
  onSendImageToVideo,
  onOpenVoiceoverStudio,
  onSendVoiceoverToVideo,
}: ChatStudioProps) {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<ChatMode>(requestedMode);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);

  // Compact inline tool options (shown only when a creation mode is active)
  const [videoDurationSec, setVideoDurationSec] = useState(60);
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('16:9');
  const [videoVoice, setVideoVoice] = useState<TtsVoiceId>('Charon');
  const [voiceoverVoice, setVoiceoverVoice] = useState<TtsVoiceId>('Charon');
  const [voiceoverTone, setVoiceoverTone] = useState<NarrationToneId>('educatif');
  const [visualStyle] = useState<VisualStyleId>('photorealistic');
  const [tone] = useState<NarrationToneId>('educatif');
  const [imageAspect, setImageAspect] = useState<AspectRatioOption>('16:9');
  const [imageQuality, setImageQuality] = useState<'ultra' | 'standard'>('ultra');
  const [scriptNetwork, setScriptNetwork] = useState<ShortVideoNetwork>('tiktok');
  const [scriptDuration, setScriptDuration] = useState<15 | 30 | 60>(30);
  const [planDays, setPlanDays] = useState<14 | 30>(30);

  // Generation state
  const [isBusy, setIsBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [busyThreadId, setBusyThreadId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [artifactMsgId, setArtifactMsgId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const copiedTimerRef = useRef<number | null>(null);
  const threadRef = useRef<ChatThread | null>(thread);
  threadRef.current = thread;

  const messages = thread?.messages ?? [];
  const hasMessages = messages.length > 0 || (isBusy && busyThreadId === thread?.id);
  const activeToolMeta = TOOL_MODES.find((t) => t.id === mode) ?? null;

  // Sync mode when sidebar requests a creation mode
  useEffect(() => {
    setMode(requestedMode);
    setToolsMenuOpen(false);
    setErrorMsg('');
    setArtifactMsgId(null);
    textareaRef.current?.focus();
  }, [requestedMode, modeNonce]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !shouldAutoScrollRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, streamingText, errorMsg, isBusy]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    shouldAutoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const updateArtifactInMessage = (messageId: string, nextArtifact: ChatArtifact) => {
    const cur = threadRef.current;
    if (!cur) return;
    onUpdateThread({
      ...cur,
      updatedAt: new Date().toISOString(),
      messages: cur.messages.map((m) =>
        m.id === messageId ? { ...m, artifact: nextArtifact } : m
      ),
    });
  };

  const appendAssistantMessage = (
    targetThread: ChatThread,
    history: ChatMessage[],
    text: string,
    msgMode: ChatMode,
    artifact?: ChatArtifact
  ) => {
    const assistantMsg: ChatMessage = {
      id: createId('msg'),
      role: 'assistant',
      text,
      mode: msgMode,
      artifact,
      createdAt: new Date().toISOString(),
    };
    onUpdateThread({
      ...targetThread,
      updatedAt: new Date().toISOString(),
      messages: [...history, assistantMsg],
    });
    if (artifact) {
      setArtifactMsgId(assistantMsg.id);
    }
  };

  const runChatStream = async (
    targetThread: ChatThread,
    history: ChatMessage[],
    controller: AbortController
  ) => {
    let accumulated = '';
    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: history.map((m) => ({ role: m.role, text: m.text })),
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      let serverErr = 'Impossible d’obtenir une réponse.';
      try {
        const j = (await response.json()) as { error?: string };
        if (j?.error) serverErr = j.error;
      } catch {
        // ignore
      }
      throw new Error(serverErr);
    }
    if (!response.body) throw new Error('Flux de réponse vide.');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const chunk of parts) {
        for (const line of chunk.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const payload = JSON.parse(jsonStr) as { text?: string; error?: string };
            if (payload.error) throw new Error(payload.error);
            if (payload.text) {
              accumulated += payload.text;
              setStreamingText(accumulated);
            }
          } catch (parseErr) {
            if (parseErr instanceof SyntaxError) continue;
            throw parseErr;
          }
        }
      }
    }

    if (accumulated.trim().length > 0) {
      appendAssistantMessage(targetThread, history, accumulated.trim(), 'chat');
    }
  };

  const executePrompt = async (
    targetThread: ChatThread,
    history: ChatMessage[],
    rawPrompt: string,
    effectiveMode: ChatMode,
    overrideVideo?: { durationSec?: number; format?: VideoFormat }
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsBusy(true);
    setBusyThreadId(targetThread.id);
    setStreamingText('');
    setErrorMsg('');
    shouldAutoScrollRef.current = true;

    const nets = selectedNetworks.length > 0 ? selectedNetworks : (['youtube', 'instagram', 'tiktok'] as NetworkId[]);

    try {
      if (effectiveMode === 'video') {
        const dur = overrideVideo?.durationSec ?? videoDurationSec;
        const fmt = overrideVideo?.format ?? videoFormat;
        setBusyLabel('Conception du scénario scène par scène…');
        const resp = await fetch('/api/ai/explainer-plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: rawPrompt,
            durationSec: dur,
            aspectRatio: fmt,
            visualStyle,
            tone,
          }),
          signal: controller.signal,
        });
        const data = (await resp.json()) as {
          title?: string;
          summary?: string;
          scenes?: ChatVideoScene[];
          error?: string;
        };
        if (!resp.ok || !Array.isArray(data.scenes) || data.scenes.length === 0) {
          throw new Error(data.error || 'Impossible de créer le scénario vidéo.');
        }
        const artifact: ChatVideoArtifact = {
          title: data.title || rawPrompt.slice(0, 80),
          summary: data.summary || '',
          format: fmt,
          visualStyle,
          voice: videoVoice,
          tone,
          quality: imageQuality,
          scenes: data.scenes.map((s) => ({ ...s, imageStatus: 'idle', audioStatus: 'idle' })),
        };
        appendAssistantMessage(
          targetThread,
          history,
          `Voici votre découpage vidéo (**${artifact.scenes.length} scènes**). Cliquez sur **Tout générer (images + voix off)** ci-dessous puis passez à l’onglet **Montage** pour prévisualiser et exporter.`,
          'video',
          { kind: 'video', data: artifact }
        );
      } else if (effectiveMode === 'voiceover') {
        setBusyLabel('Génération de la voix off…');
        const cleanedText = rawPrompt
          .replace(
            /^(g[ée]n[èe]re|cr[ée]e|fais|produis|enregistre|transforme)\s+(moi\s+)?(une?\s+)?(voix[\s-]?off|narration|audio)\s*(:|pour|de|avec|sur|du texte)?\s*/i,
            ''
          )
          .replace(/^lis\s+(ce\s+texte|le\s+texte|ça|ceci)\s*:?\s*/i, '')
          .trim();
        const textToSpeak = (cleanedText.length >= 4 ? cleanedText : rawPrompt).slice(0, 4500);
        const resp = await fetch('/api/ai/voiceover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: textToSpeak,
            voice: voiceoverVoice,
            tone: voiceoverTone,
            language: 'fr-FR',
          }),
          signal: controller.signal,
        });
        if (!resp.ok) {
          let errMsg = 'Impossible de générer la voix off.';
          try {
            const j = (await resp.json()) as { error?: string };
            if (j?.error) errMsg = j.error;
          } catch {
            // ignore
          }
          throw new Error(errMsg);
        }
        const blob = await resp.blob();
        if (blob.size < 100) {
          throw new Error('Le fichier audio retourné est vide. Réessayez.');
        }
        const audioUrl = URL.createObjectURL(blob);
        appendAssistantMessage(
          targetThread,
          history,
          `Votre voix off (**${voiceoverVoice}**) est prête. Écoutez-la ou téléchargez le fichier WAV dans le panneau à droite.`,
          'voiceover',
          {
            kind: 'voiceover',
            data: {
              text: textToSpeak,
              voice: voiceoverVoice,
              tone: voiceoverTone,
              language: 'fr-FR',
              audioUrl,
              sizeBytes: blob.size,
            },
          }
        );
      } else if (effectiveMode === 'image') {
        setBusyLabel('Création de l’image photoréaliste…');
        const resp = await fetch('/api/ai/realistic-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: rawPrompt,
            aspectRatio: imageAspect,
            style: visualStyle,
            quality: imageQuality,
            imageSize: imageQuality === 'ultra' ? '2K' : '1K',
            enhanceRealism: true,
          }),
          signal: controller.signal,
        });
        const data = (await resp.json()) as { imageDataUrl?: string; error?: string };
        if (!resp.ok || !data.imageDataUrl) {
          throw new Error(data.error || 'Impossible de générer l’image.');
        }
        appendAssistantMessage(
          targetThread,
          history,
          'Voici votre image générée :',
          'image',
          {
            kind: 'image',
            data: {
              imageDataUrl: data.imageDataUrl,
              prompt: rawPrompt,
              aspectRatio: imageAspect,
              quality: imageQuality,
              imageSize: imageQuality === 'ultra' ? '2K' : '1K',
            },
          }
        );
      } else if (effectiveMode === 'script') {
        setBusyLabel('Rédaction du script minuté…');
        const resp = await fetch('/api/ai/short-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: rawPrompt,
            networkId: scriptNetwork,
            durationSec: scriptDuration,
            tone: 'dynamique',
          }),
          signal: controller.signal,
        });
        const data = (await resp.json()) as Omit<VideoScript, 'id' | 'createdAt' | 'topic' | 'networkId' | 'durationSec' | 'tone'> & { error?: string };
        if (!resp.ok || !data.title) {
          throw new Error(data.error || 'Impossible de générer le script.');
        }
        const script: VideoScript = {
          id: createId('script'),
          createdAt: new Date().toISOString(),
          topic: rawPrompt,
          networkId: scriptNetwork,
          durationSec: scriptDuration,
          tone: 'dynamique',
          title: data.title,
          hook: data.hook,
          beats: data.beats ?? [],
          cta: data.cta,
          caption: data.caption,
          hashtags: data.hashtags,
          filmingTips: data.filmingTips ?? [],
        };
        onSaveScript(script);
        appendAssistantMessage(
          targetThread,
          history,
          'Voici votre script prêt à tourner (enregistré dans votre studio) :',
          'script',
          { kind: 'script', data: script }
        );
      } else if (effectiveMode === 'kit') {
        setBusyLabel('Création du kit de chaîne…');
        const resp = await fetch('/api/ai/channel-kit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            niche: rawPrompt,
            region: 'Francophone',
            tone: 'professionnel',
            networks: nets,
          }),
          signal: controller.signal,
        });
        const data = (await resp.json()) as Partial<ChannelKit> & { error?: string };
        if (!resp.ok || !Array.isArray(data.nameIdeas)) {
          throw new Error(data.error || 'Impossible de créer le kit de chaîne.');
        }
        const kit: ChannelKit = {
          id: createId('kit'),
          createdAt: new Date().toISOString(),
          niche: rawPrompt,
          region: 'Francophone',
          tone: 'professionnel',
          networks: nets,
          selectedNameIndex: 0,
          tagline: data.tagline ?? '',
          positioningSummary: data.positioningSummary ?? '',
          nameIdeas: data.nameIdeas,
          platformBios: data.platformBios ?? [],
          seoKeywords: data.seoKeywords ?? [],
          channelTags: data.channelTags ?? [],
          hashtags: data.hashtags ?? [],
          contentPillars: data.contentPillars ?? [],
          visualDirection: data.visualDirection ?? {
            palette: 'Minimaliste noir et blanc',
            avatarIdea: 'Monogramme épuré',
            bannerIdea: 'Bannière sobre centrée sur la promesse',
          },
          launchChecklist: data.launchChecklist ?? [],
          completedChecks: [],
        };
        onSaveKit(kit);
        appendAssistantMessage(
          targetThread,
          history,
          'Votre kit de chaîne est prêt et sauvegardé :',
          'kit',
          { kind: 'kit', data: kit }
        );
      } else if (effectiveMode === 'audit') {
        setBusyLabel('Analyse et audit de la chaîne…');
        const resp = await fetch('/api/ai/channel-audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            handleOrName: rawPrompt.slice(0, 120),
            networkId: nets[0] ?? 'instagram',
            topic: rawPrompt,
            currentBio: '',
          }),
          signal: controller.signal,
        });
        const data = (await resp.json()) as Partial<ChannelAudit> & { error?: string };
        if (!resp.ok || typeof data.score !== 'number') {
          throw new Error(data.error || 'Impossible de réaliser l’audit.');
        }
        const audit: ChannelAudit = {
          id: createId('audit'),
          createdAt: new Date().toISOString(),
          handleOrName: rawPrompt.slice(0, 80),
          networkId: nets[0] ?? 'instagram',
          topic: rawPrompt,
          currentBio: '',
          score: data.score,
          summary: data.summary ?? '',
          strengths: data.strengths ?? [],
          issues: data.issues ?? [],
          rewrittenBio: data.rewrittenBio ?? '',
          quickWins: data.quickWins ?? [],
          contentAngles: data.contentAngles ?? [],
        };
        onSaveAudit(audit);
        appendAssistantMessage(
          targetThread,
          history,
          'Voici le diagnostic complet de votre chaîne :',
          'audit',
          { kind: 'audit', data: audit }
        );
      } else if (effectiveMode === 'plan') {
        setBusyLabel(`Élaboration du plan sur ${planDays} jours…`);
        const resp = await fetch('/api/ai/autopilot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic: rawPrompt,
            handle: '',
            objective,
            durationDays: planDays,
            networks: nets,
          }),
          signal: controller.signal,
        });
        const data = (await resp.json()) as Partial<AutopilotPlan> & { error?: string };
        if (!resp.ok || !Array.isArray(data.calendar)) {
          throw new Error(data.error || 'Impossible de générer le plan.');
        }
        const plan: AutopilotPlan = {
          id: createId('plan'),
          createdAt: new Date().toISOString(),
          topic: rawPrompt,
          handle: '',
          durationDays: planDays,
          objective,
          title: data.title ?? `Plan ${planDays} jours`,
          positioning: data.positioning ?? '',
          optimizedBio: data.optimizedBio ?? '',
          pinnedComment: data.pinnedComment ?? '',
          recommendedIntensity: data.recommendedIntensity ?? 4,
          allocations: data.allocations ?? [],
          calendar: data.calendar,
          engagementRoutines: data.engagementRoutines ?? [],
          completedIndices: [],
        };
        onSavePlan(plan);
        appendAssistantMessage(
          targetThread,
          history,
          `Voici votre plan éditorial sur **${planDays} jours** (sauvegardé dans votre studio) :`,
          'plan',
          { kind: 'plan', data: plan }
        );
      } else if (effectiveMode === 'optimize') {
        setBusyLabel('Optimisation en 3 variantes…');
        const net = nets[0] ?? 'instagram';
        const resp = await fetch('/api/ai/optimize-post', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ draft: rawPrompt, networkId: net, objective }),
          signal: controller.signal,
        });
        const data = (await resp.json()) as {
          variants?: Array<{ tone: string; text: string; whyItWorks: string }>;
          error?: string;
        };
        if (!resp.ok || !Array.isArray(data.variants)) {
          throw new Error(data.error || 'Impossible d’optimiser cette publication.');
        }
        appendAssistantMessage(
          targetThread,
          history,
          'Voici 3 variantes optimisées prêtes à copier :',
          'optimize',
          { kind: 'optimize', data: { networkId: net, variants: data.variants } }
        );
      } else {
        setBusyLabel('');
        await runChatStream(targetThread, history, controller);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Une erreur est survenue. Réessayez dans un instant.'
        );
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsBusy(false);
      setBusyLabel('');
      setStreamingText('');
      setBusyThreadId(null);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const raw = (overrideText ?? input).trim();
    if (!raw || isBusy) return;

    const detected = detectIntentFromPrompt(raw, mode);
    const effectiveMode = detected.mode;

    const now = new Date().toISOString();
    const userMessage: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      text: raw.slice(0, 3000),
      mode: effectiveMode,
      createdAt: now,
    };

    const nextMessages = [...messages, userMessage];
    const nextThread: ChatThread = thread
      ? {
          ...thread,
          title: thread.messages.length === 0 ? buildThreadTitle(raw) : thread.title,
          updatedAt: now,
          messages: nextMessages,
        }
      : {
          id: createId('chat'),
          title: buildThreadTitle(raw),
          updatedAt: now,
          messages: nextMessages,
        };

    setInput('');
    onUpdateThread(nextThread);
    await executePrompt(nextThread, nextMessages, raw, effectiveMode, {
      durationSec: detected.durationSec,
      format: detected.format,
    });
  };

  const handleRegenerate = async () => {
    if (!thread || isBusy || messages.length === 0) return;
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const lastUser = messages[lastUserIdx];
    const trimmed = messages.slice(0, lastUserIdx + 1);
    const updated: ChatThread = {
      ...thread,
      updatedAt: new Date().toISOString(),
      messages: trimmed,
    };
    onUpdateThread(updated);
    await executePrompt(updated, trimmed, lastUser.text, lastUser.mode ?? mode);
  };

  const handleCopy = async (id: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setCopiedId(id);
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedId(null), 1600);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const composerElement = (
    <div className="gpt-composer relative rounded-[26px] px-3.5 pb-2.5 pt-3">
      {/* Active mode inline options (compact, ChatGPT-style) */}
      {activeToolMeta && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5 px-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0d0d0d] px-2.5 py-1 text-[11px] font-medium text-white">
            <activeToolMeta.icon className="h-3 w-3" aria-hidden="true" />
            <span>{activeToolMeta.shortLabel}</span>
            <button
              type="button"
              onClick={() => setMode('chat')}
              aria-label="Revenir à la discussion libre"
              className="ml-0.5 cursor-pointer rounded-full p-0.5 hover:bg-white/20"
            >
              <X className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
          </span>

          {mode === 'video' && (
            <>
              <select
                value={videoDurationSec}
                onChange={(e) => setVideoDurationSec(Number(e.target.value))}
                aria-label="Durée vidéo"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                <option value={30}>30 s</option>
                <option value={60}>1 min</option>
                <option value={120}>2 min</option>
                <option value={180}>3 min</option>
                <option value={300}>5 min max</option>
              </select>
              <select
                value={videoFormat}
                onChange={(e) => setVideoFormat(e.target.value as VideoFormat)}
                aria-label="Format vidéo"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
              </select>
              <select
                value={videoVoice}
                onChange={(e) => setVideoVoice(e.target.value as TtsVoiceId)}
                aria-label="Voix off"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    Voix {v.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {mode === 'voiceover' && (
            <>
              <select
                value={voiceoverVoice}
                onChange={(e) => setVoiceoverVoice(e.target.value as TtsVoiceId)}
                aria-label="Voix"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    Voix {v.label}
                  </option>
                ))}
              </select>
              <select
                value={voiceoverTone}
                onChange={(e) => setVoiceoverTone(e.target.value as NarrationToneId)}
                aria-label="Ton de narration"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                {NARRATION_TONES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </>
          )}

          {mode === 'image' && (
            <>
              <select
                value={imageAspect}
                onChange={(e) => setImageAspect(e.target.value as AspectRatioOption)}
                aria-label="Format d’image"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
                <option value="4:3">4:3</option>
                <option value="3:4">3:4</option>
              </select>
              <select
                value={imageQuality}
                onChange={(e) => setImageQuality(e.target.value as 'ultra' | 'standard')}
                aria-label="Qualité d’image"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                <option value="ultra">Ultra 2K</option>
                <option value="standard">Rapide</option>
              </select>
            </>
          )}

          {mode === 'script' && (
            <>
              <select
                value={scriptNetwork}
                onChange={(e) => setScriptNetwork(e.target.value as ShortVideoNetwork)}
                aria-label="Réseau du script"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                <option value="tiktok">TikTok</option>
                <option value="instagram">Reels</option>
                <option value="youtube">Shorts</option>
              </select>
              <select
                value={scriptDuration}
                onChange={(e) => setScriptDuration(Number(e.target.value) as 15 | 30 | 60)}
                aria-label="Durée du script"
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
              >
                <option value={15}>15 s</option>
                <option value={30}>30 s</option>
                <option value={60}>60 s</option>
              </select>
            </>
          )}

          {mode === 'plan' && (
            <select
              value={planDays}
              onChange={(e) => setPlanDays(Number(e.target.value) as 14 | 30)}
              aria-label="Durée du plan"
              className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
            >
              <option value={14}>14 jours</option>
              <option value={30}>30 jours</option>
            </select>
          )}
        </div>
      )}

      <textarea
        ref={textareaRef}
        rows={1}
        value={input}
        maxLength={3000}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          activeToolMeta?.placeholder ??
          'Demandez n’importe quoi : discussion, image réaliste, vidéo 5 min, script, audit…'
        }
        aria-label="Message pour Crescendo"
        className="w-full resize-none bg-transparent px-1.5 text-[15px] leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="relative flex items-center gap-1" ref={menuRef}>
          {/* ChatGPT-style "+" Tools menu button */}
          <button
            type="button"
            onClick={() => setToolsMenuOpen((o) => !o)}
            aria-label="Choisir un outil de création"
            title="Outils de création"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
          >
            <Plus className={`h-4 w-4 transition-transform ${toolsMenuOpen ? 'rotate-45' : ''}`} aria-hidden="true" />
          </button>

          {toolsMenuOpen && (
            <div className="absolute bottom-11 left-0 z-30 w-64 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-white p-1.5 shadow-lg">
              {TOOL_MODES.map((t) => {
                const Icon = t.icon;
                const active = mode === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setMode(t.id);
                      setToolsMenuOpen(false);
                      textareaRef.current?.focus();
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
                      active
                        ? 'bg-[var(--surface-raised)] font-semibold text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  setToolsMenuOpen(false);
                  onOpenStudio('scene3d');
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <Box className="h-4 w-4 shrink-0 text-[#c96442]" aria-hidden="true" />
                <span className="truncate">Studio 3D interactif</span>
              </button>
            </div>
          )}

        </div>

        {isBusy ? (
          <button
            type="button"
            onClick={stopGeneration}
            aria-label="Arrêter"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#141413] text-[#faf9f5] transition-colors hover:bg-[#2c2b28]"
          >
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={input.trim().length === 0}
            aria-label="Envoyer"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#c96442] text-white transition-all hover:bg-[#b55736] disabled:cursor-not-allowed disabled:bg-[#e3dfd4] disabled:text-[#a8a296]"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );

  // Welcome screen (pure serene Claude.ai centered canvas)
  if (!hasMessages) {
    const starters = activeToolMeta?.starters ?? DEFAULT_STARTERS;
    return (
      <div className="flex h-[calc(100dvh-52px)] flex-col items-center justify-center bg-[var(--app-bg)] px-4 pb-20">
        <div className="w-full max-w-[680px]">
          <div className="mb-8 flex flex-col items-center justify-center gap-3 text-center sm:flex-row">
            <ClaudeSunburstMark size={32} />
            <h1 className="font-display text-[30px] font-normal tracking-[-0.025em] text-[var(--text-primary)] sm:text-[38px]">
              {activeToolMeta?.heading ?? 'Comment puis-je vous aider ?'}
            </h1>
          </div>

          {composerElement}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {starters.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void handleSend(prompt)}
                className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[#f0eee6] hover:text-[var(--text-primary)]"
              >
                {prompt}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-4 py-2.5 text-center text-xs font-medium text-[#b42318]"
            >
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeBusy = isBusy && busyThreadId === thread?.id;
  const lastAssistantIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  })();

  const openArtifactMsg = artifactMsgId
    ? messages.find((m) => m.id === artifactMsgId && m.artifact) ?? null
    : null;

  const renderArtifactContent = (msg: ChatMessage) => {
    if (!msg.artifact) return null;
    if (msg.artifact.kind === 'video') {
      return (
        <ChatVideoCard
          artifact={msg.artifact.data}
          onUpdate={(nextVideo) =>
            updateArtifactInMessage(msg.id, { kind: 'video', data: nextVideo })
          }
          onOpenFullEditor={onOpenVideoInFullEditor}
        />
      );
    }
    if (msg.artifact.kind === 'voiceover') {
      return (
        <VoiceoverArtifactCard
          artifact={msg.artifact.data}
          onOpenStudio={onOpenVoiceoverStudio}
          onSendToVideo={onSendVoiceoverToVideo}
        />
      );
    }
    if (msg.artifact.kind === 'image') {
      return (
        <ImageArtifactCard
          artifact={msg.artifact.data}
          onUseInVideo={onSendImageToVideo}
        />
      );
    }
    if (msg.artifact.kind === 'script') {
      return (
        <ScriptArtifactCard
          script={msg.artifact.data}
          onOpenStudio={() => onOpenStudio('scripts')}
        />
      );
    }
    if (msg.artifact.kind === 'kit') {
      return (
        <ChannelKitArtifactCard
          kit={msg.artifact.data}
          onOpenStudio={() => onOpenStudio('createur')}
        />
      );
    }
    if (msg.artifact.kind === 'audit') {
      return (
        <AuditArtifactCard
          audit={msg.artifact.data}
          onOpenStudio={() => onOpenStudio('audit')}
        />
      );
    }
    if (msg.artifact.kind === 'plan') {
      return (
        <PlanArtifactCard
          plan={msg.artifact.data}
          onOpenStudio={() => onOpenStudio('pilote')}
        />
      );
    }
    return <OptimizeArtifactCard artifact={msg.artifact.data} />;
  };

  return (
    <div className="flex h-[calc(100dvh-52px)] w-full overflow-hidden bg-[var(--app-bg)]">
      {/* Main conversation column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 pb-8 pt-5 sm:px-6"
        >
          <div className="mx-auto max-w-[760px] space-y-7">
            {messages.map((msg, idx) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="claude-user-bubble max-w-[82%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-[15px] leading-6">
                      {msg.text}
                    </div>
                  </div>
                );
              }

              const isCopied = copiedId === msg.id;
              const isLast = idx === lastAssistantIdx && !activeBusy;
              const isArtifactOpen = openArtifactMsg?.id === msg.id;
              const waHref = `https://wa.me/?text=${encodeURIComponent(msg.text.slice(0, 1500))}`;

              return (
                <div key={msg.id} className="group flex flex-col items-start gap-3">
                  {msg.text && (
                    <div className="w-full">
                      <MarkdownContent text={msg.text} />
                    </div>
                  )}

                  {msg.artifact && (
                    <button
                      type="button"
                      onClick={() =>
                        setArtifactMsgId((prev) => (prev === msg.id ? null : msg.id))
                      }
                      className={`group/art flex w-full max-w-[420px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                        isArtifactOpen
                          ? 'border-[#c96442] bg-[#f8f1ec]'
                          : 'border-[var(--border-subtle)] bg-white hover:border-[var(--border-strong)] hover:bg-[#f4f2eb]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-[15px] font-medium text-[var(--text-primary)]">
                          {msg.artifact.kind === 'video'
                            ? msg.artifact.data.title
                            : msg.artifact.kind === 'voiceover'
                            ? `Voix off · ${msg.artifact.data.voice}`
                            : msg.artifact.kind === 'image'
                            ? msg.artifact.data.prompt.slice(0, 60)
                            : msg.artifact.kind === 'script'
                            ? msg.artifact.data.title
                            : msg.artifact.kind === 'kit'
                            ? msg.artifact.data.nameIdeas[0]?.name || 'Kit de chaîne'
                            : msg.artifact.kind === 'audit'
                            ? `Audit · ${msg.artifact.data.handleOrName || 'Chaîne'}`
                            : msg.artifact.kind === 'plan'
                            ? msg.artifact.data.title
                            : 'Variantes optimisées'}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {ARTIFACT_LABELS[msg.artifact.kind]} ·{' '}
                          {isArtifactOpen ? 'Ouvert à droite' : 'Cliquer pour ouvrir'}
                        </p>
                      </div>
                      <PanelRightOpen
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          isArtifactOpen ? 'text-[#c96442]' : 'text-[var(--text-muted)] group-hover/art:text-[var(--text-primary)]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-1 opacity-100 transition-opacity sm:opacity-75 sm:group-hover:opacity-100">
                    {msg.text && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.text)}
                        className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#16a34a]" aria-hidden="true" />
                            <span>Copié</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    )}

                    {msg.text && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    )}

                    {isLast && (
                      <button
                        type="button"
                        onClick={() => void handleRegenerate()}
                        className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Régénérer</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {activeBusy && (
              <div className="flex flex-col items-start">
                {streamingText ? (
                  <div className="w-full">
                    <MarkdownContent text={streamingText} />
                    <span
                      className="ml-0.5 inline-block h-4 w-1.5 rounded-sm bg-[#c96442] align-middle"
                      aria-hidden="true"
                    />
                  </div>
                ) : busyLabel ? (
                  <div className="flex items-center gap-2 rounded-xl bg-[var(--surface-raised)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c96442]" aria-hidden="true" />
                    <span>{busyLabel}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 py-2" aria-label="Crescendo réfléchit">
                    <ClaudeSunburstMark size={20} />
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      Rédaction en cours…
                    </span>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-4 py-2.5 text-xs font-medium text-[#b42318]"
              >
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => void handleRegenerate()}
                  className="flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-[#b42318] ring-1 ring-[#f5c2c0] hover:bg-[#fee4e2]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Réessayer</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Bottom-pinned composer */}
        <div className="relative bg-[var(--app-bg)] px-4 pb-3 pt-2 sm:px-6">
          <div
            className="pointer-events-none absolute -top-6 inset-x-0 h-6 bg-gradient-to-t from-[#faf9f5] to-transparent"
            aria-hidden="true"
          />
          <div className="mx-auto max-w-[760px]">
            {composerElement}
            <p className="mt-2 text-center text-[11px] text-[var(--text-muted)]">
              Crescendo peut faire des erreurs. Vérifiez les informations importantes.
            </p>
          </div>
        </div>
      </div>

      {/* Right-hand Claude Artifacts Split Drawer */}
      {openArtifactMsg && openArtifactMsg.artifact && (
        <aside className="fixed inset-0 z-40 flex flex-col border-l border-[var(--border-subtle)] bg-[#f7f5ee] lg:static lg:w-[46%] lg:max-w-[600px] lg:shrink-0">
          <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[#f2f0e8] px-4">
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-medium text-[var(--text-primary)]">
                {ARTIFACT_LABELS[openArtifactMsg.artifact.kind]}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setArtifactMsgId(null)}
              aria-label="Fermer l’artefact"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            {renderArtifactContent(openArtifactMsg)}
          </div>
        </aside>
      )}
    </div>
  );
}
