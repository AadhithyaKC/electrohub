'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';

const AuthModal = dynamic(() => import('@/components/AuthModal'), {
  ssr: false,
});
import {
  DEFAULT_STUDENT_PROFILE,
  STORAGE_KEYS,
  type StudentProfile,
  type TechDomain,
  type UserRole,
  computeInitials,
  formatRollNumber,
  readStoredJson,
  writeStoredJson,
} from '@/data/mockData';
import { createClient } from '@/lib/supabase/client';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  initials: string;
  rollNumber: string;
  year: string;
  avatarUrl?: string;
}

interface ProfileRow {
  id: string;


  initials: string;
  avatar_url: string | null;
  roll_number: string | null;
  year_label: string;
  display_name: string;
  tracks: string[] | null;
  bio: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  role: UserRole;
}

interface AuthActionResult {
  error: string | null;
  needsEmailVerification?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isHeadAdmin: boolean;
  isLoading: boolean;
  signInWithPassword: (email: string, password: string) => Promise<AuthActionResult>;
  signInWithGoogle: (redirectTo?: string) => Promise<AuthActionResult>;
  signUpWithEmail: (params: {
    email: string;
    password: string;
    name: string;
    rollNumber?: string;
  }) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  openLoginModal: (actionLabel?: string, redirectTo?: string) => void;
  requireAuth: (actionLabel?: string, redirectTo?: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function buildFallbackAuthUser(sbUser: User): AuthUser {
  const email = sbUser.email ?? '';
  const metaName =
    (typeof sbUser.user_metadata?.display_name === 'string' &&
      sbUser.user_metadata.display_name.trim()) ||
    (typeof sbUser.user_metadata?.full_name === 'string' &&
      sbUser.user_metadata.full_name.trim()) ||
    email.split('@')[0] ||
    'ECE Member';

  const roll =
    typeof sbUser.user_metadata?.roll_number === 'string'
      ? formatRollNumber(sbUser.user_metadata.roll_number)
      : '';

  return {
    id: sbUser.id,
    name: metaName,
    email,
    role: 'member',
    initials: computeInitials(metaName),
    rollNumber: roll,
    year: '',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  const getSupabase = useCallback(() => {
    if (!supabaseRef.current) {
      supabaseRef.current = createClient();
    }
    return supabaseRef.current;
  }, []);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [modalState, setModalState] = useState<{
    open: boolean;
    actionLabel: string | null;
    redirectTo: string | null;
  }>({
    open: false,
    actionLabel: null,
    redirectTo: null,
  });
  const [hasOpenedModal, setHasOpenedModal] = useState(false);

  const syncProfileStorage = useCallback(
    (nextUser: AuthUser, row?: ProfileRow | null) => {
      const existing = readStoredJson<StudentProfile>(
        STORAGE_KEYS.profile,
        DEFAULT_STUDENT_PROFILE
      );
      writeStoredJson<StudentProfile>(STORAGE_KEYS.profile, {
        ...existing,
        displayName: nextUser.name,
        initials: nextUser.initials,
        avatarUrl: row?.avatar_url ?? nextUser.avatarUrl ?? existing.avatarUrl,
        rollNumber: nextUser.rollNumber,
        year: nextUser.year,
        tracks:
          row?.tracks && row.tracks.length > 0
            ? (row.tracks as TechDomain[])
            : existing.tracks,
        bio: row?.bio ?? existing.bio,
        githubUrl: row?.github_url ?? existing.githubUrl,
        linkedinUrl: row?.linkedin_url ?? existing.linkedinUrl,
      });
    },
    []
  );

  const loadUserProfile = useCallback(
    async (sbUser: User | null) => {
      if (!sbUser) {
        setUser(null);
        return;
      }

      const supabase = getSupabase();
      const { data: profileRow, error } = await supabase
        .from('profiles')
        .select(
          'id, display_name, initials, avatar_url, roll_number, year_label, tracks, bio, github_url, linkedin_url, role'
        )
        .eq('id', sbUser.id)
        .maybeSingle<ProfileRow>();

      if (error || !profileRow) {
        const fallback = buildFallbackAuthUser(sbUser);
        setUser(fallback);
        syncProfileStorage(fallback, null);
        return;
      }

      const mapped: AuthUser = {
        id: profileRow.id,
        name: profileRow.display_name,
        email: sbUser.email ?? '',
        role: profileRow.role,
        initials: profileRow.initials,
        rollNumber: formatRollNumber(profileRow.roll_number ?? ''),
        year: profileRow.year_label,
        avatarUrl: profileRow.avatar_url ?? undefined,
      };
      setUser(mapped);
      syncProfileStorage(mapped, profileRow);
    },
    [getSupabase, syncProfileStorage]
  );

  const refreshProfile = useCallback(async () => {
    const supabase = getSupabase();
    const {
      data: { user: sbUser },
    } = await supabase.auth.getUser();
    await loadUserProfile(sbUser);
  }, [getSupabase, loadUserProfile]);

  useEffect(() => {
    let active = true;
    const supabase = getSupabase();

    const initAuth = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const initialSessionUserId = session?.user?.id ?? null;
        if (active && session?.user) {
          await loadUserProfile(session.user);
        }

        const {
          data: { user: sbUser },
          error: userError,
        } = await supabase.auth.getUser();

        if (!active) return;

        if (sbUser) {
          if (sbUser.id !== initialSessionUserId) {
            await loadUserProfile(sbUser);
          }
        } else if (
          !session?.user ||
          userError?.status === 401 ||
          userError?.status === 403
        ) {
          await loadUserProfile(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        router.push('/reset-password');
        return;
      }
      if (event === 'SIGNED_OUT') {
        setUser(null);
        return;
      }
      if (session?.user) {
        void loadUserProfile(session.user);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [getSupabase, loadUserProfile, router]);

  const closeModal = useCallback(() => {
    setModalState({ open: false, actionLabel: null, redirectTo: null });
  }, []);

  const signInWithPassword = useCallback(
    async (rawEmail: string, rawPassword: string): Promise<AuthActionResult> => {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: rawEmail.trim().toLowerCase(),
        password: rawPassword,
      });
      if (error) {
        return { error: error.message };
      }
      await loadUserProfile(data.user);
      router.refresh();
      return { error: null };
    },
    [getSupabase, loadUserProfile, router]
  );

  const signUpWithEmail = useCallback(
    async ({
      email: rawEmail,
      password: rawPassword,
      name: rawName,
      rollNumber: rawRoll,
    }: {
      email: string;
      password: string;
      name: string;
      rollNumber?: string;
    }): Promise<AuthActionResult> => {
      const supabase = getSupabase();
      const origin =
        typeof window !== 'undefined' ? window.location.origin : '';
      const normalizedEmail = rawEmail.trim().toLowerCase();
      if (!normalizedEmail.endsWith('@skcet.ac.in')) {
        return {
          error: 'Only @skcet.ac.in email addresses can create an account.',
        };
      }
      const { data, error } = await supabase.auth.signUp({
        email: rawEmail.trim().toLowerCase(),
        password: rawPassword,
        options: {
          emailRedirectTo: origin ? `${origin}/auth/callback` : undefined,
          data: {
            display_name: rawName.trim(),
            roll_number: formatRollNumber(rawRoll ?? ''),
          },
        },
      });

      if (error) {
        return { error: error.message };
      }

      if (data.session && data.user) {
        await loadUserProfile(data.user);
        router.refresh();
        return { error: null, needsEmailVerification: false };
      }

      return { error: null, needsEmailVerification: true };
    },
    [getSupabase, loadUserProfile, router]
  );

  const signInWithGoogle = useCallback(
    async (redirectTo?: string): Promise<AuthActionResult> => {
      const supabase = getSupabase();
      const origin =
        typeof window !== 'undefined' ? window.location.origin : '';
      const nextPath =
        redirectTo && redirectTo.startsWith('/') ? redirectTo : '/';
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: origin
            ? `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
            : undefined,
          queryParams: {
            hd: 'skcet.ac.in',
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        return { error: error.message };
      }
      return { error: null };
    },
    [getSupabase]
  );

  const sendPasswordReset = useCallback(
    async (rawEmail: string): Promise<AuthActionResult> => {
      const supabase = getSupabase();
      const origin =
        typeof window !== 'undefined' ? window.location.origin : '';
      const { error } = await supabase.auth.resetPasswordForEmail(
        rawEmail.trim().toLowerCase(),
        {
          redirectTo: origin
            ? `${origin}/reset-password`
            : undefined,
        }
      );

      if (error) {
        return { error: error.message };
      }

      return { error: null };
    },
    [getSupabase]
  );

  const logout = useCallback(async () => {
    const supabase = getSupabase();
    await supabase.auth.signOut();
    try {
      window.localStorage.removeItem(STORAGE_KEYS.profile);
    } catch {
      // ignore storage errors
    }
    setUser(null);
    router.refresh();
  }, [getSupabase, router]);

  const openLoginModal = useCallback(
    (actionLabel?: string, redirectTo?: string) => {
      setHasOpenedModal(true);
      setModalState({
        open: true,
        actionLabel: actionLabel ?? null,
        redirectTo: redirectTo ?? null,
      });
    },
    []
  );

  const requireAuth = useCallback(
    (actionLabel = 'continue', redirectTo?: string) => {
      if (user) return true;
      openLoginModal(actionLabel, redirectTo);
      return false;
    },
    [user, openLoginModal]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin' || user?.role === 'head_admin',
        isHeadAdmin: user?.role === 'head_admin',
        isLoading,
        signInWithPassword,
        signInWithGoogle,
        signUpWithEmail,
        sendPasswordReset,
        logout,
        refreshProfile,
        openLoginModal,
        requireAuth,
      }}
    >
      {children}

      {(modalState.open || hasOpenedModal) && (
        <AuthModal
          open={modalState.open}
          actionLabel={modalState.actionLabel}
          redirectTo={modalState.redirectTo}
          onClose={closeModal}
          signInWithPassword={signInWithPassword}
          signInWithGoogle={signInWithGoogle}
          signUpWithEmail={signUpWithEmail}
          sendPasswordReset={sendPasswordReset}
        />
      )}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
