# CLAUDE.md

Crescendo is a French-language React + Express studio for creating and growing social media channels (Instagram, TikTok, YouTube, LinkedIn, X, Facebook) backed by server-side Gemini API routes, Firebase Auth (Google Sign-In), and Firestore cloud sync.

## Commands

- `npm run dev` — Start Express + Vite middleware server on port 3000 (`tsx server.ts`)
- `npm run build` — Build frontend bundle into `dist/` (`vite build`)
- `npm run lint` — Type-check TypeScript (`tsc --noEmit`)
- `npx eslint firestore.rules` — Validate Firestore security rules

## Architecture

- `server.ts` — Express API server (port 3000) exposing:
  - `GET /api/health` (returns `{ ok, aiConfigured, fallbackProviders }` — provider names only)
  - `POST /api/ai/chat` — Stateless multi-turn SSE streaming chat (`gemini-helium`), with optional OpenAI-compatible fallback (`groq`, `mistral`, `openrouter`) if `GEMINI_API_KEY` is missing or hits quota/503
  - `POST /api/ai/explainer-plan` — Structured explainer video storyboard up to 5 min (`gemini-helium`)
  - `POST /api/ai/realistic-image` — Realistic image generation (`gemini-nano-banana-3` 1K/2K or `gemini-3.1-flash-lite-image`)
  - `POST /api/ai/voiceover` — French TTS narration returning binary `audio/wav` (`gemini-3.8-flash-lite-tts` via `v1beta`)
  - `POST /api/ai/channel-kit` — Full channel creation kit (names, bios, SEO keywords, tags, pillars, checklist)
  - `POST /api/ai/channel-visual` — AI logo (`1:1`) & banner (`16:9`) via `gemini-3.1-flash-lite-image` (returns base64 data URL; never stored in Firestore)
  - `POST /api/ai/channel-audit` — Existing channel SEO & growth audit
  - `POST /api/ai/short-script` — Timestamped Reels/Shorts/TikTok script generator
  - `POST /api/ai/autopilot` — 14- or 30-day editorial calendar with network routing
  - `POST /api/ai/optimize-post` — Copywriting post optimizer (3 variants)
- `src/App.tsx` — Root shell defaulting to the ChatGPT-style chat studio, with Firebase Auth listener, Firestore sync + `localStorage` fallback (`crescendo_studio_state_v5`, `crescendo_chat_threads_v1`), lazy-loaded structured studios, sticky minimal top bar, and collapsible left sidebar
- `src/data/networks.ts` — Single source of truth for platform metadata, bio limits, SEO tips, `SOCIAL_NETWORK_MAP`, and `OBJECTIVE_OPTIONS`
- `src/lib/firebase.ts` — Firebase init (explicit `firestoreDatabaseId`) and structured error handler
- `src/lib/cloudStore.ts` — User-scoped Firestore CRUD adhering strictly to `firebase-blueprint.json` and `firestore.rules`
- `src/lib/format.ts` — Shared French date formatter, slugify, download, clipboard, and formula-safe CSV helpers
- `src/lib/mediaConstants.ts` — Shared style/voice/duration/motion presets, timecode formatter, SRT builder, and MediaRecorder detection
- `src/lib/videoRenderer.ts` — Shared HTML5 canvas renderer with Ken Burns motion, transitions, wrapped subtitles, and title overlay
- `src/components/` — `ChatStudio`, `ChatVideoCard`, `ChatArtifacts`, `ExplainerVideoStudio` (5-min storyboard + timeline montage + WebM/MP4 export), `ImageStudio` (realistic Nano Banana 3 gallery), `FloatingSidebar`, `ChannelCreatorStudio`, `ChannelVisualGenerator`, `ChannelAuditStudio`, `ShortScriptStudio`, `AIAutopilot`, `AIPostOptimizer`, `NetworksDirectory`, `ShareActions`, `StudioSkeleton`, `ErrorBoundary`
- `vite.config.ts` — Keeps `server.allowedHosts: true as const` so proxied preview hostnames are not blocked with HTTP 403

## Conventions & Guardrails

- **Language**: All UI copy, error messages, and AI outputs are in concise, professional French.
- **UI Theme**: Minimalist ChatGPT-inspired light palette (`#ffffff` canvas, `#f9f9f9` sidebar, `#f4f4f4` user bubbles, `#0d0d0d` obsidian buttons in `src/index.css`). Do not re-add 3D/WebGL code or color switchers.
- **Secrets**: Keep `GEMINI_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, and `OPENROUTER_API_KEY` strictly server-side in `process.env`. Never expose API keys or key-input UI in the browser.
- **Firestore**:
  - Always pass `firebaseConfig.firestoreDatabaseId` to `getFirestore`.
  - Keep `where('ownerId', '==', uid)` and `limit(...)` on collection reads.
  - Never persist base64 images to Firestore documents.
  - Keep `maxLength` attributes, `src/lib/cloudStore.ts` clamps, `firebase-blueprint.json`, and `firestore.rules` synchronized.
- **Runtime**: Avoid `window.alert` and `window.open`; use `<a target="_blank" rel="noopener noreferrer">` for external links.
- **Security**: Keep per-IP rate limiting on `/api/ai/*`, MIME allowlist on generated images, formula neutralization in CSV exports, and `X-Content-Type-Options: nosniff`.
