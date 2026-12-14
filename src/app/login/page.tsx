'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Cpu } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { formatRollNumber, MAX_ROLL_NUMBER_LENGTH } from '@/data/mockData';
import { MODAL_VARIANTS } from '@/lib/motion';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signInWithPassword, signUpWithEmail, sendPasswordReset } = useAuth();

  const redirectTo = searchParams.get('redirect') || '/';
  const initialMode =
    searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const callbackError = searchParams.get('error');

  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>(initialMode);
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState(
    callbackError === 'auth_callback_failed'
      ? 'Verification link expired or invalid. Please try again.'
      : ''
  );
  const [infoMessage, setInfoMessage] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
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
        router.push(redirectTo);
        return;
      }

      const res = await signInWithPassword(email, password);
      if (res.error) {
        setFormError(res.error);
        return;
      }
      router.push(redirectTo);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md">
      <div className="w-full max-w-md">
        <div className="mb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FAF9F6]/90 transition-colors hover:text-[#FFFFFF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Feed</span>
          </Link>
        </div>

        {/* Centered Liquid Glass Login Card */}
        <motion.div
          variants={MODAL_VARIANTS}
          initial="initial"
          animate="animate"
          className="rounded-2xl border border-[#E6E4DD]/80 bg-[#FFFFFF]/85 p-6 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_24px_60px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.65)] sm:p-7 dark:border-[#222326]/90 dark:bg-[#101113]/85 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)]"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
              <Cpu className="h-4 w-4" />
            </div>
            <h1 className="text-base font-semibold tracking-tight text-[#141517] dark:text-[#F7F8F8]">
              {mode === 'signin'
                ? 'Log in to Electrohub'
                : mode === 'signup'
                ? 'Create Account'
                : 'Reset Password'}
            </h1>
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
                className="w-full rounded-md border border-[#E6E4DD] bg-[#F4F3EF] py-2 text-xs font-semibold text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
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
                className="w-full rounded-md border border-[#E6E4DD] bg-[#F4F3EF] py-2 text-xs font-semibold text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
              >
                Continue to Log In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              {mode === 'signup' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]"
                    >
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Riya Sharma"
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-roll"
                      className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]"
                    >
                      Roll No.
                    </label>
                    <input
                      id="auth-roll"
                      type="text"
                      maxLength={MAX_ROLL_NUMBER_LENGTH}
                      placeholder="25EC001"
                      value={rollNumber}
                      onChange={(e) =>
                        setRollNumber(formatRollNumber(e.target.value))
                      }
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 font-mono text-sm uppercase text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]"
                >
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@ece.electrohub.edu"
                  className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]"
                    >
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
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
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

          {/* Mode Switch Links */}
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
        </motion.div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16">
          <div className="h-96 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
