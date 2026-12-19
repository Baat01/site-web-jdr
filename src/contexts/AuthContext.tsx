import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { setViewAsReadOnly } from '../data/dataService';
import { getPlayerTechnicalPassword, resolvePlayerAccount } from '../lib/playerAccounts';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Profile, UserRole } from '../types/database';

export type PreviewRole = 'GUEST' | 'ILLISIO' | 'KAYN' | 'LIOS' | 'ADMIN';

export type ViewAsTarget =
  | null
  | { mode: 'visitor' }
  | { mode: 'user'; profile: Profile };

interface AuthContextValue {
  isPreviewMode: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  realProfile: Profile | null;
  effectiveProfile: Profile | null;
  effectiveUserId: string | null;
  role: PreviewRole;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isRealAdmin: boolean;
  isViewingAs: boolean;
  viewAsTarget: ViewAsTarget;
  setViewAsTarget: (target: ViewAsTarget) => void;
  clearViewAs: () => void;
  canEditBingoBook: boolean;
  previewRole: PreviewRole;
  setPreviewRole: (role: PreviewRole) => void;
  signInAsPlayer: (characterName: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, username: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const PREVIEW_ROLE_KEY = 'jdr_orv_preview_role';
const VIEW_AS_KEY = 'jdr_orv_view_as_target';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function parseSavedPreviewRole(saved: string | null): PreviewRole {
  if (
    saved === 'GUEST' ||
    saved === 'ILLISIO' ||
    saved === 'KAYN' ||
    saved === 'LIOS' ||
    saved === 'ADMIN'
  ) {
    return saved;
  }
  if (saved === 'BINGO_USER') return 'ILLISIO';
  if (saved === 'USER') return 'KAYN';
  return 'ADMIN';
}

function loadSavedViewAs(): ViewAsTarget {
  try {
    const raw = sessionStorage.getItem(VIEW_AS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ViewAsTarget;
    if (parsed && parsed.mode === 'visitor') return parsed;
    if (parsed && parsed.mode === 'user' && parsed.profile?.id) return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveViewAs(target: ViewAsTarget): void {
  try {
    if (!target) {
      sessionStorage.removeItem(VIEW_AS_KEY);
    } else {
      sessionStorage.setItem(VIEW_AS_KEY, JSON.stringify(target));
    }
  } catch {
    // Ignore storage errors
  }
}

function derivePlayerRole(targetProfile: Profile | null): PreviewRole {
  if (!targetProfile) return 'GUEST';
  if (targetProfile.role === 'ADMIN') return 'ADMIN';
  const matched = resolvePlayerAccount(targetProfile.username || '');
  if (matched?.key === 'illisio') return 'ILLISIO';
  if (matched?.key === 'lios') return 'LIOS';
  if (matched?.key === 'kayn') return 'KAYN';
  return targetProfile.can_edit_bingo_book ? 'ILLISIO' : 'KAYN';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [realProfile, setRealProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const [previewRole, setPreviewRoleState] = useState<PreviewRole>(() => {
    try {
      return parseSavedPreviewRole(localStorage.getItem(PREVIEW_ROLE_KEY));
    } catch {
      return 'ADMIN';
    }
  });

  const [viewAsTargetState, setViewAsTargetState] = useState<ViewAsTarget>(() => loadSavedViewAs());

  const setPreviewRole = useCallback((next: PreviewRole) => {
    setPreviewRoleState(next);
    try {
      localStorage.setItem(PREVIEW_ROLE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchProfile = useCallback(async (userId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, avatar_url, role, can_edit_bingo_book, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (!error && data) {
      setRealProfile(data as Profile);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) {
      await fetchProfile(session.user.id);
    }
  }, [fetchProfile, session?.user?.id]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user?.id) {
        fetchProfile(data.session.user.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        setViewAsTargetState(null);
        saveViewAs(null);
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user?.id) {
        fetchProfile(nextSession.user.id);
      } else {
        setRealProfile(null);
        setViewAsTargetState(null);
        saveViewAs(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const isPreviewMode = !isSupabaseConfigured;
  const isRealAdmin = !isPreviewMode && Boolean(session?.user && realProfile?.role === 'ADMIN');

  // Sécurité : réinitialiser viewAsTarget si l'utilisateur n'est plus un vrai ADMIN
  useEffect(() => {
    if (!loading && !isRealAdmin && viewAsTargetState !== null) {
      setViewAsTargetState(null);
      saveViewAs(null);
    }
  }, [loading, isRealAdmin, viewAsTargetState]);

  const setViewAsTarget = useCallback(
    (target: ViewAsTarget) => {
      if (!isRealAdmin) return;
      if (target && target.mode === 'user' && target.profile.role === 'ADMIN') {
        setViewAsTargetState(null);
        saveViewAs(null);
        return;
      }
      setViewAsTargetState(target);
      saveViewAs(target);
    },
    [isRealAdmin],
  );

  const clearViewAs = useCallback(() => {
    setViewAsTargetState(null);
    saveViewAs(null);
  }, []);

  const signInAsPlayer = useCallback(async (characterName: string) => {
    if (!supabase) throw new Error('Supabase non configuré.');
    const account = resolvePlayerAccount(characterName);
    if (!account) {
      throw new Error('Personnage inconnu. Choisissez Illisio, Kayn ou Lios.');
    }
    setViewAsTargetState(null);
    saveViewAs(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: account.email,
      password: getPlayerTechnicalPassword(),
    });
    if (error) {
      throw new Error(
        `Impossible de connecter ${account.username} (${error.message}). Vérifiez que "npm run seed:players" a bien été exécuté.`,
      );
    }
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase non configuré.');
    setViewAsTargetState(null);
    saveViewAs(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, username: string) => {
    if (!supabase) throw new Error('Supabase non configuré.');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username: username.trim() || email.split('@')[0] },
      },
    });
    if (error) throw error;
    return { needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    setViewAsTargetState(null);
    saveViewAs(null);
    if (!supabase) return;
    await supabase.auth.signOut();
    setRealProfile(null);
  }, []);

  const isViewingAs = Boolean(isRealAdmin && viewAsTargetState !== null);
  const viewAsTarget: ViewAsTarget = isViewingAs ? viewAsTargetState : null;

  // Synchronisation immédiate du garde lecture seule dans dataService.ts
  setViewAsReadOnly(isViewingAs);
  useEffect(() => {
    setViewAsReadOnly(isViewingAs);
    return () => {
      if (isViewingAs) setViewAsReadOnly(false);
    };
  }, [isViewingAs]);

  const previewProfile: Profile | null =
    previewRole === 'GUEST'
      ? null
      : previewRole === 'ADMIN'
        ? {
            id: 'preview-admin',
            username: 'Maître du Jeu (Aperçu)',
            avatar_url: null,
            role: 'ADMIN' as UserRole,
            can_edit_bingo_book: true,
          }
        : previewRole === 'ILLISIO'
          ? {
              id: 'preview-illisio',
              username: 'Illisio',
              avatar_url: null,
              role: 'USER' as UserRole,
              can_edit_bingo_book: true,
            }
          : previewRole === 'LIOS'
            ? {
                id: 'preview-lios',
                username: 'Lios',
                avatar_url: null,
                role: 'USER' as UserRole,
                can_edit_bingo_book: false,
              }
            : {
                id: 'preview-kayn',
                username: 'Kayn',
                avatar_url: null,
                role: 'USER' as UserRole,
                can_edit_bingo_book: false,
              };

  const effectiveProfile: Profile | null = isPreviewMode
    ? previewProfile
    : isViewingAs && viewAsTarget
      ? viewAsTarget.mode === 'visitor'
        ? null
        : viewAsTarget.profile
      : realProfile;

  const effectiveRole: PreviewRole = isPreviewMode
    ? previewRole
    : isViewingAs && viewAsTarget
      ? viewAsTarget.mode === 'visitor'
        ? 'GUEST'
        : derivePlayerRole(viewAsTarget.profile)
      : session?.user
        ? derivePlayerRole(realProfile)
        : 'GUEST';

  const effectiveUserId: string | null = isPreviewMode
    ? previewProfile?.id ?? null
    : isViewingAs && viewAsTarget
      ? viewAsTarget.mode === 'visitor'
        ? null
        : viewAsTarget.profile.id
      : realProfile?.id ?? session?.user?.id ?? null;

  const isAdmin = effectiveRole === 'ADMIN';
  const canEditBingoBook = isAdmin || Boolean(effectiveProfile?.can_edit_bingo_book);

  const value: AuthContextValue = {
    isPreviewMode,
    loading,
    // En mode aperçu MJ, user vaut null pour empêcher toute écriture accidentelle avec l'UID réel du MJ
    user: isViewingAs ? null : session?.user ?? null,
    session,
    profile: effectiveProfile,
    realProfile: isPreviewMode ? previewProfile : realProfile,
    effectiveProfile,
    effectiveUserId,
    role: effectiveRole,
    isAuthenticated: effectiveRole !== 'GUEST',
    isAdmin,
    isRealAdmin,
    isViewingAs,
    viewAsTarget,
    setViewAsTarget,
    clearViewAs,
    canEditBingoBook,
    previewRole,
    setPreviewRole,
    signInAsPlayer,
    signIn,
    signUp,
    signOut,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth doit être utilisé à l’intérieur de AuthProvider.');
  }
  return ctx;
}
