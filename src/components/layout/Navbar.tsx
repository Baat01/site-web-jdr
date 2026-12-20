import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  ChevronDown,
  Compass,
  Crown,
  Eye,
  Image,
  KeyRound,
  LogIn,
  LogOut,
  Menu,
  Network,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { useAuth, type PreviewRole } from '../../contexts/AuthContext';
import { fetchAllProfiles, resetPreviewData } from '../../data/dataService';
import type { Profile } from '../../types/database';
import { AuthModal } from './AuthModal';

export interface NavModuleItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

/**
 * Registre modulaire des onglets JDR :
 * ajoutez une entrée ici + une route dans App.tsx pour intégrer un nouveau module.
 */
export const NAV_MODULES: NavModuleItem[] = [
  { to: '/', label: 'Système Central', shortLabel: 'Accueil', icon: Compass },
  { to: '/ranking', label: "Classement de l'École", shortLabel: 'Classement', icon: Trophy },
  { to: '/stele', label: 'Stèle des 10 Puissances', shortLabel: 'Top 10', icon: Crown },
  { to: '/tournaments', label: 'Tournois', shortLabel: 'Tournois', icon: Swords },
  { to: '/chroniques', label: 'Chroniques', shortLabel: 'Chroniques', icon: BookOpen },
  { to: '/codex', label: 'Codex / Bingo Book', shortLabel: 'Bingo Book', icon: BookOpen },
  { to: '/glossary', label: 'Glossaire & Relations', shortLabel: 'Glossaire', icon: Network },
  { to: '/portraits', label: 'Visionneuse de Portraits', shortLabel: 'Portraits', icon: Image },
  { to: '/character-sheet', label: 'Fiche de Personnage', shortLabel: 'Fiche Perso', icon: ScrollText },
  {
    to: '/admin',
    label: 'Gestion Joueurs & Tokens',
    shortLabel: 'MJ',
    icon: KeyRound,
    adminOnly: true,
  },
];

const PREVIEW_ROLE_OPTIONS: { value: PreviewRole; label: string }[] = [
  { value: 'GUEST', label: 'Visiteur' },
  { value: 'ILLISIO', label: 'Illisio' },
  { value: 'KAYN', label: 'Kayn' },
  { value: 'LIOS', label: 'Lios' },
  { value: 'ADMIN', label: 'MJ (ADMIN)' },
];

const PRIORITY_NAMES = ['illisio', 'kayn', 'lios'];

function sortPlayerProfiles(list: Profile[]): Profile[] {
  return [...list]
    .filter((p) => p.role !== 'ADMIN')
    .sort((a, b) => {
      const an = (a.username || '').trim().toLowerCase();
      const bn = (b.username || '').trim().toLowerCase();
      const ai = PRIORITY_NAMES.indexOf(an);
      const bi = PRIORITY_NAMES.indexOf(bn);
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return (a.username || a.id).localeCompare(b.username || b.id);
    });
}

export function Navbar({ bannerOnly = false }: { bannerOnly?: boolean }) {
  const {
    isPreviewMode,
    isAuthenticated,
    isAdmin,
    isRealAdmin,
    isViewingAs,
    viewAsTarget,
    setViewAsTarget,
    clearViewAs,
    profile,
    previewRole,
    setPreviewRole,
    signOut,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  // Sélecteur MJ « Voir en tant que… » (strictement réservé à isRealAdmin en mode Supabase)
  const [viewAsProfiles, setViewAsProfiles] = useState<Profile[]>([]);
  const [viewAsMenuOpen, setViewAsMenuOpen] = useState(false);
  const viewAsBtnRef = useRef<HTMLButtonElement>(null);
  const viewAsMenuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    if (!isRealAdmin || isPreviewMode) {
      setViewAsProfiles([]);
      return;
    }
    let active = true;
    fetchAllProfiles()
      .then((list) => {
        if (!active) return;
        setViewAsProfiles(sortPlayerProfiles(list));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isRealAdmin, isPreviewMode]);

  useEffect(() => {
    if (!viewAsMenuOpen) return;
    const updatePos = () => {
      const el = viewAsBtnRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = 260;
      const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
      setMenuPos({ top: rect.bottom + 6, left, width });
    };
    updatePos();
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        viewAsBtnRef.current?.contains(target) ||
        viewAsMenuRef.current?.contains(target)
      ) {
        return;
      }
      setViewAsMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewAsMenuOpen(false);
    };
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [viewAsMenuOpen]);

  const visibleModules = NAV_MODULES.filter((m) => !m.adminOnly || isAdmin);

  const viewAsLabel = useMemo(() => {
    if (!isViewingAs || !viewAsTarget) return 'Ma vue MJ (ADMIN)';
    if (viewAsTarget.mode === 'visitor') return 'Visiteur';
    return viewAsTarget.profile.username || viewAsTarget.profile.id.slice(0, 8);
  }, [isViewingAs, viewAsTarget]);

  const handleResetPreview = () => {
    resetPreviewData();
    window.location.reload();
  };

  const handleSelectViewAs = (next: typeof viewAsTarget) => {
    setViewAsTarget(next);
    setViewAsMenuOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-sky-400/20 bg-[#040814]/90 backdrop-blur-md">
        {/* Bandeau Mode Aperçu Local (uniquement si Supabase non configuré) */}
        {isPreviewMode && (
          <div className="border-b border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 sm:px-4">
            <div className="mx-auto flex max-w-7xl flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-2 sm:items-center">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300 sm:mt-0" />
                <span className="leading-snug">
                  <strong>Mode Aperçu Local</strong> (Supabase non configuré) — données publiques
                  uniquement, sans spoilers MJ.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-amber-300/90">Simuler rôle :</span>
                <div className="flex flex-wrap rounded border border-amber-400/30 bg-slate-950/70 p-0.5">
                  {PREVIEW_ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPreviewRole(opt.value)}
                      className={`min-h-[32px] rounded px-2 py-0.5 font-mono text-[11px] transition sm:min-h-0 ${
                        previewRole === opt.value
                          ? 'bg-amber-400/25 text-amber-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleResetPreview}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded border border-amber-400/30 px-2 py-0.5 font-mono text-[11px] text-amber-200 transition hover:bg-amber-400/15 sm:min-h-0"
                  title="Réinitialiser les modifications locales"
                >
                  <RotateCcw className="h-3 w-3" />
                  Réinitialiser
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bandeau Mode Aperçu MJ (« Voir en tant que… » — lecture seule) */}
        {!isPreviewMode && isViewingAs && (
          <div className="border-b border-amber-400/45 bg-gradient-to-r from-amber-500/20 via-sky-500/15 to-amber-500/20 px-3 py-2 text-xs text-amber-100 sm:px-4">
            <div className="mx-auto flex max-w-7xl flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-2 sm:items-center">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-amber-300 sm:mt-0" />
                <span className="leading-snug">
                  <strong>Mode Aperçu MJ</strong> — Vous voyez le site exactement comme{' '}
                  <strong className="text-orv-cyan">{viewAsLabel}</strong> (lecture seule).
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap rounded border border-amber-400/35 bg-slate-950/75 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleSelectViewAs({ mode: 'visitor' })}
                    className={`min-h-[30px] rounded px-2 py-0.5 font-mono text-[11px] transition sm:min-h-0 ${
                      viewAsTarget?.mode === 'visitor'
                        ? 'bg-orv-cyan/25 text-cyan-100'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Visiteur
                  </button>
                  {viewAsProfiles.map((p) => {
                    const active =
                      viewAsTarget?.mode === 'user' && viewAsTarget.profile.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectViewAs({ mode: 'user', profile: p })}
                        className={`min-h-[30px] rounded px-2 py-0.5 font-mono text-[11px] transition sm:min-h-0 ${
                          active
                            ? 'bg-orv-cyan/25 text-cyan-100'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {p.username || p.id.slice(0, 6)}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={clearViewAs}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-amber-300/70 bg-amber-500/25 px-3 py-1 font-display text-xs font-bold uppercase tracking-wider text-amber-50 transition hover:bg-amber-400/35 sm:min-h-0"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Quitter l’aperçu (Vue MJ)
                </button>
              </div>
            </div>
          </div>
        )}

        {!bannerOnly && (
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Logo système ORV */}
          <NavLink to="/" className="group flex shrink-0 items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-md border border-orv-cyan/50 bg-orv-cyan/10 shadow-[0_0_16px_rgba(0,210,255,0.22)] transition group-hover:border-orv-cyan">
              <span className="h-3.5 w-3.5 rotate-45 border border-orv-cyan bg-orv-cyan/30" />
            </div>
            <div className="leading-tight">
              <div className="font-display text-sm font-bold uppercase tracking-[0.16em] text-cyan-100 sm:text-base">
                Shining Diamond
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sky-400/80">
                Archive Système // JDR
              </div>
            </div>
          </NavLink>

          {/* Navigation Desktop */}
          <nav className="hidden items-center gap-1 xl:flex">
            {visibleModules.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1.5 font-display text-[13px] font-semibold tracking-wide transition ${
                      isActive
                        ? item.adminOnly
                          ? 'border-amber-400/70 bg-amber-500/15 text-amber-100 shadow-[0_0_15px_rgba(251,191,36,0.2)]'
                          : 'border-orv-cyan/70 bg-orv-cyan/15 text-cyan-100 shadow-[0_0_15px_rgba(0,210,255,0.22)]'
                        : 'border-transparent text-slate-300 hover:border-sky-400/30 hover:bg-sky-500/10 hover:text-white'
                    }`
                  }
                >
                  <Icon className={`h-4 w-4 ${item.adminOnly ? 'text-amber-300' : 'text-orv-sky'}`} />
                  {item.shortLabel}
                </NavLink>
              );
            })}
          </nav>

          {/* Statut utilisateur & sélecteur MJ */}
          <div className="flex items-center gap-2">
            {/* Bouton MJ « Voir en tant que… » (desktop) */}
            {isRealAdmin && !isPreviewMode && (
              <button
                ref={viewAsBtnRef}
                type="button"
                onClick={() => setViewAsMenuOpen((v) => !v)}
                className={`hidden items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[11px] transition sm:inline-flex ${
                  isViewingAs
                    ? 'border-orv-cyan/70 bg-orv-cyan/15 text-cyan-100'
                    : 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:border-amber-300/70 hover:bg-amber-500/20'
                }`}
                title="Prévisualiser le site en tant que visiteur ou joueur"
              >
                <Eye className="h-3.5 w-3.5" />
                <span className="max-w-[110px] truncate">
                  {isViewingAs ? `Vue : ${viewAsLabel}` : 'Voir en tant que…'}
                </span>
                <ChevronDown className={`h-3 w-3 transition ${viewAsMenuOpen ? 'rotate-180' : ''}`} />
              </button>
            )}

            {isAuthenticated ? (
              <div className="hidden items-center gap-2 sm:flex">
                <div
                  className={`flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs ${
                    isAdmin
                      ? 'border-amber-400/50 bg-amber-500/10 text-amber-200'
                      : 'border-sky-400/35 bg-sky-500/10 text-sky-100'
                  }`}
                >
                  {isAdmin ? (
                    <Shield className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <User className="h-3.5 w-3.5 text-sky-300" />
                  )}
                  <span className="max-w-[130px] truncate font-display font-semibold tracking-wide">
                    {profile?.username || 'Utilisateur'}
                  </span>
                  {isAdmin && (
                    <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                      MJ
                    </span>
                  )}
                </div>
                {!isPreviewMode && !isViewingAs && (
                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="orv-btn-ghost px-2.5 py-1.5 text-xs"
                    title="Se déconnecter"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ) : (
              !isPreviewMode &&
              !isViewingAs && (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="orv-btn-primary px-3 py-1.5 text-xs"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Connexion
                </button>
              )
            )}

            {/* Bouton menu mobile */}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="flex h-[44px] w-[44px] items-center justify-center rounded-md border border-sky-400/30 bg-slate-900/70 text-slate-200 xl:hidden"
              aria-label="Menu de navigation"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
          </div>
        )}

        {/* Navigation Mobile / Tablette */}
        {!bannerOnly && mobileOpen && (
          <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-sky-400/20 bg-[#040a1a] px-4 py-3 xl:hidden">
            <nav className="flex flex-col gap-1.5">
              {visibleModules.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex min-h-[44px] items-center gap-2.5 rounded-md border px-3 py-2.5 font-display text-sm font-semibold tracking-wider ${
                        isActive
                          ? item.adminOnly
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                            : 'border-orv-cyan/70 bg-orv-cyan/15 text-cyan-100'
                          : 'border-sky-400/15 text-slate-300 hover:bg-sky-500/10'
                      }`
                    }
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${item.adminOnly ? 'text-amber-300' : 'text-orv-sky'}`} />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>

            {/* Section mobile MJ « Voir en tant que… » */}
            {isRealAdmin && !isPreviewMode && (
              <div className="mt-3 space-y-2 border-t border-amber-400/20 pt-3">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-amber-300">
                  <Eye className="h-3.5 w-3.5" />
                  Voir en tant que… (MJ)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      clearViewAs();
                      setMobileOpen(false);
                    }}
                    className={`min-h-[38px] rounded border px-2.5 py-1 font-mono text-xs ${
                      !isViewingAs
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-sky-400/20 bg-slate-900/70 text-slate-300'
                    }`}
                  >
                    Ma vue MJ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectViewAs({ mode: 'visitor' });
                      setMobileOpen(false);
                    }}
                    className={`min-h-[38px] rounded border px-2.5 py-1 font-mono text-xs ${
                      viewAsTarget?.mode === 'visitor'
                        ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100'
                        : 'border-sky-400/20 bg-slate-900/70 text-slate-300'
                    }`}
                  >
                    Visiteur
                  </button>
                  {viewAsProfiles.map((p) => {
                    const active =
                      viewAsTarget?.mode === 'user' && viewAsTarget.profile.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          handleSelectViewAs({ mode: 'user', profile: p });
                          setMobileOpen(false);
                        }}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-xs ${
                          active
                            ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100'
                            : 'border-sky-400/20 bg-slate-900/70 text-slate-300'
                        }`}
                      >
                        <span>{p.username || p.id.slice(0, 6)}</span>
                        {p.can_edit_bingo_book && (
                          <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1 text-[9px] text-emerald-300">
                            BB
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-3 border-t border-sky-400/15 pt-3">
              {isAuthenticated ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-display font-semibold text-sky-200">
                    {profile?.username} {isAdmin ? '(MJ · ADMIN)' : '(Joueur)'}
                  </span>
                  {!isPreviewMode && !isViewingAs && (
                    <button
                      type="button"
                      onClick={() => {
                        signOut();
                        setMobileOpen(false);
                      }}
                      className="orv-btn-ghost min-h-[40px] px-3 py-1.5 text-xs"
                    >
                      Déconnexion
                    </button>
                  )}
                </div>
              ) : (
                !isPreviewMode &&
                !isViewingAs && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setAuthOpen(true);
                    }}
                    className="orv-btn-primary min-h-[44px] w-full text-xs"
                  >
                    <LogIn className="h-4 w-4" />
                    Connexion / Inscription
                  </button>
                )
              )}
            </div>
          </div>
        )}
      </header>

      {/* Menu déroulant MJ en Portal (toujours au-dessus de tous les cadres) */}
      {viewAsMenuOpen &&
        isRealAdmin &&
        !isPreviewMode &&
        menuPos &&
        createPortal(
          <div
            ref={viewAsMenuRef}
            style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width }}
            className="fixed z-[9999] rounded-lg border border-amber-400/45 bg-[#050b1c]/98 p-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.75)] backdrop-blur-md"
          >
            <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-amber-300/85">
              Prévisualiser la vue exacte
            </div>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                clearViewAs();
                setViewAsMenuOpen(false);
              }}
              className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                !isViewingAs
                  ? 'bg-amber-500/20 font-semibold text-amber-100'
                  : 'text-slate-200 hover:bg-sky-500/15'
              }`}
            >
              <span className="flex items-center gap-2">
                <Shield className="h-3.5 w-3.5 text-amber-300" />
                Ma vue MJ (ADMIN)
              </span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelectViewAs({ mode: 'visitor' });
              }}
              className={`mt-0.5 flex min-h-[38px] w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                viewAsTarget?.mode === 'visitor'
                  ? 'bg-orv-cyan/20 font-semibold text-cyan-100'
                  : 'text-slate-200 hover:bg-sky-500/15'
              }`}
            >
              <span className="flex items-center gap-2">
                <Eye className="h-3.5 w-3.5 text-sky-300" />
                Visiteur (non connecté)
              </span>
            </button>

            <div className="my-1 border-t border-sky-400/15" />

            <div className="max-h-60 overflow-y-auto">
              {viewAsProfiles.map((p) => {
                const active =
                  viewAsTarget?.mode === 'user' && viewAsTarget.profile.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectViewAs({ mode: 'user', profile: p });
                    }}
                    className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                      active
                        ? 'bg-orv-cyan/20 font-semibold text-cyan-100'
                        : 'text-slate-200 hover:bg-sky-500/15'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <User className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                      <span className="truncate">{p.username || p.id.slice(0, 8)}</span>
                    </span>
                    {p.can_edit_bingo_book && (
                      <span
                        title="Détient un Bingo Book (visible uniquement par le MJ)"
                        className="shrink-0 rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-300"
                      >
                        BB
                      </span>
                    )}
                  </button>
                );
              })}
              {viewAsProfiles.length === 0 && (
                <div className="px-2.5 py-2 text-[11px] text-slate-500">
                  Aucun profil joueur trouvé.
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}
