'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { CheckCircle2, Cpu, X } from 'lucide-react';
import {
  DEFAULT_STUDENT_PROFILE,
  STORAGE_KEYS,
  type StudentProfile,
  type TechDomain,
  type UserRole,
  computeInitials,
  readStoredJson,
  writeStoredJson,
} from '@/data/mockData';
import { playClick, playError, playSuccess, playTabSwitch } from '@/lib/sound';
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
  email: string;
  display_name: string;
  initials: string;
  avatar_url: string | null;
  roll_number: string | null;
  year_label: string;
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
      ? sbUser.user_metadata.roll_number.trim()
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

  // Login modal form state
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
          'id, email, display_name, initials, avatar_url, roll_number, year_label, tracks, bio, github_url, linkedin_url, role'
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
        email: profileRow.email,
        role: profileRow.role,
        initials: profileRow.initials,
        rollNumber: profileRow.roll_number ?? '',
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
          data: { user: sbUser },
        } = await supabase.auth.getUser();
        if (active) {
          await loadUserProfile(sbUser);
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
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      void loadUserProfile(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [getSupabase, loadUserProfile]);

  const closeModal = useCallback(() => {
    setModalState({ open: false, actionLabel: null, redirectTo: null });
    setFormError('');
    setInfoMessage('');
    setResetSent(false);
    setMode('signin');
    setIsSubmitting(false);
  }, []);

  const signInWithPassword = useCallback(
    async (rawEmail: string, rawPassword: string): Promise<AuthActionResult> => {
      const supabase = getSupabase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: rawEmail.trim().toLowerCase(),
        password: rawPassword,
      });
      if (error) {
        playError();
        return { error: error.message };
      }
      await loadUserProfile(data.user);
      playSuccess();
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
      const { data, error } = await supabase.auth.signUp({
        email: rawEmail.trim().toLowerCase(),
        password: rawPassword,
        options: {
          emailRedirectTo: origin ? `${origin}/auth/callback` : undefined,
          data: {
            display_name: rawName.trim(),
            roll_number: rawRoll?.trim() || '',
          },
        },
      });

      if (error) {
        playError();
        return { error: error.message };
      }

      if (data.session && data.user) {
        await loadUserProfile(data.user);
        playSuccess();
        router.refresh();
        return { error: null, needsEmailVerification: false };
      }

      playSuccess();
      return { error: null, needsEmailVerification: true };
    },
    [getSupabase, loadUserProfile, router]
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
            ? `${origin}/auth/callback?next=/settings`
            : undefined,
        }
      );

      if (error) {
        playError();
        return { error: error.message };
      }

      playSuccess();
      return { error: null };
    },
    [getSupabase]
  );

  const logout = useCallback(async () => {
    playClick();
    const supabase = getSupabase();
    await supabase.auth.signOut();
    setUser(null);
    router.refresh();
  }, [getSupabase, router]);

  const openLoginModal = useCallback(
    (actionLabel?: string, redirectTo?: string) => {
      setMode('signin');
      setFormError('');
      setInfoMessage('');
      setResetSent(false);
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
      playError();
      openLoginModal(actionLabel, redirectTo);
      return false;
    },
    [user, openLoginModal]
  );

  useEffect(() => {
    if (!modalState.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playClick();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalState.open, closeModal]);

  const handleModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!email.trim() || !email.includes('@')) {
      playError();
      setFormError('Enter a valid college email address.');
      return;
    }

    setFormError('');
    setInfoMessage('');
    setIsSubmitting(true);

    try {
      if (mode === 'forgot') {
        const res = await sendPasswordReset(email);
        if (res.error) {
          setFormError(res.error);
          return;
        }
        setResetSent(true);
        return;
      }

      if (password.length < 6) {
        playError();
        setFormError('Password must be at least 6 characters.');
        return;
      }

      if (mode === 'signup') {
        if (!name.trim()) {
          playError();
          setFormError('Enter your full name.');
          return;
        }
        const res = await signUpWithEmail({
          email,
          password,
          name,
          rollNumber,
        });
        if (res.error) {
          setFormError(res.error);
          return;
        }
        if (res.needsEmailVerification) {
          setInfoMessage(
            `Account created! Check ${email.trim().toLowerCase()} to confirm your email before logging in.`
          );
          return;
        }
        const dest = modalState.redirectTo;
        closeModal();
        if (dest) router.push(dest);
        return;
      }

      const res = await signInWithPassword(email, password);
      if (res.error) {
        setFormError(res.error);
        return;
      }
      const dest = modalState.redirectTo;
      closeModal();
      if (dest) router.push(dest);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin' || user?.role === 'head_admin',
        isHeadAdmin: user?.role === 'head_admin',
        isLoading,
        signInWithPassword,
        signUpWithEmail,
        sendPasswordReset,
        logout,
        refreshProfile,
        openLoginModal,
        requireAuth,
      }}
    >
      {children}

      {/* Liquid Glass Login Modal over Blurred Previous Page */}
      {modalState.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          onClick={() => {
            playClick();
            closeModal();
          }}
        >
          <div
            className="animate-modal-in w-full max-w-md rounded-2xl border border-[#E6E4DD]/80 bg-[#FFFFFF]/80 p-6 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_24px_60px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.65)] sm:p-7 dark:border-[#222326]/90 dark:bg-[#101113]/80 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                  <Cpu className="h-4 w-4" />
                </div>
                <div>
                  <h2
                    id="auth-modal-title"
                    className="text-base font-semibold tracking-tight text-[#141517] dark:text-[#F7F8F8]"
                  >
                    {mode === 'signin'
                      ? 'Log in to Electrohub'
                      : mode === 'signup'
                      ? 'Create Account'
                      : 'Reset Password'}
                  </h2>
                  {modalState.actionLabel && mode === 'signin' && (
                    <p className="text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
                      Log in to {modalState.actionLabel}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  playClick();
                  closeModal();
                }}
                aria-label="Close login dialog"
                className="rounded-md p-1 text-[#6E7075] transition-colors hover:bg-[#F4F3EF]/80 hover:text-[#141517] cursor-pointer dark:text-[#8A8F98] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mode === 'forgot' && resetSent ? (
              <div className="mt-5 space-y-4">
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Password reset link sent to{' '}
                    <strong className="font-mono">{email}</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playTabSwitch();
                    setResetSent(false);
                    setMode('signin');
                  }}
                  className="w-full rounded-md border border-[#E6E4DD] bg-[#F4F3EF]/80 py-2 text-xs font-semibold text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                >
                  Return to Log In
                </button>
              </div>
            ) : infoMessage ? (
              <div className="mt-5 space-y-4">
                <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{infoMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playTabSwitch();
                    setInfoMessage('');
                    setMode('signin');
                  }}
                  className="w-full rounded-md border border-[#E6E4DD] bg-[#F4F3EF]/80 py-2 text-xs font-semibold text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                >
                  Continue to Log In
                </button>
              </div>
            ) : (
              <form onSubmit={handleModalSubmit} className="mt-5 space-y-3.5">
                {mode === 'signup' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Riya Sharma"
                        className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF]/80 px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                        Roll No.
                      </label>
                      <input
                        type="text"
                        value={rollNumber}
                        onChange={(e) => setRollNumber(e.target.value)}
                        className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF]/80 px-3 py-2 font-mono text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@ece.electrohub.edu"
                    className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF]/80 px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
                  />
                </div>

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            playTabSwitch();
                            setFormError('');
                            setMode('forgot');
                          }}
                          className="text-[11px] font-medium text-[#6E7075] hover:text-[#141517] hover:underline cursor-pointer dark:text-[#8A8F98] dark:hover:text-[#F7F8F8]"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF]/80 px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
                    />
                  </div>
                )}

                {formError && (
                  <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-md bg-[#141517] px-4 py-2 text-sm font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
                >
                  {isSubmitting
                    ? 'Please wait...'
                    : mode === 'signin'
                    ? 'Log In'
                    : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Reset Link'}
                </button>
              </form>
            )}

            <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#6E7075] dark:text-[#8A8F98]">
              {mode === 'signin' ? (
                <>
                  <span>New to Electrohub?</span>
                  <button
                    type="button"
                    onClick={() => {
                      playTabSwitch();
                      setFormError('');
                      setInfoMessage('');
                      setMode('signup');
                    }}
                    className="font-semibold text-[#141517] hover:underline cursor-pointer dark:text-[#F7F8F8]"
                  >
                    Create Account
                  </button>
                </>
              ) : (
                <>
                  <span>Already a member?</span>
                  <button
                    type="button"
                    onClick={() => {
                      playTabSwitch();
                      setFormError('');
                      setInfoMessage('');
                      setResetSent(false);
                      setMode('signin');
                    }}
                    className="font-semibold text-[#141517] hover:underline cursor-pointer dark:text-[#F7F8F8]"
                  >
                    Log In
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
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
