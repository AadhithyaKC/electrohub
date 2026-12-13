'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Bell,
  LogOut,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_PREFERENCES,
  STORAGE_KEYS,
  type UserPreferences,
  useStoredState,
} from '@/data/mockData';
import { APPLE_SPRING, TAP_FEEDBACK } from '@/lib/motion';
import { createClient } from '@/lib/supabase/client';

export default function SettingsPage() {
  const router = useRouter();
  const { user, isAdmin, logout } = useAuth();
  const [preferences, setPreferences] = useStoredState<UserPreferences>(
    STORAGE_KEYS.preferences,
    DEFAULT_PREFERENCES
  );

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const supabase = createClient();
    supabase
      .from('profiles')
      .select('preferences')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data?.preferences) return;
        const remote = data.preferences as Partial<UserPreferences>;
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
      <div className="border-b border-white/[0.08] pb-6 text-center">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAF9F6]">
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
            <motion.button
              type="button"
              role="switch"
              aria-checked={preferences.hackathonAlerts}
              onClick={() => toggleFlag('hackathonAlerts')}
              whileTap={TAP_FEEDBACK}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                preferences.hackathonAlerts
                  ? 'justify-end bg-[#E2E4E9]'
                  : 'justify-start bg-[#222326]'
              }`}
            >
              <motion.span
                layout
                transition={APPLE_SPRING}
                className={`pointer-events-none inline-block h-5 w-5 rounded-full shadow-xs ${
                  preferences.hackathonAlerts
                    ? 'bg-[#08090A]'
                    : 'bg-[#FFFFFF]'
                }`}
              />
            </motion.button>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#E6E4DD]/80 pt-4 dark:border-[#222326]">
            <div className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 text-[#3B82F6]" />
              <span className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                Weekly Digest
              </span>
            </div>
            <motion.button
              type="button"
              role="switch"
              aria-checked={preferences.weeklyDigest}
              onClick={() => toggleFlag('weeklyDigest')}
              whileTap={TAP_FEEDBACK}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                preferences.weeklyDigest
                  ? 'justify-end bg-[#E2E4E9]'
                  : 'justify-start bg-[#222326]'
              }`}
            >
              <motion.span
                layout
                transition={APPLE_SPRING}
                className={`pointer-events-none inline-block h-5 w-5 rounded-full shadow-xs ${
                  preferences.weeklyDigest
                    ? 'bg-[#08090A]'
                    : 'bg-[#FFFFFF]'
                }`}
              />
            </motion.button>
          </div>
        </section>

        {/* Account (shown only when signed in; no guest login button) */}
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
                    logout();
                    router.push('/');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-3 py-1.5 text-xs font-medium text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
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
