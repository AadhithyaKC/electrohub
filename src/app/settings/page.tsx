'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  LogOut,
  Mail,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_PREFERENCES,
  STORAGE_KEYS,
  type UserPreferences,
  applyThemePreference,
  useStoredState,
} from '@/data/mockData';
import { createClient } from '@/lib/supabase/client';
import {
  playClick,
  playSuccess,
  setSoundEnabledStorage,
} from '@/lib/sound';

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
            theme: remote.theme ?? prev.theme,
            soundEnabled: remote.soundEnabled ?? prev.soundEnabled,
            hackathonAlerts: remote.hackathonAlerts ?? prev.hackathonAlerts,
            weeklyDigest: remote.weeklyDigest ?? prev.weeklyDigest,
          };
          applyThemePreference(merged.theme);
          setSoundEnabledStorage(merged.soundEnabled);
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

  const updateTheme = (theme: 'light' | 'dark') => {
    playClick();
    const next: UserPreferences = { ...preferences, theme };
    setPreferences(next);
    applyThemePreference(theme);
    void syncPreferencesRemote(next);
  };

  const toggleSound = () => {
    const nextEnabled = !preferences.soundEnabled;
    setSoundEnabledStorage(nextEnabled);
    const next: UserPreferences = { ...preferences, soundEnabled: nextEnabled };
    setPreferences(next);
    if (nextEnabled) {
      playSuccess();
    }
    void syncPreferencesRemote(next);
  };

  const toggleFlag = (key: 'hackathonAlerts' | 'weeklyDigest') => {
    playClick();
    const next: UserPreferences = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    void syncPreferencesRemote(next);
  };

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      {/* Minimal Header */}
      <div className="flex items-center gap-2.5 border-b border-[#E6E4DD] pb-5 dark:border-[#222326]">
        <Settings className="h-5 w-5 text-[#3B82F6]" />
        <h1 className="text-xl font-semibold tracking-tight text-[#141517] dark:text-[#F7F8F8]">
          Settings
        </h1>
      </div>

      <div className="mt-6 max-w-3xl space-y-5">
        {/* Appearance */}
        <section className="liquid-glass rounded-xl border p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#8A8F98]">
            Appearance
          </h2>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-4">
            <span className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
              Theme
            </span>

            <button
              type="button"
              role="switch"
              aria-checked={preferences.theme === 'dark'}
              aria-label="Toggle dark mode"
              onClick={() =>
                updateTheme(preferences.theme === 'dark' ? 'light' : 'dark')
              }
              className={`relative inline-flex h-8 w-16 items-center justify-between rounded-full border p-1 transition-colors active:scale-[0.97] cursor-pointer ${
                preferences.theme === 'dark'
                  ? 'border-[#222326] bg-[#17181B]'
                  : 'border-[#E6E4DD] bg-[#F4F3EF]'
              }`}
            >
              <Sun
                className={`relative z-10 ml-1 h-3.5 w-3.5 transition-colors ${
                  preferences.theme === 'light'
                    ? 'text-[#141517]'
                    : 'text-[#6E7075]'
                }`}
              />
              <Moon
                className={`relative z-10 mr-1 h-3.5 w-3.5 transition-colors ${
                  preferences.theme === 'dark'
                    ? 'text-[#08090A]'
                    : 'text-[#6E7075]'
                }`}
              />
              <span
                className={`pointer-events-none absolute top-1 h-6 w-7 rounded-full shadow-xs transition-transform duration-200 ${
                  preferences.theme === 'dark'
                    ? 'translate-x-7 bg-[#E2E4E9]'
                    : 'translate-x-0 bg-[#FFFFFF]'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Audio */}
        <section className="liquid-glass rounded-xl border p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#8A8F98]">
            Audio
          </h2>

          <div className="mt-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {preferences.soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[#3B82F6]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#6E7075] dark:text-[#8A8F98]" />
              )}
              <span className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                Haptic Sound Effects
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.soundEnabled}
              onClick={toggleSound}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                preferences.soundEnabled
                  ? 'bg-[#141517] dark:bg-[#E2E4E9]'
                  : 'bg-[#E6E4DD] dark:bg-[#222326]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow-xs transition-transform ${
                  preferences.soundEnabled
                    ? 'translate-x-5 bg-[#FAF9F6] dark:bg-[#08090A]'
                    : 'translate-x-0 bg-[#FFFFFF]'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Notifications */}
        <section className="liquid-glass rounded-xl border p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#8A8F98]">
            Notifications
          </h2>

          <div className="mt-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-[#3B82F6]" />
              <span className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                Teammate Alerts
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.hackathonAlerts}
              onClick={() => toggleFlag('hackathonAlerts')}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                preferences.hackathonAlerts
                  ? 'bg-[#141517] dark:bg-[#E2E4E9]'
                  : 'bg-[#E6E4DD] dark:bg-[#222326]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow-xs transition-transform ${
                  preferences.hackathonAlerts
                    ? 'translate-x-5 bg-[#FAF9F6] dark:bg-[#08090A]'
                    : 'translate-x-0 bg-[#FFFFFF]'
                }`}
              />
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#E6E4DD]/80 pt-4 dark:border-[#222326]">
            <div className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 text-[#3B82F6]" />
              <span className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                Weekly Digest
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.weeklyDigest}
              onClick={() => toggleFlag('weeklyDigest')}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                preferences.weeklyDigest
                  ? 'bg-[#141517] dark:bg-[#E2E4E9]'
                  : 'bg-[#E6E4DD] dark:bg-[#222326]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow-xs transition-transform ${
                  preferences.weeklyDigest
                    ? 'translate-x-5 bg-[#FAF9F6] dark:bg-[#08090A]'
                    : 'translate-x-0 bg-[#FFFFFF]'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Account (shown only when signed in; no guest login button) */}
        {user && (
          <section className="liquid-glass rounded-xl border p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#8A8F98]">
              Account
            </h2>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                  {user.name}
                </p>
                <p className="font-mono text-xs text-[#6E7075] dark:text-[#8A8F98]">
                  {user.email}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {isAdmin && (
                  <Link
                    href="/admin"
                    onClick={() => playClick()}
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
