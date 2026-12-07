import { Suspense } from 'react';
import { io } from 'next/cache';
import FeedClient from '@/components/FeedClient';
import { fetchFeedBundle } from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/server';

async function FeedServer() {
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const bundle = await fetchFeedBundle(supabase, user?.id ?? null);

  return (
    <FeedClient
      initialData={{
        ...bundle,
        userId: user?.id ?? null,
      }}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="w-full px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-7 w-40 animate-pulse rounded bg-[#E6E4DD] dark:bg-[#222326]" />
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)_300px]">
            <div className="hidden lg:block h-64 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
            <div className="space-y-4">
              <div className="h-28 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
              <div className="h-48 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
            </div>
            <div className="h-72 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
          </div>
        </div>
      }
    >
      <FeedServer />
    </Suspense>
  );
}
