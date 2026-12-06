'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Cpu, LogIn, Menu } from 'lucide-react';
import NavigationDrawer from '@/components/NavigationDrawer';
import { useAuth } from '@/context/AuthContext';
import { playClick, playTabSwitch } from '@/lib/sound';

export default function Navbar() {
  const { isAuthenticated, openLoginModal } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 h-14 border-b border-[#E6E4DD]/80 bg-[#FAF9F6]/75 backdrop-blur-xl backdrop-saturate-150 shadow-[inset_0_-1px_0_rgba(255,255,255,0.4)] dark:border-[#222326]/90 dark:bg-[#08090A]/75 dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.03)]">
        <div className="flex h-full w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Top-Left: Hamburger + Brand */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playClick();
                setDrawerOpen(true);
              }}
              aria-label="Open navigation menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E6E4DD] bg-[#FFFFFF]/80 text-[#141517] backdrop-blur-md transition-all hover:bg-[#F4F3EF] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#101113]/80 dark:text-[#F7F8F8] dark:hover:bg-[#17181B]"
            >
              <Menu className="h-4 w-4" strokeWidth={2} />
            </button>

            <Link
              href="/"
              onClick={() => playTabSwitch()}
              className="flex items-center gap-2 rounded-md transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                <Cpu className="h-4 w-4" strokeWidth={2} />
              </div>
              <span className="text-[15px] font-semibold tracking-tight text-[#141517] dark:text-[#F7F8F8]">
                Electrohub
              </span>
              <span className="hidden sm:inline-flex items-center rounded border border-[#E6E4DD] bg-[#F4F3EF]/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#6E7075] dark:border-[#222326] dark:bg-[#101113]/80 dark:text-[#8A8F98]">
                ECE
              </span>
            </Link>
          </div>

          {/* Top-Right: Single Log in Action when signed out */}
          {!isAuthenticated && (
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  openLoginModal();
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#141517] px-3 py-1.5 text-xs font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Log in</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <NavigationDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </>
  );
}
