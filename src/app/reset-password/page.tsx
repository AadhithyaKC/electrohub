'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Cpu, KeyRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        setHasSession(true);
        setError('');
        setVerifying(false);
      }
    });

    const verifyRecoveryLink = async () => {
      const url = new URL(window.location.href);
      const queryError =
        url.searchParams.get('error_description') ||
        url.searchParams.get('error');
      const code = url.searchParams.get('code');
      const tokenHash = url.searchParams.get('token_hash');
      const type = url.searchParams.get('type');

      const hashParams = new URLSearchParams(
        window.location.hash.replace(/^#/, '')
      );
      const hashError =
        hashParams.get('error_description') || hashParams.get('error');
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');

      try {
        if (queryError || hashError) {
          if (active) {
            setError(
              queryError ||
                hashError ||
                'Reset link is invalid or expired. Please request a new one.'
            );
          }
          return;
        }

        const {
          data: { session: existingSession },
        } = await supabase.auth.getSession();
        if (existingSession) {
          if (active) {
            setHasSession(true);
            window.history.replaceState({}, '', '/reset-password');
          }
          return;
        }

        if (code) {
          const { data: exchangeData, error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) {
            const {
              data: { session: retrySession },
            } = await supabase.auth.getSession();
            if (retrySession) {
              if (active) {
                setHasSession(true);
                window.history.replaceState({}, '', '/reset-password');
              }
              return;
            }
            if (active) {
              setError(
                exchangeError.message.includes('code verifier')
                  ? 'Please open the reset link in the same browser where you requested it, or request a new link.'
                  : exchangeError.message
              );
            }
            return;
          }
          if (exchangeData.session && active) {
            setHasSession(true);
            window.history.replaceState({}, '', '/reset-password');
          }
        } else if (tokenHash && type === 'recovery') {
          const { data: otpData, error: otpError } =
            await supabase.auth.verifyOtp({
              token_hash: tokenHash,
              type: 'recovery',
            });
          if (otpError) {
            if (active) setError(otpError.message);
            return;
          }
          if (otpData.session && active) {
            setHasSession(true);
            window.history.replaceState({}, '', '/reset-password');
          }
        } else if (accessToken && refreshToken) {
          const { data: sessionData, error: sessionError } =
            await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
          if (sessionError) {
            if (active) setError(sessionError.message);
            return;
          }
          if (sessionData.session && active) {
            setHasSession(true);
            window.history.replaceState({}, '', '/reset-password');
          }
        } else if (active) {
          setError(
            'Reset link is invalid or expired. Please request a new password reset link.'
          );
        }
      } finally {
        if (active) setVerifying(false);
      }
    };

    void verifyRecoveryLink();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        setError(updateError.message || 'Could not update password.');
        return;
      }

      setDone(true);
      window.setTimeout(() => {
        router.push('/');
        router.refresh();
      }, 1200);
    } catch {
      setError('Unable to update password right now. Please request a new reset link.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-md items-center px-4 py-10">
      <div className="w-full rounded-xl border border-[#E6E4DD] bg-[#FFFFFF]/95 p-6 shadow-xl backdrop-blur-md dark:border-[#222326] dark:bg-[#101113]/90">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
            <Cpu className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]">
              Set new password
            </h1>
            <p className="text-xs text-[#52565E] dark:text-[#B2B7C0]">
              Choose a new password for your Electrohub account.
            </p>
          </div>
        </div>

        {verifying ? (
          <div className="mt-5 py-6 text-center text-xs text-[#52565E] dark:text-[#B2B7C0]">
            Verifying reset link...
          </div>
        ) : !hasSession ? (
          <div className="mt-5 space-y-4">
            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-400">
              {error ||
                'Auth session missing. Please request a new password reset link.'}
            </p>
            <Link
              href="/login?mode=forgot"
              className="inline-flex w-full items-center justify-center rounded-md bg-[#141517] px-4 py-2.5 text-xs font-semibold text-[#FAF9F6] transition-colors hover:bg-[#2A2C30] dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-white"
            >
              Request New Reset Link
            </Link>
          </div>
        ) : done ? (
          <div className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-300">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              <span>Password updated!</span>
            </div>
            <p className="mt-1 text-emerald-200/80">
              Redirecting you back to the Community Feed...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="reset-new-password"
                className="block text-xs font-medium text-[#52565E] dark:text-[#B2B7C0]"
              >
                New Password
              </label>
              <input
                id="reset-new-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:placeholder-[#6E7075]"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="block text-xs font-medium text-[#52565E] dark:text-[#B2B7C0]"
              >
                Confirm Password
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:placeholder-[#6E7075]"
              />
            </div>

            {error && (
              <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#141517] px-4 py-2.5 text-xs font-semibold text-[#FAF9F6] transition-colors hover:bg-[#2A2C30] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-white"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{submitting ? 'Updating...' : 'Update Password'}</span>
            </button>

            <div className="text-center">
              <Link
                href="/login"
                className="text-xs font-medium text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
              >
                Back to Log in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
