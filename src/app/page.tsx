import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { io } from 'next/cache';
import { PenSquare } from 'lucide-react';
import FeedClient from '@/components/FeedClient';
import { fetchCachedPublicFeed } from '@/lib/supabase/cachedFeed';
import { fetchUserFeedBundle } from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/server';

async function FeedServer() {
  await io();
  const cookieStore = await cookies();
  const hasAuthCookie = cookieStore
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));

  const supabase = hasAuthCookie ? await createClient() : null;

  const [publicData, authResult] = await Promise.all([
    fetchCachedPublicFeed(),
    supabase
      ? supabase.auth.getUser()
      : Promise.resolve({ data: { user: null } }),
  ]);

  const user = authResult.data.user;
  const bundle = await fetchUserFeedBundle(
    supabase,
    user?.id ?? null,
    publicData
  );

  return (
    <FeedClient
      initialData={{
        ...bundle,
        userId: user?.id ?? null,
      }}
    />
  );
}

function FeedShellFallback() {
  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="@container mb-6 flex w-full items-center justify-center border-b border-[#E6E4DD] pb-6 text-center dark:border-white/[0.08]">
        <h1 className="font-mono text-2xl sm:text-3xl @lg:text-5xl @2xl:text-6xl font-semibold leading-[1.2] tracking-tight text-[#141517] dark:text-[#FAF9F6]">
          Community Feed
        </h1>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)_260px]">
        <aside className="hidden lg:block space-y-2.5 py-1">
          <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
            Channels
          </p>
          <div className="space-y-2 px-2.5 text-xs text-[#52565E] dark:text-[#B2B7C0]">
            <p className="text-[#141517] dark:text-[#FAF9F6]">All Threads</p>
            <p>Achievements</p>
            <p>Need Help</p>
            <p>Team / Hackathon</p>
            <p>Join Group</p>
          </div>
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="border-b border-[#E6E4DD] pb-4 dark:border-white/[0.08]">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#141517] text-xs font-semibold text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                EH
              </span>
              <div className="flex flex-1 items-center justify-between px-1 py-1.5 text-left text-sm text-[#52565E] dark:text-[#B2B7C0]">
                <span>
                  Share a build, ask for circuit help, or recruit for a hackathon...
                </span>
                <PenSquare className="ml-2 h-4 w-4 shrink-0 text-[#52565E] dark:text-[#B2B7C0]" />
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-2">
            <div className="h-36 animate-pulse rounded-lg bg-black/[0.04] dark:bg-white/[0.03]" />
            <div className="h-36 animate-pulse rounded-lg bg-black/[0.04] dark:bg-white/[0.03]" />
          </div>
        </div>

        <div className="hidden lg:block h-72 animate-pulse rounded-lg bg-black/[0.04] dark:bg-white/[0.03]" />
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<FeedShellFallback />}>
      <FeedServer />
    </Suspense>
  );
}
