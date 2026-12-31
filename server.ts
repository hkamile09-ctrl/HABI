import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_NETWORKS = [
  'instagram',
  'tiktok',
  'youtube',
  'linkedin',
  'x',
  'facebook',
] as const;
type NetworkId = (typeof ALLOWED_NETWORKS)[number];

const SHORT_VIDEO_NETWORKS = ['instagram', 'tiktok', 'youtube'] as const;
type ShortVideoNetwork = (typeof SHORT_VIDEO_NETWORKS)[number];

const ALLOWED_OBJECTIVES = ['visibilite', 'engagement', 'acquisition'] as const;
type CampaignObjective = (typeof ALLOWED_OBJECTIVES)[number];

const ALLOWED_TONES = ['professionnel', 'dynamique', 'educatif', 'premium'] as const;
type ChannelTone = (typeof ALLOWED_TONES)[number];

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const NETWORK_LABELS: Record<NetworkId, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  x: 'X',
  facebook: 'Facebook',
};

const OBJECTIVE_LABELS: Record<CampaignObjective, string> = {
  visibilite: 'Visibilité et portée organique',
  engagement: 'Engagement réel et interactions',
  acquisition: 'Acquisition de leads et trafic qualifié',
};

const TONE_LABELS: Record<ChannelTone, string> = {
  professionnel: 'Professionnel, crédible et clair',
  dynamique: 'Dynamique, direct et entraînant',
  educatif: 'Éducatif, structuré et pédagogue',
  premium: 'Premium, épuré et haut de gamme',
};

const NETWORK_BIO_GUIDES: Record<NetworkId, string> = {
  instagram: 'Bio Instagram (max 150 caractères, concise avec promesse claire + appel à l’action)',
  tiktok: 'Bio TikTok (max 80 caractères, percutante et immédiate)',
  youtube: 'Description chaîne YouTube (300 à 600 caractères, orientée SEO avec mots-clés naturels)',
  linkedin: 'Titre + Résumé LinkedIn (220 à 400 caractères, orienté crédibilité et valeur B2B)',
  x: 'Bio X (max 160 caractères, directe et mémorable)',
  facebook: 'Intro & description Page Facebook (200 à 350 caractères, rassurante et claire)',
};

const TEXT_MODEL = 'gemini-helium';
const IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
const REALISTIC_IMAGE_MODEL = 'gemini-nano-banana-3';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

const ALLOWED_ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as const;
type AspectRatio = (typeof ALLOWED_ASPECT_RATIOS)[number];

const ALLOWED_VOICES = ['Kore', 'Charon', 'Puck', 'Fenrir', 'Zephyr'] as const;
type TtsVoice = (typeof ALLOWED_VOICES)[number];

const ALLOWED_MOTIONS = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right'] as const;
type SceneMotion = (typeof ALLOWED_MOTIONS)[number];

const VISUAL_STYLE_PROMPTS: Record<string, string> = {
  photorealistic:
    'Ultra-photorealistic cinematic photography, shot on 35mm full-frame camera, natural volumetric lighting, shallow depth of field, authentic skin and material textures, crisp detail, zero text, zero watermark, zero logo',
  documentary:
    'Award-winning documentary still photography, National Geographic realism, natural ambient light, candid composition, authentic environments, sharp focus, rich organic tones, zero text, zero watermark',
  editorial:
    'High-end editorial studio photography, soft diffused directional lighting, refined neutral color grading, ultra-crisp textures, magazine cover composition, zero text, zero watermark',
  product:
    'Commercial studio photography, crisp rim lighting, clean minimalist backdrop, subtle natural shadows, macro-sharp materials, high dynamic range, zero text, zero watermark',
  illustration:
    'Clean modern explanatory editorial illustration, crisp geometric depth, harmonious natural palette, soft lighting, high clarity for educational storytelling, zero text, zero watermark',
};

const VOICE_STYLE_PROMPTS: Record<string, string> = {
  educatif: 'Voix française claire, calme, posée et pédagogique, excellente articulation, rythme naturel de documentaire explicatif.',
  documentaire: 'Voix française chaleureuse, captivante et posée de narrateur documentaire, intonation naturelle et immersive.',
  dynamique: 'Voix française énergique, claire, directe et engageante, rythme vivant sans précipitation.',
  professionnel: 'Voix française assurée, crédible, sobre et précise, diction soignée.',
};

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';
let cachedAudioClient: GoogleGenAI | null = null;
let cachedAudioApiKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) {
    throw new Error(
      'Clé API Gemini manquante côté serveur. Configurez GEMINI_API_KEY dans Settings > Secrets.'
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

// TTS requires v1beta (SDK 3.x defaults to v1).
function getAudioGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) {
    throw new Error(
      'Clé API Gemini manquante côté serveur. Configurez GEMINI_API_KEY dans Settings > Secrets.'
    );
  }
  if (!cachedAudioClient || cachedAudioApiKey !== apiKey) {
    cachedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioApiKey = apiKey;
  }
  return cachedAudioClient;
}

function getBodyObject(req: Request): Record<string, unknown> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  return {};
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanStringArray(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, maxItems)
    .map((item) => cleanString(item, maxLen))
    .filter(Boolean);
}

function parseNetworks(raw: unknown): NetworkId[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw.filter(
        (n): n is NetworkId =>
          typeof n === 'string' && ALLOWED_NETWORKS.includes(n as NetworkId)
      )
    )
  );
}

function parseNetwork(raw: unknown, fallback: NetworkId = 'instagram'): NetworkId {
  const val = cleanString(raw, 32);
  return ALLOWED_NETWORKS.includes(val as NetworkId) ? (val as NetworkId) : fallback;
}

function parseObjective(raw: unknown, fallback: CampaignObjective = 'engagement'): CampaignObjective {
  const val = cleanString(raw, 32);
  return ALLOWED_OBJECTIVES.includes(val as CampaignObjective) ? (val as CampaignObjective) : fallback;
}

function parseTone(raw: unknown, fallback: ChannelTone = 'professionnel'): ChannelTone {
  const val = cleanString(raw, 32);
  return ALLOWED_TONES.includes(val as ChannelTone) ? (val as ChannelTone) : fallback;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampDecimal(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num * 10) / 10));
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|Clé API Gemini manquante/i.test(raw)) {
    return {
      status: 403,
      message:
        'La clé API Gemini est invalide ou non configurée. Vérifiez-la dans le panneau Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'Le quota de requêtes IA est momentanément atteint. Patientez quelques instants avant de réessayer.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: 'Le modèle IA demandé est introuvable côté serveur.',
    };
  }
  if (raw === 'INVALID_JSON_RESPONSE' || raw === 'EMPTY_AI_RESPONSE') {
    return {
      status: 502,
      message: 'La réponse IA est incomplète ou invalide. Veuillez relancer la génération.',
    };
  }
  console.error('[api/ai] Unhandled generation error:', raw);
  return {
    status: 500,
    message: 'Une erreur est survenue lors de la génération IA. Veuillez réessayer.',
  };
}

function handleRouteError(res: Response, err: unknown): void {
  const mapped = mapGeminiError(err);
  res.status(mapped.status).json({ error: mapped.message });
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /503|502|504|ECONNRESET|timeout|overloaded/i.test(msg);
      if (!retryable || attempt === maxRetries) throw err;
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function callStructuredJson<T>(options: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
}): Promise<T> {
  const ai = getGeminiClient();
  const interaction = await runWithRetry(() =>
    ai.interactions.create({
      model: TEXT_MODEL,
      system_instruction: options.systemInstruction,
      input: options.prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: options.schema,
      },
    })
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('EMPTY_AI_RESPONSE');
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new Error('INVALID_JSON_RESPONSE');
  }
}

interface RawAllocation {
  networkId: string;
  sharePercent: number;
  boostWeight: number;
  bestWindow: string;
  audienceTarget: string;
}

function normalizeAllocations(raw: unknown, networks: NetworkId[]) {
  const list = Array.isArray(raw) ? (raw as RawAllocation[]) : [];
  const valid = list
    .filter((a) => a && typeof a === 'object' && networks.includes(a.networkId as NetworkId))
    .map((a) => ({
      networkId: a.networkId as NetworkId,
      sharePercent: clampInt(a.sharePercent, 5, 100, Math.round(100 / networks.length)),
      boostWeight: clampDecimal(a.boostWeight, 0.4, 2.0, 1.0),
      bestWindow: cleanString(a.bestWindow, 80) || 'Mar-Jeu · 18h-20h',
      audienceTarget: cleanString(a.audienceTarget, 220),
    }));

  for (const id of networks) {
    if (!valid.some((a) => a.networkId === id)) {
      valid.push({
        networkId: id,
        sharePercent: Math.max(5, Math.round(100 / networks.length)),
        boostWeight: 1.0,
        bestWindow: 'Mar-Jeu · 18h-20h',
        audienceTarget: 'Utilisateurs francophones actifs intéressés par votre thématique.',
      });
    }
  }

  const shareSum = valid.reduce((acc, a) => acc + a.sharePercent, 0);
  if (shareSum > 0 && shareSum !== 100) {
    let running = 0;
    valid.forEach((a, idx) => {
      if (idx === valid.length - 1) {
        a.sharePercent = Math.max(1, 100 - running);
      } else {
        a.sharePercent = Math.max(1, Math.round((a.sharePercent / shareSum) * 100));
        running += a.sharePercent;
      }
    });
  }

  return valid;
}

// Lightweight per-IP sliding window rate limiter for AI routes (60 requests / 60s to support multi-scene video builds)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 60;
const rateBuckets = new Map<string, number[]>();

function aiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const timestamps = (rateBuckets.get(key) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Trop de requêtes IA en peu de temps. Patientez une minute avant de réessayer.',
    });
    return;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  if (rateBuckets.size > 500) {
    for (const [k, vals] of rateBuckets) {
      if (vals.every((t) => now - t >= RATE_WINDOW_MS)) rateBuckets.delete(k);
    }
  }
  next();
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

type FallbackProviderId = 'groq' | 'mistral' | 'openrouter';

interface FallbackProviderConfig {
  id: FallbackProviderId;
  url: string;
  apiKey: string;
  model: string;
  extraHeaders?: Record<string, string>;
}

function getConfiguredFallbackProviders(): FallbackProviderConfig[] {
  const providers: FallbackProviderConfig[] = [];

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    providers.push({
      id: 'groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: groqKey,
      model: process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile',
    });
  }

  const mistralKey = process.env.MISTRAL_API_KEY?.trim();
  if (mistralKey) {
    providers.push({
      id: 'mistral',
      url: 'https://api.mistral.ai/v1/chat/completions',
      apiKey: mistralKey,
      model: process.env.MISTRAL_MODEL?.trim() || 'mistral-small-latest',
    });
  }

  const openrouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (openrouterKey) {
    const appUrl = process.env.APP_URL?.trim();
    providers.push({
      id: 'openrouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: openrouterKey,
      model: process.env.OPENROUTER_MODEL?.trim() || 'openrouter/free',
      extraHeaders: {
        ...(appUrl ? { 'HTTP-Referer': appUrl } : {}),
        'X-Title': 'Crescendo',
      },
    });
  }

  return providers;
}

function shouldFallbackChatError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /Clé API Gemini manquante|RESOURCE_EXHAUSTED|429|quota|503|overloaded/i.test(raw);
}

async function openOpenAICompatibleStream(
  provider: FallbackProviderConfig,
  systemInstruction: string,
  messages: Array<{ role: 'user' | 'assistant'; text: string }>,
  signal: AbortSignal
): Promise<globalThis.Response> {
  const upstream = await fetch(provider.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      'Content-Type': 'application/json',
      ...(provider.extraHeaders ?? {}),
    },
    body: JSON.stringify({
      model: provider.model,
      stream: true,
      messages: [
        { role: 'system', content: systemInstruction },
        ...messages.map((m) => ({ role: m.role, content: m.text })),
      ],
    }),
    signal,
  });

  if (!upstream.ok || !upstream.body) {
    throw new Error(`FALLBACK_${provider.id.toUpperCase()}_HTTP_${upstream.status}`);
  }

  return upstream;
}

async function pipeOpenAICompatibleSse(
  upstream: globalThis.Response,
  res: Response,
  isClosed: () => boolean
): Promise<void> {
  const reader = upstream.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (!isClosed()) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const chunk = parsed.choices?.[0]?.delta?.content;
          if (typeof chunk === 'string' && chunk.length > 0 && !isClosed()) {
            res.write(`data: ${JSON.stringify({ text: chunk })}\n\n`);
          }
        } catch {
          // Ignore malformed keep-alive or partial SSE JSON frames
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function initSseHeaders(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
}

// Health check (provider names only, never secret values)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    fallbackProviders: getConfiguredFallbackProviders().map((p) => p.id),
  });
});

app.use('/api/ai', aiRateLimit);

// Route 0: Conversational Streaming Chat (ChatGPT-style assistant)
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const body = getBodyObject(req);
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const messages = rawMessages
    .filter((m): m is { role: unknown; text: unknown } => Boolean(m && typeof m === 'object'))
    .slice(-16)
    .map((m) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      text: cleanString(m.text, 3000),
    }))
    .filter((m) => m.text.length > 0);

  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    res.status(400).json({ error: 'Saisissez un message pour démarrer la discussion.' });
    return;
  }

  let closed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      closed = true;
      abortController.abort();
    }
  });

  const systemInstruction = [
    'Tu es Crescendo, un stratège créatif expert en création et croissance de chaînes sur les réseaux sociaux (YouTube, Instagram, TikTok, LinkedIn, X, Facebook).',
    'Tu échanges de façon fluide, directe, structurée et chaleureuse en français.',
    'Quand l’utilisateur demande des idées de noms, bios, tags, scripts vidéo, audits ou plans éditoriaux, réponds avec des propositions concrètes, claires et immédiatement exploitables (listes à puces, titres courts, texte en gras quand utile).',
    'Restez 100 % centré sur la croissance authentique (sans bots ni faux abonnés). N’invente pas de statistiques privées.',
  ].join(' ');

  const history = messages.slice(0, -1);
  const latest = messages[messages.length - 1].text;
  const input =
    history.length === 0
      ? latest
      : [
          'Contexte de la conversation :',
          ...history.map(
            (m) => `${m.role === 'user' ? 'Utilisateur' : 'Crescendo'} : ${m.text}`
          ),
          '',
          `Nouveau message de l’utilisateur : ${latest}`,
        ].join('\n');

  let primaryError: unknown = null;

  try {
    const ai = getGeminiClient();
    const stream = await ai.interactions.create({
      model: TEXT_MODEL,
      system_instruction: systemInstruction,
      input,
      stream: true,
      store: false,
    });

    initSseHeaders(res);

    for await (const event of stream) {
      if (closed) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
      }
    }

    if (!closed) {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
    return;
  } catch (err) {
    primaryError = err;
    if (res.headersSent) {
      const mapped = mapGeminiError(err);
      if (!closed) {
        res.write(`data: ${JSON.stringify({ error: mapped.message })}\n\n`);
        res.end();
      }
      return;
    }
  }

  const fallbacks = shouldFallbackChatError(primaryError) ? getConfiguredFallbackProviders() : [];
  for (const provider of fallbacks) {
    if (closed) return;
    try {
      const upstream = await openOpenAICompatibleStream(
        provider,
        systemInstruction,
        messages,
        abortController.signal
      );

      initSseHeaders(res);
      await pipeOpenAICompatibleSse(upstream, res, () => closed);

      if (!closed) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
      return;
    } catch (fallbackErr) {
      if (res.headersSent) {
        if (!closed) {
          res.write(
            `data: ${JSON.stringify({
              error: 'La diffusion du message a été interrompue. Veuillez réessayer.',
            })}\n\n`
          );
          res.end();
        }
        return;
      }
      console.error(
        `[api/ai/chat] Fallback provider "${provider.id}" failed:`,
        fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)
      );
    }
  }

  const mapped = mapGeminiError(primaryError);
  if (!res.headersSent) {
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Route 1: AI Post & Hook Optimizer
app.post('/api/ai/optimize-post', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const draft = cleanString(body.draft, 1200);
    const networkId = parseNetwork(body.networkId, 'instagram');
    const objective = parseObjective(body.objective, 'engagement');

    if (draft.length < 10) {
      res.status(400).json({
        error: 'Saisissez au moins une phrase ou un brouillon de publication (10 caractères min.).',
      });
      return;
    }

    const parsed = await callStructuredJson<{
      variants?: Array<{ tone?: string; text?: string; whyItWorks?: string }>;
      improvements?: string[];
      bestWindow?: string;
      tags?: string[];
    }>({
      systemInstruction: [
        'Tu es un expert en copywriting social et rétention algorithmique sur les réseaux francophones.',
        'Tu réécris des brouillons pour maximiser l’engagement authentique, le temps de lecture et le taux de partage.',
        'Pas de jargon vide ni de promesses irréalistes. Langue française naturelle et percutante.',
      ].join(' '),
      prompt: [
        `Plateforme cible : ${NETWORK_LABELS[networkId]}`,
        `Objectif : ${OBJECTIVE_LABELS[objective]}`,
        `Brouillon initial :\n"""\n${draft}\n"""`,
        '',
        'Optimise ce contenu avec 3 variantes prêtes à publier, les améliorations clés, le meilleur créneau et 5 hashtags/mots-clés ciblés.',
      ].join('\n'),
      schema: {
        type: 'object',
        properties: {
          variants: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tone: { type: 'string', description: 'Ex: Directe, Éducative, Conversationnelle.' },
                text: { type: 'string', description: 'Publication réécrite prête à copier-coller.' },
                whyItWorks: { type: 'string', description: 'Raison courte de son potentiel d’engagement.' },
              },
              required: ['tone', 'text', 'whyItWorks'],
            },
          },
          improvements: {
            type: 'array',
            items: { type: 'string' },
            description: '3 améliorations concrètes apportées au brouillon.',
          },
          bestWindow: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['variants', 'improvements', 'bestWindow', 'tags'],
      },
    });

    res.json({
      variants: (Array.isArray(parsed.variants) ? parsed.variants : []).slice(0, 3).map((v) => ({
        tone: cleanString(v.tone, 40),
        text: cleanString(v.text, 900),
        whyItWorks: cleanString(v.whyItWorks, 220),
      })),
      improvements: cleanStringArray(parsed.improvements, 5, 200),
      bestWindow: cleanString(parsed.bestWindow, 80),
      tags: cleanStringArray(parsed.tags, 8, 40),
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Route 2: Full AI Autopilot (14 or 30 days)
app.post('/api/ai/autopilot', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const topic = cleanString(body.topic, 300);
    const handle = cleanString(body.handle, 140);
    const objective = parseObjective(body.objective, 'acquisition');
    const durationDays = Number(body.durationDays) === 14 ? 14 : 30;
    const targetPostsCount = durationDays === 30 ? 15 : 8;
    const networks = parseNetworks(body.networks);

    if (topic.length < 5) {
      res.status(400).json({ error: 'Décrivez en quelques mots votre chaîne, compte ou activité.' });
      return;
    }
    if (networks.length === 0) {
      res.status(400).json({ error: 'Sélectionnez au moins un réseau social.' });
      return;
    }

    const networkList = networks.map((id) => `${id} (${NETWORK_LABELS[id]})`).join(', ');
    const parsed = await callStructuredJson<{
      title?: string;
      positioning?: string;
      optimizedBio?: string;
      pinnedComment?: string;
      recommendedIntensity?: number;
      allocations?: RawAllocation[];
      calendar?: Array<{
        day?: string;
        time?: string;
        networkId?: string;
        format?: string;
        hook?: string;
        script?: string;
        cta?: string;
        hashtags?: string;
      }>;
      engagementRoutines?: Array<{
        timing?: string;
        task?: string;
        whyRealGrowth?: string;
      }>;
    }>({
      systemInstruction: [
        'Tu es un directeur de croissance organique et automatisation éditoriale.',
        'L’utilisateur veut que l’IA prépare tout pour attirer de VRAIES personnes qui regardent et s’abonnent — sans bots, sans faux abonnés, sans pratiques interdites.',
        'Réponds uniquement en français clair, direct et prêt à publier.',
        `Génère un système clé-en-main : positionnement + bio optimisée + répartition exacte entre réseaux (somme = 100%) + calendrier de ${targetPostsCount} publications complètes prêtes à copier-coller réparties de Jour 1 à Jour ${durationDays} + routines quotidiennes d’interactions humaines réelles + commentaire épinglé pour convertir les vues en abonnés.`,
      ].join(' '),
      prompt: [
        `Compte / Chaîne / Projet : ${topic}`,
        handle ? `Identifiant : ${handle}` : null,
        `Objectif prioritaire : ${OBJECTIVE_LABELS[objective]}`,
        `Durée du calendrier : ${durationDays} jours (${targetPostsCount} publications variées et réparties sur tous les réseaux choisis)`,
        `Réseaux autorisés (utilise exclusivement ces identifiants exacts) : ${networkList}`,
        '',
        `Construis tout le plan d’exécution automatique sur ${durationDays} jours pour maximiser les vues et abonnements de vraies personnes.`,
      ]
        .filter(Boolean)
        .join('\n'),
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Nom court du plan pilote automatique.' },
          positioning: {
            type: 'string',
            description: 'Promesse éditoriale claire en 1 à 2 phrases pour donner envie de s’abonner.',
          },
          optimizedBio: {
            type: 'string',
            description: 'Bio de profil prête à copier-coller pour convertir les visiteurs en abonnés.',
          },
          pinnedComment: {
            type: 'string',
            description: 'Commentaire épinglé type à placer sous chaque vidéo/post.',
          },
          recommendedIntensity: { type: 'number' },
          allocations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                networkId: { type: 'string' },
                sharePercent: { type: 'integer' },
                boostWeight: { type: 'number' },
                bestWindow: { type: 'string' },
                audienceTarget: { type: 'string' },
              },
              required: ['networkId', 'sharePercent', 'boostWeight', 'bestWindow', 'audienceTarget'],
            },
          },
          calendar: {
            type: 'array',
            description: `${targetPostsCount} publications complètes prêtes à publier réparties entre Jour 1 et Jour ${durationDays}.`,
            items: {
              type: 'object',
              properties: {
                day: { type: 'string', description: 'Ex: Jour 1' },
                time: { type: 'string', description: 'Ex: 18h30' },
                networkId: { type: 'string' },
                format: { type: 'string' },
                hook: { type: 'string' },
                script: { type: 'string' },
                cta: { type: 'string' },
                hashtags: { type: 'string' },
              },
              required: ['day', 'time', 'networkId', 'format', 'hook', 'script', 'cta', 'hashtags'],
            },
          },
          engagementRoutines: {
            type: 'array',
            description: '4 routines rapides (10 min/jour) pour déclencher de vraies interactions humaines.',
            items: {
              type: 'object',
              properties: {
                timing: { type: 'string' },
                task: { type: 'string' },
                whyRealGrowth: { type: 'string' },
              },
              required: ['timing', 'task', 'whyRealGrowth'],
            },
          },
        },
        required: [
          'title',
          'positioning',
          'optimizedBio',
          'pinnedComment',
          'recommendedIntensity',
          'allocations',
          'calendar',
          'engagementRoutines',
        ],
      },
    });

    res.json({
      durationDays,
      title: cleanString(parsed.title, 140),
      positioning: cleanString(parsed.positioning, 400),
      optimizedBio: cleanString(parsed.optimizedBio, 360),
      pinnedComment: cleanString(parsed.pinnedComment, 300),
      recommendedIntensity: clampDecimal(parsed.recommendedIntensity, 0.6, 2.0, 1.2),
      allocations: normalizeAllocations(parsed.allocations, networks),
      calendar: (Array.isArray(parsed.calendar) ? parsed.calendar : []).slice(0, 30).map((item) => ({
        day: cleanString(item.day, 32),
        time: cleanString(item.time, 24),
        networkId: parseNetwork(item.networkId, networks[0]),
        format: cleanString(item.format, 60),
        hook: cleanString(item.hook, 260),
        script: cleanString(item.script, 900),
        cta: cleanString(item.cta, 220),
        hashtags: cleanString(item.hashtags, 180),
      })),
      engagementRoutines: (Array.isArray(parsed.engagementRoutines) ? parsed.engagementRoutines : [])
        .slice(0, 6)
        .map((r) => ({
          timing: cleanString(r.timing, 60),
          task: cleanString(r.task, 260),
          whyRealGrowth: cleanString(r.whyRealGrowth, 220),
        })),
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Route 3: Complete Channel Creation Kit
app.post('/api/ai/channel-kit', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const niche = cleanString(body.niche, 300);
    const region = cleanString(body.region, 120) || 'France & francophonie';
    const tone = parseTone(body.tone, 'professionnel');
    const networks = parseNetworks(body.networks);

    if (niche.length < 4) {
      res.status(400).json({ error: 'Précisez la thématique ou le concept de votre future chaîne.' });
      return;
    }
    if (networks.length === 0) {
      res.status(400).json({
        error: 'Sélectionnez au moins un réseau social sur lequel créer la chaîne.',
      });
      return;
    }

    const guides = networks
      .map((id) => `- ${id} (${NETWORK_LABELS[id]}) : ${NETWORK_BIO_GUIDES[id]}`)
      .join('\n');

    const parsed = await callStructuredJson<{
      tagline?: string;
      positioningSummary?: string;
      nameIdeas?: Array<{ name?: string; handle?: string; style?: string; rationale?: string }>;
      platformBios?: Array<{
        networkId?: string;
        headline?: string;
        description?: string;
        maxChars?: number;
        cta?: string;
      }>;
      seoKeywords?: string[];
      channelTags?: string[];
      hashtags?: string[];
      contentPillars?: Array<{
        title?: string;
        sharePercent?: number;
        description?: string;
        exampleTitle?: string;
      }>;
      visualDirection?: { palette?: string; avatarIdea?: string; bannerIdea?: string };
      launchChecklist?: string[];
    }>({
      systemInstruction: [
        'Tu es un directeur de branding digital et expert SEO social francophone.',
        'Tu accompagnes un créateur ou une entreprise dans la création professionnelle d’une nouvelle chaîne/page multi-réseaux.',
        'Propose des noms de marque originaux, mémorables, faciles à prononcer et cohérents entre toutes les plateformes.',
        'Rédige des descriptions réellement optimisées pour la recherche organique et la conversion en vrais abonnés, en respectant les longueurs propres à chaque plateforme.',
        'Réponds exclusivement en français propre et professionnel, sans clichés ni promesses artificielles.',
      ].join(' '),
      prompt: [
        `Thématique / Concept de la chaîne : ${niche}`,
        `Ton souhaité : ${TONE_LABELS[tone]}`,
        `Zone / Public cible : ${region}`,
        `Plateformes choisies :\n${guides}`,
        '',
        'Génère un kit complet de création de chaîne : 5 propositions de noms + @handles, une description optimisée pour CHAQUE plateforme choisie, 10 mots-clés SEO, 15 tags de chaîne prêts à coller, 10 hashtags stratégiques, 3 piliers de contenu, une direction visuelle sobre, et une checklist de lancement en 6 étapes.',
      ].join('\n'),
      schema: {
        type: 'object',
        properties: {
          tagline: { type: 'string' },
          positioningSummary: { type: 'string' },
          nameIdeas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                handle: { type: 'string' },
                style: { type: 'string' },
                rationale: { type: 'string' },
              },
              required: ['name', 'handle', 'style', 'rationale'],
            },
          },
          platformBios: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                networkId: { type: 'string' },
                headline: { type: 'string' },
                description: { type: 'string' },
                maxChars: { type: 'integer' },
                cta: { type: 'string' },
              },
              required: ['networkId', 'headline', 'description', 'maxChars', 'cta'],
            },
          },
          seoKeywords: { type: 'array', items: { type: 'string' } },
          channelTags: { type: 'array', items: { type: 'string' } },
          hashtags: { type: 'array', items: { type: 'string' } },
          contentPillars: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                sharePercent: { type: 'integer' },
                description: { type: 'string' },
                exampleTitle: { type: 'string' },
              },
              required: ['title', 'sharePercent', 'description', 'exampleTitle'],
            },
          },
          visualDirection: {
            type: 'object',
            properties: {
              palette: { type: 'string' },
              avatarIdea: { type: 'string' },
              bannerIdea: { type: 'string' },
            },
            required: ['palette', 'avatarIdea', 'bannerIdea'],
          },
          launchChecklist: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'tagline',
          'positioningSummary',
          'nameIdeas',
          'platformBios',
          'seoKeywords',
          'channelTags',
          'hashtags',
          'contentPillars',
          'visualDirection',
          'launchChecklist',
        ],
      },
    });

    const validBios = (Array.isArray(parsed.platformBios) ? parsed.platformBios : [])
      .filter((b) => b && networks.includes(b.networkId as NetworkId))
      .map((b) => ({
        networkId: b.networkId as NetworkId,
        headline: cleanString(b.headline, 120),
        description: cleanString(b.description, 900),
        maxChars: clampInt(b.maxChars, 80, 2000, 150),
        cta: cleanString(b.cta, 140),
      }));

    res.json({
      tagline: cleanString(parsed.tagline, 140),
      positioningSummary: cleanString(parsed.positioningSummary, 400),
      nameIdeas: (Array.isArray(parsed.nameIdeas) ? parsed.nameIdeas : []).slice(0, 6).map((n) => ({
        name: cleanString(n.name, 60),
        handle: cleanString(n.handle, 40).replace(/\s+/g, '').replace(/^@?/, '@'),
        style: cleanString(n.style, 32),
        rationale: cleanString(n.rationale, 200),
      })),
      platformBios: validBios,
      seoKeywords: cleanStringArray(parsed.seoKeywords, 14, 50),
      channelTags: cleanStringArray(parsed.channelTags, 20, 50),
      hashtags: cleanStringArray(parsed.hashtags, 14, 40)
        .map((h) => {
          const compact = h.replace(/\s+/g, '');
          return compact.startsWith('#') ? compact : `#${compact}`;
        })
        .filter((h) => h.length > 1),
      contentPillars: (Array.isArray(parsed.contentPillars) ? parsed.contentPillars : [])
        .slice(0, 4)
        .map((p) => ({
          title: cleanString(p.title, 80),
          sharePercent: clampInt(p.sharePercent, 10, 80, 33),
          description: cleanString(p.description, 220),
          exampleTitle: cleanString(p.exampleTitle, 140),
        })),
      visualDirection: {
        palette: cleanString(parsed.visualDirection?.palette, 180),
        avatarIdea: cleanString(parsed.visualDirection?.avatarIdea, 200),
        bannerIdea: cleanString(parsed.visualDirection?.bannerIdea, 200),
      },
      launchChecklist: cleanStringArray(parsed.launchChecklist, 8, 200),
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Route 4: AI Channel Visual Generator (Logo 1:1 / Banner 16:9)
app.post('/api/ai/channel-visual', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const kind = body.kind === 'banner' ? 'banner' : 'logo';
    const brandName = cleanString(body.brandName, 80);
    const niche = cleanString(body.niche, 260);
    const styleHint = cleanString(body.styleHint, 220);

    if (!brandName && !niche) {
      res
        .status(400)
        .json({ error: 'Indiquez le nom ou le sujet de la chaîne pour générer le visuel.' });
      return;
    }

    const ai = getGeminiClient();
    const aspectRatio = kind === 'banner' ? '16:9' : '1:1';
    const prompt =
      kind === 'logo'
        ? [
            `Design a clean, modern, high-contrast minimalist square channel avatar / logo mark for a social media brand named "${brandName || 'Creator Studio'}".`,
            niche ? `Channel niche: ${niche}.` : '',
            styleHint
              ? `Visual direction: ${styleHint}.`
              : 'Minimalist editorial aesthetic, refined geometric symbol, crisp contrast, clean solid or subtle gradient background.',
            'No cluttered text, no watermarks, centered iconic composition that stays sharp when cropped in a small circular profile picture.',
          ]
            .filter(Boolean)
            .join(' ')
        : [
            `Design a sleek, professional wide 16:9 social media channel banner background for "${brandName || 'Creator Studio'}".`,
            niche ? `Channel niche: ${niche}.` : '',
            styleHint
              ? `Visual direction: ${styleHint}.`
              : 'Modern editorial minimalism, clean studio lighting, balanced negative space in the center for profile safe zone.',
            'No watermarks, no small unreadable text, crisp high-resolution graphic composition.',
          ]
            .filter(Boolean)
            .join(' ');

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: IMAGE_MODEL,
        input: prompt,
        response_format: {
          type: 'image',
          aspect_ratio: aspectRatio,
        },
        store: false,
      })
    );

    const img = interaction.output_image;
    if (!img?.data) {
      throw new Error('EMPTY_AI_RESPONSE');
    }

    const mimeType =
      img.mime_type && ALLOWED_IMAGE_MIMES.has(img.mime_type) ? img.mime_type : 'image/png';
    res.json({
      kind,
      mimeType,
      imageUrl: `data:${mimeType};base64,${img.data}`,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Route 5: Existing Channel SEO & Growth Audit
app.post('/api/ai/channel-audit', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const handleOrName = cleanString(body.handleOrName, 160);
    const networkId = parseNetwork(body.networkId, 'instagram');
    const topic = cleanString(body.topic, 300);
    const currentBio = cleanString(body.currentBio, 600);

    if (handleOrName.length < 2 && topic.length < 4) {
      res.status(400).json({ error: 'Indiquez un @nom de chaîne ou décrivez son sujet.' });
      return;
    }

    const parsed = await callStructuredJson<{
      score?: number;
      summary?: string;
      strengths?: string[];
      issues?: string[];
      rewrittenBio?: string;
      quickWins?: string[];
      contentAngles?: string[];
    }>({
      systemInstruction: [
        'Tu es un auditeur senior en croissance organique et SEO sur les réseaux sociaux francophones.',
        'Tu analyses de manière honnête et concrète une chaîne existante à partir des éléments fournis (sans prétendre accéder à des statistiques privées ni inventer de faux chiffres d’abonnés).',
        'Réponds exclusivement en français professionnel, direct et immédiatement actionnable.',
      ].join(' '),
      prompt: [
        `Plateforme : ${NETWORK_LABELS[networkId]}`,
        `Nom / @identifiant : ${handleOrName || 'Non précisé'}`,
        topic ? `Sujet / Contenus actuels : ${topic}` : null,
        currentBio
          ? `Biographie actuelle :\n"""\n${currentBio}\n"""`
          : 'Biographie actuelle : Non renseignée',
        '',
        'Produis un audit structuré : score global sur 100 (basé sur la clarté du positionnement, SEO et potentiel de conversion), diagnostic synthétique, 3 points forts, 4 freins critiques, une bio réécrite prête à coller, 4 actions rapides sous 48h, et 3 angles de contenu différenciants.',
      ]
        .filter(Boolean)
        .join('\n'),
      schema: {
        type: 'object',
        properties: {
          score: { type: 'integer' },
          summary: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          issues: { type: 'array', items: { type: 'string' } },
          rewrittenBio: { type: 'string' },
          quickWins: { type: 'array', items: { type: 'string' } },
          contentAngles: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'score',
          'summary',
          'strengths',
          'issues',
          'rewrittenBio',
          'quickWins',
          'contentAngles',
        ],
      },
    });

    res.json({
      score: clampInt(parsed.score, 10, 100, 60),
      summary: cleanString(parsed.summary, 1000),
      strengths: cleanStringArray(parsed.strengths, 6, 220),
      issues: cleanStringArray(parsed.issues, 6, 220),
      rewrittenBio: cleanString(parsed.rewrittenBio, 900),
      quickWins: cleanStringArray(parsed.quickWins, 6, 220),
      contentAngles: cleanStringArray(parsed.contentAngles, 6, 220),
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Route 6: Short-Form Video Script Generator (Reels, Shorts, TikTok)
app.post('/api/ai/short-script', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const topic = cleanString(body.topic, 300);
    const rawNet = cleanString(body.networkId, 32);
    const networkId: ShortVideoNetwork = SHORT_VIDEO_NETWORKS.includes(rawNet as ShortVideoNetwork)
      ? (rawNet as ShortVideoNetwork)
      : 'tiktok';
    const durationSec =
      Number(body.durationSec) === 15 ? 15 : Number(body.durationSec) === 60 ? 60 : 30;
    const tone = parseTone(body.tone, 'dynamique');

    if (topic.length < 5) {
      res.status(400).json({ error: 'Décrivez le sujet de votre vidéo courte.' });
      return;
    }

    const formatName =
      networkId === 'instagram'
        ? 'Reel Instagram'
        : networkId === 'youtube'
        ? 'YouTube Short'
        : 'Vidéo TikTok';
    const beatsCount = durationSec === 15 ? 3 : durationSec === 60 ? 6 : 4;

    const parsed = await callStructuredJson<{
      title?: string;
      hook?: string;
      beats?: Array<{
        timecode?: string;
        voiceover?: string;
        onScreenText?: string;
        visualCue?: string;
      }>;
      cta?: string;
      caption?: string;
      hashtags?: string;
      filmingTips?: string[];
    }>({
      systemInstruction: [
        'Tu es un scénariste expert en vidéos courtes verticales à forte rétention (Reels, Shorts, TikTok) francophones.',
        'Conçois des scripts rythmés, naturels à l’oral, avec un hook fort dès les 2 premières secondes, un texte affiché à l’écran lisible et un appel à l’action crédible.',
        'Réponds uniquement en français.',
      ].join(' '),
      prompt: [
        `Format : ${formatName} (${durationSec} secondes)`,
        `Ton : ${TONE_LABELS[tone]}`,
        `Sujet de la vidéo : ${topic}`,
        '',
        `Rédige un script complet découpé en ${beatsCount} séquences chronologiques (${durationSec}s au total) avec minutage, voix-off/paroles exactes, texte à l'écran et indication visuelle/cadrage. Ajoute aussi une légende prête à poster, hashtags ciblés et 3 conseils de tournage.`,
      ].join('\n'),
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          hook: { type: 'string' },
          beats: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                timecode: { type: 'string' },
                voiceover: { type: 'string' },
                onScreenText: { type: 'string' },
                visualCue: { type: 'string' },
              },
              required: ['timecode', 'voiceover', 'onScreenText', 'visualCue'],
            },
          },
          cta: { type: 'string' },
          caption: { type: 'string' },
          hashtags: { type: 'string' },
          filmingTips: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'hook', 'beats', 'cta', 'caption', 'hashtags', 'filmingTips'],
      },
    });

    res.json({
      title: cleanString(parsed.title, 180),
      hook: cleanString(parsed.hook, 360),
      beats: (Array.isArray(parsed.beats) ? parsed.beats : []).slice(0, 8).map((b) => ({
        timecode: cleanString(b.timecode, 24),
        voiceover: cleanString(b.voiceover, 500),
        onScreenText: cleanString(b.onScreenText, 120),
        visualCue: cleanString(b.visualCue, 180),
      })),
      cta: cleanString(parsed.cta, 260),
      caption: cleanString(parsed.caption, 900),
      hashtags: cleanString(parsed.hashtags, 320),
      filmingTips: cleanStringArray(parsed.filmingTips, 5, 200),
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Route 7: Explainer Video Storyboard Planner (up to 5 minutes / 300s)
app.post('/api/ai/explainer-plan', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const topic = cleanString(body.topic, 500);
    const durationSec = clampInt(body.durationSec, 30, 300, 60);
    const aspectRatioRaw = cleanString(body.aspectRatio, 10);
    const aspectRatio: AspectRatio =
      aspectRatioRaw === '9:16' ? '9:16' : '16:9';
    const visualStyleKey = cleanString(body.visualStyle, 32);
    const visualStyle = VISUAL_STYLE_PROMPTS[visualStyleKey]
      ? visualStyleKey
      : 'photorealistic';
    const toneRaw = cleanString(body.tone, 32);
    const tone = VOICE_STYLE_PROMPTS[toneRaw] ? toneRaw : 'educatif';

    if (topic.length < 6) {
      res.status(400).json({
        error: 'Décrivez le sujet de votre vidéo explicative (6 caractères minimum).',
      });
      return;
    }

    const targetScenes =
      durationSec <= 35
        ? 4
        : durationSec <= 65
        ? 6
        : durationSec <= 125
        ? 9
        : durationSec <= 185
        ? 12
        : durationSec <= 245
        ? 15
        : 18;

    const avgSec = Math.round(durationSec / targetScenes);
    const wordsPerScene = Math.max(16, Math.min(48, Math.round(avgSec * 2.25)));

    const parsed = await callStructuredJson<{
      title?: string;
      summary?: string;
      scenes?: Array<{
        title?: string;
        durationSec?: number;
        narration?: string;
        imagePrompt?: string;
        caption?: string;
        motion?: string;
      }>;
    }>({
      systemInstruction: [
        'Tu es un réalisateur et scénariste expert en vidéos explicatives captivantes (style documentaire moderne et vulgarisation haut de gamme).',
        'Tu produis des découpages scène par scène précis, clairs et prêts pour un montage automatique (images réalistes + voix off française + sous-titres).',
        'Les champs title, summary, narration et caption doivent être en français naturel et fluide.',
        'Le champ imagePrompt doit OBLIGATOIREMENT être en anglais, très détaillé et photographique (sujet concret, décor, éclairage naturel, cadrage, profondeur de champ, texture réaliste, sans aucun texte ni logo écrit dans l’image).',
        'Adapte la longueur de narration au rythme oral français (~135 mots par minute) pour respecter fidèlement la durée cible.',
        'Varie intelligemment motion entre zoom-in, zoom-out, pan-left et pan-right.',
      ].join(' '),
      prompt: [
        `Sujet de la vidéo : ${topic}`,
        `Durée totale souhaitée : ${durationSec} secondes (max 300 s / 5 minutes)`,
        `Nombre exact de scènes : ${targetScenes} (~${avgSec} secondes et ~${wordsPerScene} mots de voix off par scène)`,
        `Format d’image : ${aspectRatio === '9:16' ? 'Vertical 9:16 (Reels/Shorts/TikTok)' : 'Horizontal 16:9 (YouTube/Explicatif)'}`,
        `Style visuel : ${visualStyle}`,
        `Ton de narration : ${tone}`,
        '',
        'Commence par une accroche immédiate dès la scène 1, développe les explications de manière logique et progressive, et termine par une conclusion mémorable.',
      ].join('\n'),
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                durationSec: { type: 'integer' },
                narration: { type: 'string' },
                imagePrompt: { type: 'string' },
                caption: { type: 'string' },
                motion: {
                  type: 'string',
                  enum: ['zoom-in', 'zoom-out', 'pan-left', 'pan-right'],
                },
              },
              required: ['title', 'durationSec', 'narration', 'imagePrompt', 'caption', 'motion'],
            },
          },
        },
        required: ['title', 'summary', 'scenes'],
      },
    });

    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    let totalDuration = 0;
    const scenes = rawScenes.slice(0, 20).map((s, idx) => {
      const remaining = Math.max(0, 300 - totalDuration);
      const sec = clampInt(s.durationSec, 4, Math.min(35, remaining || 4), avgSec);
      totalDuration += sec;
      const motionCandidate = cleanString(s.motion, 20);
      const motion: SceneMotion = ALLOWED_MOTIONS.includes(motionCandidate as SceneMotion)
        ? (motionCandidate as SceneMotion)
        : ALLOWED_MOTIONS[idx % ALLOWED_MOTIONS.length];

      return {
        id: `scene_${Date.now()}_${idx}`,
        title: cleanString(s.title, 100) || `Scène ${idx + 1}`,
        durationSec: sec,
        narration: cleanString(s.narration, 900),
        imagePrompt: cleanString(s.imagePrompt, 700),
        caption: cleanString(s.caption, 140),
        motion,
      };
    }).filter((s) => s.narration.length > 0 && s.imagePrompt.length > 0);

    if (scenes.length === 0) {
      throw new Error('EMPTY_AI_RESPONSE');
    }

    res.json({
      title: cleanString(parsed.title, 140) || topic.slice(0, 100),
      summary: cleanString(parsed.summary, 320),
      aspectRatio,
      visualStyle,
      tone,
      totalDurationSec: scenes.reduce((acc, s) => acc + s.durationSec, 0),
      scenes,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Route 8: Ultra-Realistic Image Generation (Nano Banana 3 or Flash Lite Image)
app.post('/api/ai/realistic-image', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const prompt = cleanString(body.prompt, 1000);
    const aspectRaw = cleanString(body.aspectRatio, 10);
    const aspectRatio: AspectRatio = ALLOWED_ASPECT_RATIOS.includes(aspectRaw as AspectRatio)
      ? (aspectRaw as AspectRatio)
      : '16:9';
    const styleKey = cleanString(body.style, 32);
    const styleBoost = VISUAL_STYLE_PROMPTS[styleKey] ?? VISUAL_STYLE_PROMPTS.photorealistic;
    const quality = cleanString(body.quality, 16) === 'standard' ? 'standard' : 'ultra';
    const imageSize = cleanString(body.imageSize, 4) === '2K' ? '2K' : '1K';
    const enhanceRealism = body.enhanceRealism !== false;

    if (prompt.length < 4) {
      res.status(400).json({
        error: 'Décrivez l’image à générer (4 caractères minimum).',
      });
      return;
    }

    const fullPrompt = enhanceRealism ? `${prompt}. ${styleBoost}.` : prompt;
    const ai = getGeminiClient();

    const interaction = await runWithRetry(() =>
      quality === 'ultra'
        ? ai.interactions.create({
            model: REALISTIC_IMAGE_MODEL,
            input: fullPrompt,
            response_format: {
              type: 'image',
              aspect_ratio: aspectRatio,
              image_size: imageSize,
            },
            generation_config: {
              thinking_level: 'medium',
            },
            store: false,
          })
        : ai.interactions.create({
            model: IMAGE_MODEL,
            input: fullPrompt,
            response_format: {
              type: 'image',
              aspect_ratio: aspectRatio,
            },
            store: false,
          })
    );

    const img = interaction.output_image;
    if (!img?.data) {
      throw new Error('EMPTY_AI_RESPONSE');
    }

    const rawMime = (img.mime_type || 'image/png').toLowerCase();
    const mimeType = ALLOWED_IMAGE_MIMES.has(rawMime) ? rawMime : 'image/png';

    res.json({
      imageDataUrl: `data:${mimeType};base64,${img.data}`,
      mimeType,
      aspectRatio,
      model: quality === 'ultra' ? REALISTIC_IMAGE_MODEL : IMAGE_MODEL,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const ALLOWED_TTS_LANGUAGES = new Set([
  'fr-FR',
  'en-US',
  'es-ES',
  'de-DE',
  'it-IT',
  'pt-BR',
]);

function ensureWavBuffer(rawBuffer: Buffer, mimeType?: string): Buffer {
  // Already a valid RIFF/WAVE file
  if (
    rawBuffer.length >= 12 &&
    rawBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    rawBuffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return rawBuffer;
  }
  // Parse sample rate from e.g. audio/L16;codec=pcm;rate=24000
  const rateMatch = mimeType?.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + rawBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(rawBuffer.length, 40);
  return Buffer.concat([header, rawBuffer]);
}

// Route 9: Realistic Voiceover (TTS via v1beta, returns binary audio/wav)
app.post('/api/ai/voiceover', async (req: Request, res: Response) => {
  try {
    const body = getBodyObject(req);
    const text = cleanString(body.text, 4500);
    const voiceRaw = cleanString(body.voice, 24);
    const voice: TtsVoice = ALLOWED_VOICES.includes(voiceRaw as TtsVoice)
      ? (voiceRaw as TtsVoice)
      : 'Charon';
    const toneRaw = cleanString(body.tone, 32);
    const baseStyle = VOICE_STYLE_PROMPTS[toneRaw] ?? VOICE_STYLE_PROMPTS.educatif;
    const customStyle = cleanString(body.customStyle, 220);
    const style = customStyle ? `${baseStyle} ${customStyle}` : baseStyle;
    const langRaw = cleanString(body.language, 12);
    const language = ALLOWED_TTS_LANGUAGES.has(langRaw) ? langRaw : 'fr-FR';

    if (text.length < 3) {
      res.status(400).json({ error: 'Le texte de voix off est trop court (3 caractères min.).' });
      return;
    }

    const audioAi = getAudioGeminiClient();
    const interaction = await runWithRetry(() =>
      audioAi.interactions.create({
        model: TTS_MODEL,
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language,
              voice,
            },
          ],
        },
        store: false,
      })
    );

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error('EMPTY_AI_RESPONSE');
    }

    const rawBuffer = Buffer.from(audio.data, 'base64');
    const wavBuffer = ensureWavBuffer(rawBuffer, audio.mime_type);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', String(wavBuffer.length));
    res.send(wavBuffer);
  } catch (err) {
    handleRouteError(res, err);
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Crescendo server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
