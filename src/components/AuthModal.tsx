'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { CheckCircle2, Cpu, X } from 'lucide-react';
import { formatRollNumber, MAX_ROLL_NUMBER_LENGTH } from '@/data/mockData';
import { BACKDROP_VARIANTS, MODAL_VARIANTS } from '@/lib/motion';

interface AuthActionResult {
  error: string | null;
  needsEmailVerification?: boolean;
}

interface AuthModalProps {
  open: boolean;
  actionLabel: string | null;
  redirectTo: string | null;
  onClose: () => void;
  signInWithPassword: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (payload: {
    email: string;
    password: string;
    name: string;
    rollNumber: string;
  }) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
}

export default function AuthModal({
  open,
  actionLabel,
  redirectTo,
  onClose,
  signInWithPassword,
  signUpWithEmail,
  sendPasswordReset,
}: AuthModalProps) {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    Promise.resolve().then(() => {
      setMode('signin');
      setFormError('');
      setInfoMessage('');
      setResetSent(false);
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!email.trim() || !email.includes('@')) {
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
        setFormError('Password must be at least 6 characters.');
        return;
      }

      if (mode === 'signup') {
        if (!name.trim()) {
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
        onClose();
        if (redirectTo) router.push(redirectTo);
        return;
      }

      const res = await signInWithPassword(email, password);
      if (res.error) {
        setFormError(res.error);
        return;
      }
      onClose();
      if (redirectTo) router.push(redirectTo);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <m.div
          key="auth-modal-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          onClick={onClose}
        >
          <m.div
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="w-full max-w-md rounded-2xl border border-[#E6E4DD]/80 bg-[#FFFFFF]/80 p-6 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_24px_60px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.65)] sm:p-7 dark:border-[#222326]/90 dark:bg-[#101113]/80 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)]"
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
                  {actionLabel && mode === 'signin' && (
                    <p className="text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                      Log in to {actionLabel}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close login dialog"
                className="rounded-md p-1 text-[#6E7075] transition-colors hover:bg-[#F4F3EF]/80 hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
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
                      <label className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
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
                      <label className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                        Roll No.
                      </label>
                      <input
                        type="text"
                        maxLength={MAX_ROLL_NUMBER_LENGTH}
                        placeholder="25EC001"
                        value={rollNumber}
                        onChange={(e) =>
                          setRollNumber(formatRollNumber(e.target.value))
                        }
                        className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF]/80 px-3 py-2 font-mono text-sm uppercase text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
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
                      <label className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            setMode('forgot');
                          }}
                          className="text-[11px] font-medium text-[#6E7075] hover:text-[#141517] hover:underline cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]"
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

            <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#6E7075] dark:text-[#B2B7C0]">
              {mode === 'signin' ? (
                <>
                  <span>New to Electrohub?</span>
                  <button
                    type="button"
                    onClick={() => {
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
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
