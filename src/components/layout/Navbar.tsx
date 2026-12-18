import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  Crown,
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
import { resetPreviewData } from '../../data/dataService';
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
  { value: 'ILLISIO', label: 'Illisio (Bingo Book)' },
  { value: 'KAYN', label: 'Kayn' },
  { value: 'LIOS', label: 'Lios' },
  { value: 'ADMIN', label: 'MJ (ADMIN)' },
];

export function Navbar() {
  const {
    isPreviewMode,
    isAuthenticated,
    isAdmin,
    canEditBingoBook,
    profile,
    previewRole,
    setPreviewRole,
    signOut,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const visibleModules = NAV_MODULES.filter((m) => !m.adminOnly || isAdmin);

  const handleResetPreview = () => {
    resetPreviewData();
    window.location.reload();
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-sky-400/20 bg-[#040814]/90 backdrop-blur-md">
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

          {/* Statut utilisateur */}
          <div className="flex items-center gap-2">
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
                  <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                    {isAdmin ? 'MJ' : 'Joueur'}
                  </span>
                  {!isAdmin && canEditBingoBook && (
                    <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                      Bingo
                    </span>
                  )}
                </div>
                {!isPreviewMode && (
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
              !isPreviewMode && (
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

        {/* Navigation Mobile / Tablette */}
        {mobileOpen && (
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

            <div className="mt-3 border-t border-sky-400/15 pt-3">
              {isAuthenticated ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-display font-semibold text-sky-200">
                    {profile?.username} ({isAdmin ? 'MJ · ADMIN' : canEditBingoBook ? 'Joueur · Bingo' : 'Joueur'})
                  </span>
                  {!isPreviewMode && (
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
                !isPreviewMode && (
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

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}
