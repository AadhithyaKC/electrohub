'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { motion } from 'motion/react';
import { CheckCircle2, Plus, Sparkles } from 'lucide-react';
import { APPLE_SPRING, TAP_FEEDBACK } from '@/lib/motion';
import type { CreateEventPayload } from '@/components/CreateEventModal';
import EventCard from '@/components/EventCard';

const CreateEventModal = dynamic(() => import('@/components/CreateEventModal'), {
  ssr: false,
});
import { useAuth } from '@/context/AuthContext';
import type { ClubEvent, EventScope, EventType } from '@/data/mockData';
import { createClient } from '@/lib/supabase/client';

type EventFilter = 'All' | EventType | 'Other Colleges';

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

export interface EventsInitialData {
  events: ClubEvent[];
  registeredIds: string[];
  userId: string | null;
}

export default function EventsClient({
  initialData,
}: {
  initialData: EventsInitialData;
}) {
  const { user, isAdmin } = useAuth();
  const [filter, setFilter] = useState<EventFilter>('All');
  const [registeredOnly, setRegisteredOnly] = useState(false);
  const [events, setEvents] = useState<ClubEvent[]>(initialData.events);
  const [registeredIds, setRegisteredIds] = useState<string[]>(
    initialData.registeredIds
  );
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalScope, setModalScope] = useState<EventScope>('club');
  const prevUserIdRef = useRef<string | null>(initialData.userId);

  const loadEvents = useCallback(async () => {
    const supabase = createClient();
    try {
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

      let rows = (eventsRes.data ?? []) as RawEventRow[];
      if (eventsRes.error) {
        const fallbackRes = await supabase
          .from('events_with_counts')
          .select(
            'id, title, type, date_label, time_label, venue, registration_deadline_label, team_size_limit, total_spots, spots_left, description, tags, registration_url, status'
          )
          .order('created_at', { ascending: false });
        rows = (fallbackRes.data ?? []) as RawEventRow[];
      }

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

      setEvents(mapped);
      setRegisteredIds((regRes.data ?? []).map((r) => r.event_id));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    const currentId = user?.id ?? null;
    if (prevUserIdRef.current === currentId) return;
    prevUserIdRef.current = currentId;
    void loadEvents();
  }, [user?.id, loadEvents]);

  const handleToggleRegister = async (eventId: string) => {
    if (!user) return;
    const isRegistered = registeredIds.includes(eventId);
    const nextRegistered = !isRegistered;

    setRegisteredIds((prev) =>
      nextRegistered ? [...prev, eventId] : prev.filter((id) => id !== eventId)
    );

    const supabase = createClient();
    const { error } = nextRegistered
      ? await supabase
          .from('event_registrations')
          .insert({ event_id: eventId, user_id: user.id })
      : await supabase
          .from('event_registrations')
          .delete()
          .eq('event_id', eventId)
          .eq('user_id', user.id);

    if (error) {
      await loadEvents();
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!user || !isAdmin) return;
    setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
    setRegisteredIds((prev) => prev.filter((id) => id !== eventId));
    const supabase = createClient();
    const { error } = await supabase.from('events').delete().eq('id', eventId);
    if (error) {
      await loadEvents();
    }
  };

  const handleCreateEvent = async (payload: CreateEventPayload) => {
    if (!user || !isAdmin) {
      throw new Error('Only admins can create events.');
    }
    const supabase = createClient();
    const { error } = await supabase.from('events').insert({
      title: payload.title,
      type: payload.type,
      scope: payload.scope,
      date_label: payload.dateLabel,
      time_label: payload.timeLabel,
      venue: payload.venue,
      registration_deadline_label: payload.registrationDeadlineLabel,
      team_size_limit: payload.teamSizeLimit,
      total_spots: 100,
      description: payload.description,
      tags: payload.tags,
      registration_url: payload.registrationUrl || null,
      status: 'Open',
      created_by: user.id,
    });

    if (error) {
      throw new Error(error.message || 'Could not create event.');
    }

    await loadEvents();
  };

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      if (filter === 'Other Colleges') {
        if (event.scope !== 'other_college') return false;
      } else if (filter !== 'All' && event.type !== filter) {
        return false;
      }
      if (registeredOnly && !registeredIds.includes(event.id)) return false;
      return true;
    });
  }, [events, filter, registeredOnly, registeredIds]);

  const closingSoonCount = events.filter(
    (e) => e.status === 'Closing Soon'
  ).length;

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      {/* Centered Header */}
      <div className="border-b border-white/[0.08] pb-6 text-center">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAF9F6]">
          Events &amp; Hackathons
        </h1>

        {/* Summary Metrics & Admin Add Button */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
          <div className="border-l border-white/[0.08] pl-3 py-0.5 text-xs">
            <span className="text-[#B2B7C0]">
              Closing soon:{' '}
            </span>
            <span className="font-mono font-semibold tabular-nums text-amber-400">
              {closingSoonCount}
            </span>
          </div>
          <div className="border-l border-white/[0.08] pl-3 py-0.5 text-xs">
            <span className="text-[#B2B7C0]">
              Registered:{' '}
            </span>
            <span className="font-mono font-semibold tabular-nums text-emerald-400">
              {registeredIds.length}
            </span>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setModalScope('club');
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#141517] px-3 py-1.5 text-xs font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Event / Hackathon</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-2.5">
        <div className="flex flex-wrap items-center gap-5">
          {(['All', 'Hackathon', 'Workshop', 'Other Colleges'] as EventFilter[]).map((item) => {
            const active = filter === item;
            return (
              <motion.button
                key={item}
                type="button"
                whileTap={TAP_FEEDBACK}
                onClick={() => {
                  setFilter(item);
                }}
                className={`relative pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-[#FAF9F6]'
                    : 'text-[#B2B7C0] hover:text-[#FAF9F6]'
                }`}
              >
                {item === 'All'
                  ? 'All Events'
                  : item === 'Other Colleges'
                  ? 'Other Colleges'
                  : `${item}s`}
                {active && (
                  <motion.span
                    layoutId="events-filter-tab"
                    transition={APPLE_SPRING}
                    className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#FAF9F6]"
                  />
                )}
              </motion.button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setRegisteredOnly((prev) => !prev);
          }}
          aria-pressed={registeredOnly}
          className={`inline-flex items-center gap-1.5 border-b-2 pb-1 text-xs font-medium transition-colors cursor-pointer ${
            registeredOnly
              ? 'border-emerald-400 text-emerald-400'
              : 'border-transparent text-[#B2B7C0] hover:text-[#FAF9F6]'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>My Registered ({registeredIds.length})</span>
        </button>
      </div>

      {/* Event Grid */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          <div className="h-64 animate-pulse rounded-xl bg-[#FFFFFF]/80 dark:bg-[#101113]/80" />
          <div className="h-64 animate-pulse rounded-xl bg-[#FFFFFF]/80 dark:bg-[#101113]/80" />
          <div className="h-64 animate-pulse rounded-xl bg-[#FFFFFF]/80 dark:bg-[#101113]/80" />
        </div>
      ) : filteredEvents.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredEvents.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              isRegistered={registeredIds.includes(event.id)}
              onToggleRegister={handleToggleRegister}
              onDelete={isAdmin ? handleDeleteEvent : undefined}
            />
          ))}
        </div>
      ) : (
        <div className="mt-8 py-12 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-[#6E7075] dark:text-[#B2B7C0]" />
          <p className="mt-2 text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
            No events or hackathons scheduled yet
          </p>
          <p className="mt-1 text-xs text-[#6E7075] dark:text-[#B2B7C0]">
            {isAdmin
              ? 'Add an upcoming hackathon or workshop to publish it to the club.'
              : 'Check back soon for upcoming workshops and hackathons.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {(filter !== 'All' || registeredOnly) && (
              <button
                type="button"
                onClick={() => {
                  setFilter('All');
                  setRegisteredOnly(false);
                }}
                className="rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-4 py-2 text-xs font-medium text-[#141517] hover:bg-[#EAE8E1] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
              >
                Show All Events
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#141517] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2C30] cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Event / Hackathon</span>
              </button>
            )}
          </div>
        </div>
      )}

      <CreateEventModal
        key={modalScope}
        isOpen={modalOpen}
        initialScope={modalScope}
        onClose={() => setModalOpen(false)}
        onSubmit={handleCreateEvent}
      />
    </div>
  );
}
