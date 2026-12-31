import { type User } from 'firebase/auth';
import {
  Box,
  CalendarClock,
  Clapperboard,
  Cloud,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  LogIn,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquare,
  Mic,
  PanelLeftClose,
  Phone,
  SearchCheck,
  Sparkles,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import { type ChatMode, type ChatThread } from './ChatStudio';

export type StudioView =
  | 'chat'
  | 'scene3d'
  | 'video'
  | 'voixoff'
  | 'images'
  | 'createur'
  | 'audit'
  | 'scripts'
  | 'pilote'
  | 'optimiseur'
  | 'reseaux';

interface FloatingSidebarProps {
  activeView: StudioView;
  activeChatMode: ChatMode;
  onSelectView: (view: StudioView) => void;
  onSelectChatMode: (mode: ChatMode) => void;
  isOpen: boolean;
  onToggleDesktop: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  threads: ChatThread[];
  activeThreadId: string | null;
  onNewChat: () => void;
  onSelectThread: (id: string) => void;
  onDeleteThread: (id: string) => void;
  kitsCount: number;
  plansCount: number;
  auditsCount: number;
  scriptsCount: number;
  user: User | null;
  authBusy: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onSignIn: () => void;
  onSignOut: () => void;
}

export function FloatingSidebar({
  activeView,
  activeChatMode,
  onSelectView,
  onSelectChatMode,
  isOpen,
  onToggleDesktop,
  mobileOpen,
  onCloseMobile,
  threads,
  activeThreadId,
  onNewChat,
  onSelectThread,
  onDeleteThread,
  kitsCount,
  plansCount,
  auditsCount,
  scriptsCount,
  user,
  authBusy,
  syncStatus,
  onSignIn,
  onSignOut,
}: FloatingSidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const toolItems: {
    id: Exclude<StudioView, 'chat'>;
    chatMode?: Exclude<ChatMode, 'chat'>;
    label: string;
    icon: typeof Layers;
    count?: number;
  }[] = [
    { id: 'video', chatMode: 'video', label: 'Vidéo & montage', icon: Film },
    { id: 'voixoff', label: 'Voix off', icon: Mic },
    { id: 'images', chatMode: 'image', label: 'Images réalistes', icon: ImageIcon },
    { id: 'createur', chatMode: 'kit', label: 'Créer une chaîne', icon: Layers, count: kitsCount },
    { id: 'audit', chatMode: 'audit', label: 'Audit de chaîne', icon: SearchCheck, count: auditsCount },
    { id: 'scripts', chatMode: 'script', label: 'Scripts vidéo', icon: Clapperboard, count: scriptsCount },
    { id: 'pilote', chatMode: 'plan', label: 'Pilote 30 jours', icon: CalendarClock, count: plansCount },
    { id: 'optimiseur', chatMode: 'optimize', label: 'Optimiseur', icon: Sparkles },
    { id: 'reseaux', label: 'Réseaux', icon: Globe },
    { id: 'scene3d', label: 'Scène 3D', icon: Box },
  ];

  const handleSelectTool = (item: (typeof toolItems)[number]) => {
    if (item.chatMode) {
      onSelectChatMode(item.chatMode);
    } else {
      onSelectView(item.id);
    }
    onCloseMobile();
  };

  const handleNewChatClick = () => {
    onNewChat();
    onCloseMobile();
  };

  const handleSelectThreadClick = (id: string) => {
    onSelectThread(id);
    onCloseMobile();
  };

  const railContent = (
    <div className="gpt-sidebar flex h-full flex-col">
      {/* Top header */}
      <div className="flex h-[52px] shrink-0 items-center justify-between px-3">
        <button
          type="button"
          onClick={handleNewChatClick}
          className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-[var(--accent-soft)]"
        >
          <svg width="20" height="20" viewBox="0 0 40 40" fill="none" aria-hidden="true" className="shrink-0">
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg, idx) => (
              <rect
                key={deg}
                x="18.2"
                y={idx % 2 === 0 ? '3.5' : '6.8'}
                width="3.6"
                height={idx % 2 === 0 ? '13.5' : '10.2'}
                rx="1.8"
                fill="#c96442"
                transform={`rotate(${deg} 20 20)`}
              />
            ))}
            <circle cx="20" cy="20" r="3.4" fill="#c96442" />
          </svg>
          <span className="font-display whitespace-nowrap text-[17px] font-medium tracking-tight text-[var(--text-primary)]">
            Crescendo
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleDesktop}
          aria-label="Réduire la barre latérale"
          title="Réduire la barre latérale"
          className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)] lg:flex"
        >
          <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fermer le menu"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)] lg:hidden"
        >
          <X className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </div>

      {/* Primary New Chat action (Claude style) */}
      <div className="px-2 pb-2 pt-1">
        <button
          type="button"
          onClick={handleNewChatClick}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium text-[#b55736] transition-colors hover:bg-[var(--accent-soft)]"
        >
          <span
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#c96442] text-white"
            aria-hidden="true"
          >
            <SquarePen className="h-3 w-3" />
          </span>
          <span className="truncate">Nouvelle discussion</span>
        </button>
      </div>

      {/* Scrollable middle: Récentes first (Claude hierarchy), then Outils */}
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {threads.length > 0 && (
          <div className="mt-2">
            <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              Récentes
            </p>
            <div className="space-y-0.5">
              {threads.map((thread) => {
                const active = activeView === 'chat' && activeThreadId === thread.id;
                return (
                  <div
                    key={thread.id}
                    className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectThreadClick(thread.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-[13px]"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                      <span className={`truncate ${active ? 'font-medium' : ''}`}>
                        {thread.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteThread(thread.id)}
                      aria-label={`Supprimer ${thread.title}`}
                      className="shrink-0 cursor-pointer rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-black/5 hover:text-[#b42318] focus:opacity-100 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className={threads.length > 0 ? 'mt-5' : 'mt-2'}>
          <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            Outils
          </p>
          <nav aria-label="Outils du studio" className="space-y-0.5">
            {toolItems.map((item) => {
              const Icon = item.icon;
              const active =
                activeView === item.id ||
                (activeView === 'chat' && !activeThreadId && item.chatMode === activeChatMode);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTool(item)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom pinned: Account & Contact */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] px-2.5 py-2.5">
        {!user ? (
          <button
            type="button"
            onClick={onSignIn}
            disabled={authBusy}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-white px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-soft)] disabled:opacity-60"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{authBusy ? 'Connexion…' : 'Connexion Google'}</span>
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1">
            <div className="flex min-w-0 items-center gap-2">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? 'Compte'}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-full border border-[var(--border-subtle)] object-cover"
                />
              ) : (
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d0d0d] text-xs font-semibold text-white">
                  {(user.displayName ?? user.email ?? 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                  {user.displayName ?? 'Compte client'}
                </p>
                <p className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                  <Cloud className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {syncStatus === 'syncing'
                      ? 'Synchro…'
                      : syncStatus === 'error'
                      ? 'Erreur synchro'
                      : 'Cloud actif'}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Déconnexion"
              title="Déconnexion"
              className="shrink-0 cursor-pointer rounded-md p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] px-1 pt-2 text-[11px] text-[var(--text-muted)]">
          <a
            href="tel:+22891200115"
            className="flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:text-[var(--text-primary)]"
            title="Appeler +228 91 20 01 15"
          >
            <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="font-mono-num whitespace-nowrap">+228 91 20 01 15</span>
          </a>
          <div className="flex items-center gap-0.5">
            <a
              href="https://wa.me/22891200115"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Écrire sur WhatsApp"
              title="WhatsApp"
              className="rounded p-1 text-[#16a34a] transition-colors hover:bg-[var(--accent-soft)]"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href="mailto:hkamile09@gmail.com"
              aria-label="Envoyer un e-mail à hkamile09@gmail.com"
              title="hkamile09@gmail.com"
              className="rounded p-1 text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)]"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/30 lg:hidden"
          onClick={onCloseMobile}
        >
          <div className="h-full w-[260px] shadow-xl" onClick={(e) => e.stopPropagation()}>
            {railContent}
          </div>
        </div>
      )}

      {/* Desktop collapsible sidebar */}
      <aside
        aria-hidden={!isOpen}
        className={`fixed bottom-0 left-0 top-0 z-30 hidden w-[260px] transition-transform duration-200 ease-out lg:block ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {railContent}
      </aside>
    </>
  );
}
