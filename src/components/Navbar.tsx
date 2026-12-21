'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Cpu, LogIn, Menu } from 'lucide-react';
import SwitchButton from '@/components/SwitchButton';
import { useAuth } from '@/context/AuthContext';
import { STORAGE_KEYS } from '@/data/mockData';

const NavigationDrawer = dynamic(
  () => import('@/components/NavigationDrawer'),
  { ssr: false }
);
const NotificationBell = dynamic(
  () => import('@/components/NotificationBell'),
  { ssr: false }
);

export default function Navbar() {
  const { isAuthenticated, openLoginModal } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hasOpenedDrawer, setHasOpenedDrawer] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 h-14 bg-transparent">
        <div className="flex h-full w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Top-Left: Hamburger + Brand */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setHasOpenedDrawer(true);
                setDrawerOpen(true);
              }}
              aria-label="Open navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E6E4DD] bg-[#FFFFFF] text-[#141517] transition-colors hover:bg-[#F4F3EF] active:scale-[0.97] cursor-pointer dark:border-[#2A2B2E] dark:bg-[#1C1D1F] dark:text-[#EEEEF0] dark:hover:bg-[#242528]"
            >
              <Menu className="h-4 w-4" strokeWidth={2} />
            </button>

            <Link
              href="/"
              className="flex items-center gap-2 rounded-md transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                <Cpu className="h-4 w-4" strokeWidth={2} />
              </div>
              <span className="text-[15px] font-semibold tracking-tight text-[#141517] dark:text-[#F7F8F8]">
                Electrohub
              </span>
              <span className="hidden sm:inline-flex items-center rounded border border-[#E6E4DD] bg-[#F4F3EF]/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#6E7075] dark:border-[#222326] dark:bg-[#101113]/80 dark:text-[#B2B7C0]">
                ECE
              </span>
            </Link>
          </div>

          {/* Top-Right: Theme Toggle + Log in Action when signed out */}
          <div className="flex items-center gap-2">
            <SwitchButton
              size="sm"
              showLabel={true}
              onThemeChange={(nextTheme) => {
                try {
                  window.localStorage.setItem(STORAGE_KEYS.theme, nextTheme);
                } catch {
                  // Ignore storage errors
                }
              }}
            />
            {isAuthenticated ? (
              <NotificationBell />
            ) : (
              <button
                type="button"
                onClick={() => {
                  openLoginModal();
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#141517] px-3 text-xs font-medium text-[#FAF9F6] transition-colors hover:bg-[#2A2C30] active:scale-[0.97] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Log in</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {(drawerOpen || hasOpenedDrawer) && (
        <NavigationDrawer
          isOpen={drawerOpen}
          onClose={() => setDrawerOpen(false)}
        />
      )}
    </>
  );
}
