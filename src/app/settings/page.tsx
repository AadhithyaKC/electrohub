'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import {
  Bell,
  LogOut,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_PREFERENCES,
  STORAGE_KEYS,
  type UserPreferences,
  useStoredState,
} from '@/data/mockData';
import {
  APPLE_SPRING,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  TAP_FEEDBACK,
} from '@/lib/motion';
import { createClient } from '@/lib/supabase/client';

export default function SettingsPage() {
  const router = useRouter();
  const { user, isAdmin, logout } = useAuth();
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [preferences, setPreferences] = useStoredState<UserPreferences>(
    STORAGE_KEYS.preferences,
    DEFAULT_PREFERENCES
  );

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const supabase = createClient();
    supabase
      .rpc('get_profile_private')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        const row = data as { preferences?: Partial<UserPreferences> } | null;
        if (!active || !row?.preferences) return;
        const remote = row.preferences;
        setPreferences((prev) => {
          const merged: UserPreferences = {
            theme: 'dark',
            hackathonAlerts: remote.hackathonAlerts ?? prev.hackathonAlerts,
            weeklyDigest: remote.weeklyDigest ?? prev.weeklyDigest,
          };
          return merged;
        });
      });
    return () => {
      active = false;
    };
  }, [user?.id, setPreferences]);

  const syncPreferencesRemote = async (next: UserPreferences) => {
    if (!user?.id) return;
    const supabase = createClient();
    await supabase
      .from('profiles')
      .update({ preferences: next })
      .eq('id', user.id);
  };

  const toggleFlag = (key: 'hackathonAlerts' | 'weeklyDigest') => {
    const next: UserPreferences = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    void syncPreferencesRemote(next);
  };

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      {/* Centered Header */}
      <div className="border-b border-black/[0.06] pb-6 text-center dark:border-white/[0.08]">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]">
          Settings
        </h1>
      </div>

      <div className="mx-auto mt-6 max-w-3xl divide-y divide-white/[0.08]">
        {/* Notifications */}
        <section className="py-5 first:pt-0">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]">
            Notifications
          </h2>

          <div className="mt-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-[#3B82F6]" />
              <span className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                Teammate Alerts
              </span>
            </div>
            <m.button
              type="button"
              role="switch"
              aria-checked={preferences.hackathonAlerts}
              onClick={() => toggleFlag('hackathonAlerts')}
              whileTap={TAP_FEEDBACK}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                preferences.hackathonAlerts
                  ? 'justify-end bg-[#141517] dark:bg-[#E2E4E9]'
                  : 'justify-start bg-[#D1D5DB] dark:bg-[#222326]'
              }`}
            >
              <m.span
                layout
                transition={APPLE_SPRING}
                className={`pointer-events-none inline-block h-5 w-5 rounded-full shadow-xs ${
                  preferences.hackathonAlerts
                    ? 'bg-[#FFFFFF] dark:bg-[#08090A]'
                    : 'bg-[#FFFFFF]'
                }`}
              />
            </m.button>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-black/[0.06]/80 pt-4 dark:border-[#222326]">
            <div className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 text-[#3B82F6]" />
              <span className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                Weekly Digest
              </span>
            </div>
            <m.button
              type="button"
              role="switch"
              aria-checked={preferences.weeklyDigest}
              onClick={() => toggleFlag('weeklyDigest')}
              whileTap={TAP_FEEDBACK}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                preferences.weeklyDigest
                  ? 'justify-end bg-[#141517] dark:bg-[#E2E4E9]'
                  : 'justify-start bg-[#D1D5DB] dark:bg-[#222326]'
              }`}
            >
              <m.span
                layout
                transition={APPLE_SPRING}
                className={`pointer-events-none inline-block h-5 w-5 rounded-full shadow-xs ${
                  preferences.weeklyDigest
                    ? 'bg-[#FFFFFF] dark:bg-[#08090A]'
                    : 'bg-[#FFFFFF]'
                }`}
              />
            </m.button>
          </div>
        </section>

        {/* Account (shown only when signed in; no guest login button) */}
      <AnimatePresence>
        {confirmSignOutOpen && (
          <m.div
            key="signout-confirm-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm sign out"
            onClick={() => setConfirmSignOutOpen(false)}
          >
            <m.div
              variants={MODAL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="w-full max-w-sm rounded-2xl border border-black/[0.06] bg-[#FFFFFF]/95 p-5 shadow-2xl backdrop-blur-md dark:border-white/[0.12] dark:bg-[#0B0B0E]/95"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-black/[0.06] pb-3 dark:border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <LogOut className="h-4 w-4 text-rose-400" />
                  <h3 className="text-sm font-semibold text-[#141517] dark:text-[#FAF9F6]">
                    Sign out?
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmSignOutOpen(false)}
                  aria-label="Close sign out confirmation"
                  className="rounded-md p-1 text-[#52565E] hover:bg-black/[0.05] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-white/[0.06] dark:hover:text-[#FAF9F6]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-3.5 text-xs leading-relaxed text-[#52565E] dark:text-[#B2B7C0]">
                Are you sure you want to sign out of your Electrohub account?
              </p>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSignOutOpen(false)}
                  className="rounded-md border border-black/[0.06] bg-[#F4F3EF] px-3 py-1.5 text-xs font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] cursor-pointer dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#FAF9F6] dark:hover:bg-white/[0.08]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSignOutOpen(false);
                    void logout();
                    router.push('/');
                  }}
                  className="rounded-md bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-500 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

        {user && (
          <section className="py-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]">
              Account
            </h2>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                  {user.name}
                </p>
                <p className="font-mono text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                  {user.email}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {isAdmin && (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-all active:scale-[0.97] dark:text-amber-400"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Admin</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmSignOutOpen(true);

                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-black/[0.06] bg-[#F4F3EF] px-3 py-1.5 text-xs font-medium text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
