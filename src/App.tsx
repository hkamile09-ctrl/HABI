import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Loader2, Menu, PanelLeftOpen, SquarePen, Undo2, X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { type AutopilotPlan } from './components/AIAutopilot';
import { type ChannelAudit } from './components/ChannelAuditStudio';
import { type ChannelKit } from './components/ChannelCreatorStudio';
import { type ImageArtifact, type VoiceoverArtifact } from './components/ChatArtifacts';
import { type ChatMode, ChatStudio, type ChatThread } from './components/ChatStudio';
import { type ChatVideoArtifact } from './components/ChatVideoCard';
import { type VideoPrefill } from './components/ExplainerVideoStudio';
import { FloatingSidebar, type StudioView } from './components/FloatingSidebar';
import { type ShortVideoNetwork, type VideoScript } from './components/ShortScriptStudio';
import { type AspectRatioOption, type NarrationToneId, type TtsVoiceId } from './lib/mediaConstants';
import { type CampaignObjective, type NetworkId } from './data/networks';
import {
  deleteAuditCloud,
  deleteAutopilotPlanCloud,
  deleteChannelKitCloud,
  deleteScriptCloud,
  loadAllUserData,
  saveAuditCloud,
  saveAutopilotPlanCloud,
  saveChannelKitCloud,
  saveScriptCloud,
  updateAutopilotChecksCloud,
  updateChannelKitChecksCloud,
  updateChannelKitSelectionCloud,
  upsertUserProfile,
} from './lib/cloudStore';
import { auth, googleProvider } from './lib/firebase';

const Studio3DScene = lazy(() =>
  import('./components/Studio3DScene').then((m) => ({ default: m.Studio3DScene }))
);
const ExplainerVideoStudio = lazy(() =>
  import('./components/ExplainerVideoStudio').then((m) => ({ default: m.ExplainerVideoStudio }))
);
const VoiceoverStudio = lazy(() =>
  import('./components/VoiceoverStudio').then((m) => ({ default: m.VoiceoverStudio }))
);
const ImageStudio = lazy(() =>
  import('./components/ImageStudio').then((m) => ({ default: m.ImageStudio }))
);
const ChannelCreatorStudio = lazy(() =>
  import('./components/ChannelCreatorStudio').then((m) => ({ default: m.ChannelCreatorStudio }))
);
const AIAutopilot = lazy(() =>
  import('./components/AIAutopilot').then((m) => ({ default: m.AIAutopilot }))
);
const AIPostOptimizer = lazy(() =>
  import('./components/AIPostOptimizer').then((m) => ({ default: m.AIPostOptimizer }))
);
const ChannelAuditStudio = lazy(() =>
  import('./components/ChannelAuditStudio').then((m) => ({ default: m.ChannelAuditStudio }))
);
const NetworksDirectory = lazy(() =>
  import('./components/NetworksDirectory').then((m) => ({ default: m.NetworksDirectory }))
);
const ShortScriptStudio = lazy(() =>
  import('./components/ShortScriptStudio').then((m) => ({ default: m.ShortScriptStudio }))
);

const STORAGE_KEY = 'crescendo_studio_state_v5';
const CHAT_STORAGE_KEY = 'crescendo_chat_threads_v1';
const DEFAULT_NETWORKS: NetworkId[] = ['youtube', 'instagram', 'tiktok', 'linkedin'];
const VALID_VIEWS: StudioView[] = [
  'chat',
  'scene3d',
  'video',
  'voixoff',
  'images',
  'createur',
  'audit',
  'scripts',
  'pilote',
  'optimiseur',
  'reseaux',
];

const VIEW_TITLES: Record<StudioView, string> = {
  chat: 'Crescendo',
  scene3d: 'Scène 3D',
  video: 'Vidéo & montage',
  voixoff: 'Voix off',
  images: 'Images réalistes',
  createur: 'Créer une chaîne',
  audit: 'Audit de chaîne',
  scripts: 'Scripts vidéo',
  pilote: 'Pilote 30 jours',
  optimiseur: 'Optimiseur',
  reseaux: 'Réseaux',
};

interface PersistedState {
  selectedNetworks: NetworkId[];
  objective: CampaignObjective;
  channelKits: ChannelKit[];
  activeKitId: string | null;
  autopilotPlans: AutopilotPlan[];
  activeAutopilotId: string | null;
  audits: ChannelAudit[];
  activeAuditId: string | null;
  scripts: VideoScript[];
  activeScriptId: string | null;
  activeView: StudioView;
}

interface ToastState {
  id: number;
  message: string;
  onUndo?: () => void;
}

function loadPersistedState(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem('crescendo_studio_state_v4');
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function loadChatThreads(): ChatThread[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t): t is ChatThread => Boolean(t && typeof t.id === 'string' && Array.isArray(t.messages)))
      .slice(0, 30);
  } catch {
    return [];
  }
}

function ViewFallback() {
  return (
    <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-white">
      <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" aria-label="Chargement" />
    </div>
  );
}

function toShortVideoNetwork(id: NetworkId): ShortVideoNetwork {
  if (id === 'instagram' || id === 'youtube' || id === 'tiktok') return id;
  return 'tiktok';
}

export default function App() {
  const [persisted] = useState<Partial<PersistedState>>(() => loadPersistedState());

  const [activeView, setActiveView] = useState<StudioView>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // ChatGPT-style threads (persisted locally so Firestore rules remain unchanged)
  const [chatThreads, setChatThreads] = useState<ChatThread[]>(() => loadChatThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [chatMode, setChatMode] = useState<ChatMode>('chat');
  const [chatModeNonce, setChatModeNonce] = useState(0);

  const [selectedNetworks, setSelectedNetworks] = useState<NetworkId[]>(
    persisted.selectedNetworks ?? DEFAULT_NETWORKS
  );
  const [objective, setObjective] = useState<CampaignObjective>(
    persisted.objective ?? 'acquisition'
  );
  const [channelKits, setChannelKits] = useState<ChannelKit[]>(persisted.channelKits ?? []);
  const [activeKitId, setActiveKitId] = useState<string | null>(persisted.activeKitId ?? null);

  const [autopilotPlans, setAutopilotPlans] = useState<AutopilotPlan[]>(
    persisted.autopilotPlans ?? []
  );
  const [activeAutopilotId, setActiveAutopilotId] = useState<string | null>(
    persisted.activeAutopilotId ?? null
  );
  const [autopilotPrefill, setAutopilotPrefill] = useState<{
    topic: string;
    handle: string;
    nonce: number;
  } | null>(null);

  const [audits, setAudits] = useState<ChannelAudit[]>(persisted.audits ?? []);
  const [activeAuditId, setActiveAuditId] = useState<string | null>(
    persisted.activeAuditId ?? null
  );

  const [scripts, setScripts] = useState<VideoScript[]>(persisted.scripts ?? []);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(
    persisted.activeScriptId ?? null
  );
  const [scriptPrefill, setScriptPrefill] = useState<{
    topic: string;
    networkId: ShortVideoNetwork;
    nonce: number;
  } | null>(null);
  const [videoPrefill, setVideoPrefill] = useState<VideoPrefill | null>(null);
  const [voiceoverPrefill, setVoiceoverPrefill] = useState<{
    text?: string;
    voice?: TtsVoiceId;
    tone?: NarrationToneId;
    nonce: number;
  } | null>(null);

  // Firebase Auth & Cloud sync state
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [authNotice, setAuthNotice] = useState('');

  // Transient undo/status toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    const id = Date.now();
    setToast({ id, message, onUndo });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const activeThread = chatThreads.find((t) => t.id === activeThreadId) ?? null;
  const activeKit = channelKits.find((k) => k.id === activeKitId) ?? null;
  const activeAutopilot = autopilotPlans.find((p) => p.id === activeAutopilotId) ?? null;
  const activeAudit = audits.find((a) => a.id === activeAuditId) ?? null;
  const activeScript = scripts.find((s) => s.id === activeScriptId) ?? null;

  // Listen to Firebase Auth state & load user's cloud data once signed in
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (cancelled) return;
      setUser(nextUser);
      if (!nextUser) {
        setSyncStatus('idle');
        return;
      }
      setSyncStatus('syncing');
      setAuthNotice('');
      try {
        await upsertUserProfile(nextUser);
        const cloud = await loadAllUserData(nextUser.uid);
        if (cancelled) return;
        if (cloud.kits.length > 0) {
          setChannelKits(cloud.kits);
          setActiveKitId(cloud.kits[0].id);
        }
        if (cloud.plans.length > 0) {
          setAutopilotPlans(cloud.plans);
          setActiveAutopilotId(cloud.plans[0].id);
        }
        if (cloud.audits.length > 0) {
          setAudits(cloud.audits);
          setActiveAuditId(cloud.audits[0].id);
        }
        if (cloud.scripts.length > 0) {
          setScripts(cloud.scripts);
          setActiveScriptId(cloud.scripts[0].id);
        }
        setSyncStatus('synced');
      } catch (err) {
        if (cancelled) return;
        console.error('Cloud load failed:', err);
        setSyncStatus('error');
        setAuthNotice('Connexion réussie, mais impossible de synchroniser le cloud pour le moment.');
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Persist local studio cache
  useEffect(() => {
    try {
      const safeView = VALID_VIEWS.includes(activeView) ? activeView : 'chat';
      const payload: PersistedState = {
        selectedNetworks,
        objective,
        channelKits,
        activeKitId,
        autopilotPlans,
        activeAutopilotId,
        audits,
        activeAuditId,
        scripts,
        activeScriptId,
        activeView: safeView,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    selectedNetworks,
    objective,
    channelKits,
    activeKitId,
    autopilotPlans,
    activeAutopilotId,
    audits,
    activeAuditId,
    scripts,
    activeScriptId,
    activeView,
  ]);

  // Persist chat threads in localStorage (strip heavy base64 images and blob audio URLs to avoid quota overflow)
  useEffect(() => {
    try {
      const sanitized = chatThreads.slice(0, 30).map((t) => ({
        ...t,
        messages: t.messages.map((m) => {
          if (!m.artifact) return m;
          if (m.artifact.kind === 'image' || m.artifact.kind === 'voiceover') {
            return { ...m, artifact: undefined };
          }
          if (m.artifact.kind === 'video') {
            return {
              ...m,
              artifact: {
                kind: 'video' as const,
                data: {
                  ...m.artifact.data,
                  scenes: m.artifact.data.scenes.map(({ imageDataUrl: _i, audioUrl: _a, ...rest }) => ({
                    ...rest,
                    imageStatus: 'idle' as const,
                    audioStatus: 'idle' as const,
                  })),
                },
              },
            };
          }
          return m;
        }),
      }));
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors
    }
  }, [chatThreads]);

  const runCloudOp = useCallback(
    async (task: (uid: string) => Promise<void>) => {
      if (!user) return;
      setSyncStatus('syncing');
      try {
        await task(user.uid);
        setSyncStatus('synced');
      } catch (err) {
        console.error('Cloud sync error:', err);
        setSyncStatus('error');
      }
    },
    [user]
  );

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthNotice('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/popup-closed-by-user|cancelled/i.test(msg)) {
        setAuthNotice('La connexion Google a échoué. Réessayez.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthNotice('');
    try {
      await signOut(auth);
    } catch {
      setAuthNotice('Impossible de se déconnecter pour le moment.');
    }
  }, []);

  const handleSelectView = useCallback((view: StudioView) => {
    setActiveView(view);
    window.scrollTo({ top: 0 });
  }, []);

  // Chat handlers
  const handleNewChat = useCallback(() => {
    setActiveThreadId(null);
    setChatMode('chat');
    setChatModeNonce((n) => n + 1);
    setActiveView('chat');
    window.scrollTo({ top: 0 });
  }, []);

  const handleSelectChatMode = useCallback((nextMode: ChatMode) => {
    setActiveThreadId(null);
    setChatMode(nextMode);
    setChatModeNonce((n) => n + 1);
    setActiveView('chat');
    window.scrollTo({ top: 0 });
  }, []);

  const handleOpenVideoInFullEditor = useCallback((artifact: ChatVideoArtifact) => {
    setVideoPrefill({
      initialArtifact: artifact,
      nonce: Date.now(),
    });
    setActiveView('video');
    window.scrollTo({ top: 0 });
  }, []);

  const handleChatImageToVideo = useCallback((img: ImageArtifact) => {
    setVideoPrefill({
      topic: img.prompt,
      imageDataUrl: img.imageDataUrl,
      aspectRatio: img.aspectRatio,
      nonce: Date.now(),
    });
    setActiveView('video');
    window.scrollTo({ top: 0 });
  }, []);

  const handleOpenVoiceoverStudio = useCallback((artifact: VoiceoverArtifact) => {
    setVoiceoverPrefill({
      text: artifact.text,
      voice: artifact.voice,
      tone: artifact.tone,
      nonce: Date.now(),
    });
    setActiveView('voixoff');
    window.scrollTo({ top: 0 });
  }, []);

  const handleSendVoiceoverToVideo = useCallback((topic: string) => {
    setVideoPrefill({
      topic,
      nonce: Date.now(),
    });
    setActiveView('video');
    window.scrollTo({ top: 0 });
  }, []);

  const handleSelectThread = useCallback((id: string) => {
    setActiveThreadId(id);
    setActiveView('chat');
    window.scrollTo({ top: 0 });
  }, []);

  const handleUpdateThread = useCallback((updated: ChatThread) => {
    setChatThreads((prev) => {
      const others = prev.filter((t) => t.id !== updated.id);
      return [updated, ...others].slice(0, 30);
    });
    setActiveThreadId(updated.id);
  }, []);

  const handleDeleteThread = useCallback(
    (id: string) => {
      const removed = chatThreads.find((t) => t.id === id);
      const next = chatThreads.filter((t) => t.id !== id);
      setChatThreads(next);
      setActiveThreadId((prev) => (prev === id ? null : prev));
      if (removed) {
        showToast('Discussion supprimée.', () => {
          setChatThreads((prev) => [removed, ...prev.filter((t) => t.id !== removed.id)].slice(0, 30));
          setActiveThreadId(removed.id);
          dismissToast();
        });
      }
    },
    [chatThreads, dismissToast, showToast]
  );

  const handleToggleNetwork = useCallback((id: NetworkId) => {
    setSelectedNetworks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleCreateOnNetwork = useCallback((id: NetworkId) => {
    setSelectedNetworks((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setActiveView('createur');
    window.scrollTo({ top: 0 });
  }, []);

  const handleSendToAutopilot = useCallback(
    (payload: { topic: string; handle: string; networks: NetworkId[] }) => {
      setSelectedNetworks(payload.networks);
      setAutopilotPrefill({ topic: payload.topic, handle: payload.handle, nonce: Date.now() });
      setActiveView('pilote');
      window.scrollTo({ top: 0 });
    },
    []
  );

  const handleSendToScripts = useCallback(
    (payload: { topic: string; networkId?: NetworkId }) => {
      setScriptPrefill({
        topic: payload.topic.slice(0, 300),
        networkId: toShortVideoNetwork(payload.networkId ?? 'tiktok'),
        nonce: Date.now(),
      });
      setActiveView('scripts');
      window.scrollTo({ top: 0 });
    },
    []
  );

  const handleSendImageToVideo = useCallback(
    (payload: { prompt: string; imageDataUrl: string; aspectRatio: AspectRatioOption }) => {
      setVideoPrefill({
        topic: payload.prompt,
        imageDataUrl: payload.imageDataUrl,
        aspectRatio: payload.aspectRatio,
        nonce: Date.now(),
      });
      setActiveView('video');
      window.scrollTo({ top: 0 });
    },
    []
  );

  // Channel Kit handlers
  const handleSaveKit = useCallback(
    (kit: ChannelKit) => {
      setChannelKits((prev) => [kit, ...prev].slice(0, 12));
      setActiveKitId(kit.id);
      void runCloudOp((uid) => saveChannelKitCloud(uid, kit));
    },
    [runCloudOp]
  );

  const handleDeleteKit = useCallback(
    (id: string) => {
      const removed = channelKits.find((k) => k.id === id);
      const next = channelKits.filter((k) => k.id !== id);
      setChannelKits(next);
      setActiveKitId((prev) => (prev === id ? (next[0]?.id ?? null) : prev));
      void runCloudOp((uid) => deleteChannelKitCloud(uid, id));
      if (removed) {
        showToast('Kit de chaîne supprimé.', () => {
          setChannelKits((prev) => [removed, ...prev.filter((k) => k.id !== removed.id)].slice(0, 12));
          setActiveKitId(removed.id);
          void runCloudOp((uid) => saveChannelKitCloud(uid, removed));
          dismissToast();
        });
      }
    },
    [channelKits, dismissToast, runCloudOp, showToast]
  );

  const handleChooseName = useCallback(
    (kitId: string, nameIndex: number) => {
      setChannelKits((prev) =>
        prev.map((k) => (k.id === kitId ? { ...k, selectedNameIndex: nameIndex } : k))
      );
      void runCloudOp((uid) => updateChannelKitSelectionCloud(uid, kitId, nameIndex));
    },
    [runCloudOp]
  );

  const handleToggleKitCheck = useCallback(
    (kitId: string, checkIndex: number) => {
      const target = channelKits.find((k) => k.id === kitId);
      if (!target) return;
      const nextChecks = target.completedChecks.includes(checkIndex)
        ? target.completedChecks.filter((i) => i !== checkIndex)
        : [...target.completedChecks, checkIndex];

      setChannelKits((prev) =>
        prev.map((k) => (k.id === kitId ? { ...k, completedChecks: nextChecks } : k))
      );
      void runCloudOp((uid) => updateChannelKitChecksCloud(uid, kitId, nextChecks));
    },
    [channelKits, runCloudOp]
  );

  // Autopilot handlers
  const handleSaveAndApplyAutopilot = useCallback(
    (plan: AutopilotPlan) => {
      setAutopilotPlans((prev) => [plan, ...prev].slice(0, 12));
      setActiveAutopilotId(plan.id);
      setObjective(plan.objective);
      void runCloudOp((uid) => saveAutopilotPlanCloud(uid, plan));
    },
    [runCloudOp]
  );

  const handleSelectAutopilot = useCallback((plan: AutopilotPlan) => {
    setActiveAutopilotId(plan.id);
    setObjective(plan.objective);
  }, []);

  const handleToggleCalendarDone = useCallback(
    (planId: string, idx: number) => {
      const target = autopilotPlans.find((p) => p.id === planId);
      if (!target) return;
      const nextIndices = target.completedIndices.includes(idx)
        ? target.completedIndices.filter((i) => i !== idx)
        : [...target.completedIndices, idx];

      setAutopilotPlans((prev) =>
        prev.map((p) => (p.id === planId ? { ...p, completedIndices: nextIndices } : p))
      );
      void runCloudOp((uid) => updateAutopilotChecksCloud(uid, planId, nextIndices));
    },
    [autopilotPlans, runCloudOp]
  );

  const handleDeleteAutopilot = useCallback(
    (planId: string) => {
      const removed = autopilotPlans.find((p) => p.id === planId);
      const next = autopilotPlans.filter((p) => p.id !== planId);
      setAutopilotPlans(next);
      setActiveAutopilotId((prev) => (prev === planId ? (next[0]?.id ?? null) : prev));
      void runCloudOp((uid) => deleteAutopilotPlanCloud(uid, planId));
      if (removed) {
        showToast('Plan éditorial supprimé.', () => {
          setAutopilotPlans((prev) => [removed, ...prev.filter((p) => p.id !== removed.id)].slice(0, 12));
          setActiveAutopilotId(removed.id);
          void runCloudOp((uid) => saveAutopilotPlanCloud(uid, removed));
          dismissToast();
        });
      }
    },
    [autopilotPlans, dismissToast, runCloudOp, showToast]
  );

  // Channel Audit handlers
  const handleSaveAudit = useCallback(
    (audit: ChannelAudit) => {
      setAudits((prev) => [audit, ...prev].slice(0, 12));
      setActiveAuditId(audit.id);
      void runCloudOp((uid) => saveAuditCloud(uid, audit));
    },
    [runCloudOp]
  );

  const handleDeleteAudit = useCallback(
    (id: string) => {
      const removed = audits.find((a) => a.id === id);
      const next = audits.filter((a) => a.id !== id);
      setAudits(next);
      setActiveAuditId((prev) => (prev === id ? (next[0]?.id ?? null) : prev));
      void runCloudOp((uid) => deleteAuditCloud(uid, id));
      if (removed) {
        showToast('Audit supprimé.', () => {
          setAudits((prev) => [removed, ...prev.filter((a) => a.id !== removed.id)].slice(0, 12));
          setActiveAuditId(removed.id);
          void runCloudOp((uid) => saveAuditCloud(uid, removed));
          dismissToast();
        });
      }
    },
    [audits, dismissToast, runCloudOp, showToast]
  );

  // Video Script handlers
  const handleSaveScript = useCallback(
    (script: VideoScript) => {
      setScripts((prev) => [script, ...prev].slice(0, 16));
      setActiveScriptId(script.id);
      void runCloudOp((uid) => saveScriptCloud(uid, script));
    },
    [runCloudOp]
  );

  const handleDeleteScript = useCallback(
    (id: string) => {
      const removed = scripts.find((s) => s.id === id);
      const next = scripts.filter((s) => s.id !== id);
      setScripts(next);
      setActiveScriptId((prev) => (prev === id ? (next[0]?.id ?? null) : prev));
      void runCloudOp((uid) => deleteScriptCloud(uid, id));
      if (removed) {
        showToast('Script supprimé.', () => {
          setScripts((prev) => [removed, ...prev.filter((s) => s.id !== removed.id)].slice(0, 16));
          setActiveScriptId(removed.id);
          void runCloudOp((uid) => saveScriptCloud(uid, removed));
          dismissToast();
        });
      }
    },
    [dismissToast, runCloudOp, scripts, showToast]
  );

  const headerTitle =
    activeView === 'chat' && activeThread ? activeThread.title : VIEW_TITLES[activeView];

  return (
    <div className="studio-canvas-bg min-h-screen text-[var(--text-primary)]">
      <FloatingSidebar
        activeView={activeView}
        activeChatMode={chatMode}
        onSelectView={handleSelectView}
        onSelectChatMode={handleSelectChatMode}
        isOpen={sidebarOpen}
        onToggleDesktop={() => setSidebarOpen((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        threads={chatThreads}
        activeThreadId={activeThreadId}
        onNewChat={handleNewChat}
        onSelectThread={handleSelectThread}
        onDeleteThread={handleDeleteThread}
        kitsCount={channelKits.length}
        plansCount={autopilotPlans.length}
        auditsCount={audits.length}
        scriptsCount={scripts.length}
        user={user}
        authBusy={authBusy}
        syncStatus={syncStatus}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <div
        className={`flex min-h-screen flex-col transition-[padding-left] duration-200 ease-out ${
          sidebarOpen ? 'lg:pl-[260px]' : 'lg:pl-0'
        }`}
      >
        {/* Minimal Claude-style sticky top bar */}
        <header className="sticky top-0 z-20 flex h-[52px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)]/70 bg-[#faf9f5] px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] lg:hidden"
            >
              <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Afficher la barre latérale"
                title="Afficher la barre latérale"
                className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] lg:flex"
              >
                <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            )}

            <span className="font-display truncate px-1 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              {headerTitle}
            </span>
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            aria-label="Nouvelle discussion"
            title="Nouvelle discussion"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
          >
            <SquarePen className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </header>

        {authNotice && (
          <div
            role="alert"
            className="mx-auto mt-2 w-[calc(100%-2rem)] max-w-[1080px] rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#b91c1c]"
          >
            {authNotice}
          </div>
        )}

        {activeView === 'chat' ? (
          <main className="flex-1">
            <ChatStudio
              thread={activeThread}
              requestedMode={chatMode}
              modeNonce={chatModeNonce}
              selectedNetworks={selectedNetworks}
              objective={objective}
              onUpdateThread={handleUpdateThread}
              onSaveKit={handleSaveKit}
              onSaveAudit={handleSaveAudit}
              onSaveScript={handleSaveScript}
              onSavePlan={handleSaveAndApplyAutopilot}
              onOpenStudio={handleSelectView}
              onOpenVideoInFullEditor={handleOpenVideoInFullEditor}
              onSendImageToVideo={handleChatImageToVideo}
              onOpenVoiceoverStudio={handleOpenVoiceoverStudio}
              onSendVoiceoverToVideo={handleSendVoiceoverToVideo}
            />
          </main>
        ) : activeView === 'scene3d' ? (
          <main className="flex-1 overflow-hidden">
            <Suspense fallback={<ViewFallback />}>
              <Studio3DScene />
            </Suspense>
          </main>
        ) : (
          <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 pb-16 pt-4 sm:px-6 lg:px-8">
            <Suspense fallback={<ViewFallback />}>
              {activeView === 'video' && (
                <ExplainerVideoStudio prefill={videoPrefill} />
              )}

              {activeView === 'voixoff' && (
                <VoiceoverStudio
                  prefill={voiceoverPrefill}
                  onSendToVideo={handleSendVoiceoverToVideo}
                />
              )}

              {activeView === 'images' && (
                <ImageStudio onSendImageToVideo={handleSendImageToVideo} />
              )}

              {activeView === 'createur' && (
                <ChannelCreatorStudio
                  selectedNetworks={selectedNetworks}
                  onToggleNetwork={handleToggleNetwork}
                  activeKit={activeKit}
                  savedKits={channelKits}
                  onSaveKit={handleSaveKit}
                  onSelectKit={setActiveKitId}
                  onDeleteKit={handleDeleteKit}
                  onChooseName={handleChooseName}
                  onToggleCheck={handleToggleKitCheck}
                  onSendToAutopilot={handleSendToAutopilot}
                  onSendToScripts={handleSendToScripts}
                />
              )}

              {activeView === 'audit' && (
                <ChannelAuditStudio
                  activeAudit={activeAudit}
                  savedAudits={audits}
                  onSaveAudit={handleSaveAudit}
                  onSelectAudit={setActiveAuditId}
                  onDeleteAudit={handleDeleteAudit}
                  onSendToAutopilot={handleSendToAutopilot}
                  onSendToScripts={handleSendToScripts}
                />
              )}

              {activeView === 'scripts' && (
                <ShortScriptStudio
                  activeScript={activeScript}
                  savedScripts={scripts}
                  prefill={scriptPrefill}
                  onSaveScript={handleSaveScript}
                  onSelectScript={setActiveScriptId}
                  onDeleteScript={handleDeleteScript}
                />
              )}

              {activeView === 'pilote' && (
                <AIAutopilot
                  selectedCampaignIds={selectedNetworks}
                  onToggleCampaignNetwork={handleToggleNetwork}
                  objective={objective}
                  onChangeObjective={setObjective}
                  activePlan={activeAutopilot}
                  savedPlans={autopilotPlans}
                  prefill={autopilotPrefill}
                  onSaveAndApply={handleSaveAndApplyAutopilot}
                  onSelectPlan={handleSelectAutopilot}
                  onToggleCalendarDone={handleToggleCalendarDone}
                  onDeletePlan={handleDeleteAutopilot}
                  onSendToScripts={handleSendToScripts}
                />
              )}

              {activeView === 'optimiseur' && <AIPostOptimizer />}

              {activeView === 'reseaux' && (
                <NetworksDirectory
                  selectedNetworks={selectedNetworks}
                  onToggleNetwork={handleToggleNetwork}
                  onCreateOnNetwork={handleCreateOnNetwork}
                />
              )}
            </Suspense>
          </main>
        )}
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border border-[#2c2b28] bg-[#141413] px-4 py-2.5 text-xs font-medium text-[#faf9f5] shadow-lg"
        >
          <span>{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={toast.onUndo}
              className="flex cursor-pointer items-center gap-1 rounded-md bg-white/15 px-2 py-1 text-xs font-semibold text-white transition-colors hover:bg-white/25"
            >
              <Undo2 className="h-3 w-3" aria-hidden="true" />
              <span>Annuler</span>
            </button>
          )}
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Fermer la notification"
            className="cursor-pointer rounded p-0.5 text-white/70 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
