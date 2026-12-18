import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getPlayerTechnicalPassword, resolvePlayerAccount } from '../lib/playerAccounts';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Profile, UserRole } from '../types/database';

export type PreviewRole = 'GUEST' | 'ILLISIO' | 'KAYN' | 'LIOS' | 'ADMIN';

interface AuthContextValue {
  isPreviewMode: boolean;
  loading: boolean;
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: PreviewRole;
  isAuthenticated: boolean;
  isAdmin: boolean;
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const [previewRole, setPreviewRoleState] = useState<PreviewRole>(() => {
    try {
      return parseSavedPreviewRole(localStorage.getItem(PREVIEW_ROLE_KEY));
    } catch {
      return 'ADMIN';
    }
  });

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
      setProfile(data as Profile);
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
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signInAsPlayer = useCallback(async (characterName: string) => {
    if (!supabase) throw new Error('Supabase non configuré.');
    const account = resolvePlayerAccount(characterName);
    if (!account) {
      throw new Error('Personnage inconnu. Choisissez Illisio, Kayn ou Lios.');
    }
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
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const isPreviewMode = !isSupabaseConfigured;

  const effectiveRole: PreviewRole = isPreviewMode
    ? previewRole
    : session?.user
      ? profile?.role === 'ADMIN'
        ? 'ADMIN'
        : (() => {
            const matched = resolvePlayerAccount(profile?.username || '');
            if (matched?.key === 'illisio') return 'ILLISIO';
            if (matched?.key === 'lios') return 'LIOS';
            if (matched?.key === 'kayn') return 'KAYN';
            return profile?.can_edit_bingo_book ? 'ILLISIO' : 'KAYN';
          })()
      : 'GUEST';

  const effectiveProfile: Profile | null = isPreviewMode
    ? previewRole === 'GUEST'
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
              }
    : profile;

  const isAdmin = effectiveRole === 'ADMIN';
  const canEditBingoBook = isAdmin || Boolean(effectiveProfile?.can_edit_bingo_book);

  const value: AuthContextValue = {
    isPreviewMode,
    loading,
    user: session?.user ?? null,
    session,
    profile: effectiveProfile,
    role: effectiveRole,
    isAuthenticated: effectiveRole !== 'GUEST',
    isAdmin,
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
