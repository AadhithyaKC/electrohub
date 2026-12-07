import { Suspense } from 'react';
import { io } from 'next/cache';
import EventsClient from '@/components/EventsClient';
import type { ClubEvent, EventScope, EventType } from '@/data/mockData';
import { createClient } from '@/lib/supabase/server';

interface RawEventRow {
  id: string;
  title: string;
  type: EventType;
  scope?: EventScope;
  date_label: string;
  time_label: string;
  venue: string;
  registration_deadline_label: string;
  team_size_limit: string;
  total_spots: number;
  spots_left?: number;
  description: string;
  tags: string[] | null;
  registration_url?: string | null;
  status: 'Open' | 'Closing Soon' | 'Closed';
}

async function EventsServer() {
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [eventsRes, regRes] = await Promise.all([
    supabase
      .from('events_with_counts')
      .select(
        'id, title, type, scope, date_label, time_label, venue, registration_deadline_label, team_size_limit, total_spots, spots_left, description, tags, registration_url, status'
      )
      .order('created_at', { ascending: false }),
    user?.id
      ? supabase
          .from('event_registrations')
          .select('event_id')
          .eq('user_id', user.id)
      : Promise.resolve({ data: [] as { event_id: string }[], error: null }),
  ]);

  const rows = (eventsRes.data ?? []) as RawEventRow[];
  const mapped: ClubEvent[] = rows.map((ev) => ({
    id: ev.id,
    title: ev.title,
    type: ev.type,
    scope: ev.scope ?? 'club',
    date: ev.date_label,
    time: ev.time_label,
    venue: ev.venue,
    registrationDeadline: ev.registration_deadline_label,
    daysLeft: 14,
    teamSizeLimit: ev.team_size_limit,
    spotsLeft: ev.spots_left ?? ev.total_spots,
    totalSpots: ev.total_spots,
    description: ev.description,
    tags: ev.tags ?? [],
    registrationUrl: ev.registration_url ?? undefined,
    status: ev.status,
  }));

  return (
    <EventsClient
      initialData={{
        events: mapped,
        registeredIds: (regRes.data ?? []).map((r) => r.event_id),
        userId: user?.id ?? null,
      }}
    />
  );
}

export default function EventsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-8 w-56 animate-pulse rounded bg-[#E6E4DD] dark:bg-[#222326]" />
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="h-64 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
            <div className="h-64 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
            <div className="h-64 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
          </div>
        </div>
      }
    >
      <EventsServer />
    </Suspense>
  );
}
