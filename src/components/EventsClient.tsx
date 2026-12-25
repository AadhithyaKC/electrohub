'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { CheckCircle2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { APPLE_SPRING, BACKDROP_VARIANTS, MODAL_VARIANTS, TAP_FEEDBACK } from '@/lib/motion';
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
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<ClubEvent | null>(null);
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
      <div className="border-b border-black/[0.06] pb-6 text-center dark:border-white/[0.08]">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]">
          Events &amp; Hackathons
        </h1>

        {/* Summary Metrics & Admin Add Button */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
          <div className="border-l border-black/[0.06] pl-3 py-0.5 text-xs dark:border-white/[0.08]">
            <span className="text-[#52565E] dark:text-[#B2B7C0]">
              Closing soon:{' '}
            </span>
            <span className="font-mono font-semibold tabular-nums text-amber-400">
              {closingSoonCount}
            </span>
          </div>
          <div className="border-l border-black/[0.06] pl-3 py-0.5 text-xs dark:border-white/[0.08]">
            <span className="text-[#52565E] dark:text-[#B2B7C0]">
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
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] pb-2.5 dark:border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-5" role="tablist" aria-label="Filter events by type">
          {(['All', 'Hackathon', 'Workshop', 'Other Colleges'] as EventFilter[]).map((item) => {
            const active = filter === item;
            return (
              <m.button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                whileTap={TAP_FEEDBACK}
                onClick={() => {
                  setFilter(item);
                }}
                className={`relative pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-[#141517] dark:text-[#FAF9F6]'
                    : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
                }`}
              >
                {item === 'All'
                  ? 'All Events'
                  : item === 'Other Colleges'
                  ? 'Other Colleges'
                  : `${item}s`}
                {active && (
                  <m.span
                    layoutId="events-filter-tab"
                    transition={APPLE_SPRING}
                    className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#141517] dark:bg-[#FAF9F6]"
                  />
                )}
              </m.button>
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
              : 'border-transparent text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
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
              onDelete={isAdmin ? (eventId) => { const target = events.find((ev) => ev.id === eventId) ?? null; setConfirmDeleteEvent(target); } : undefined}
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
                className="rounded-md border border-black/[0.06] bg-[#F4F3EF] px-4 py-2 text-xs font-medium text-[#141517] hover:bg-[#EAE8E1] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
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

      <AnimatePresence>
        {confirmDeleteEvent && (
          <m.div
            key="delete-event-confirm-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm delete event"
            onClick={() => setConfirmDeleteEvent(null)}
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
                  <Trash2 className="h-4 w-4 text-rose-400" />
                  <h3 className="text-sm font-semibold text-[#141517] dark:text-[#FAF9F6]">
                    Are you sure?
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteEvent(null)}
                  aria-label="Close delete confirmation"
                  className="rounded-md p-1 text-[#52565E] hover:bg-black/[0.05] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-white/[0.06] dark:hover:text-[#FAF9F6]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-3.5 text-xs leading-relaxed text-[#52565E] dark:text-[#B2B7C0]">
                This will permanently delete{' '}
                <span className="font-medium text-[#141517] dark:text-[#FAF9F6]">
                  &ldquo;{confirmDeleteEvent.title}&rdquo;
                </span>
                . This action cannot be undone.
              </p>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteEvent(null)}
                  className="rounded-md border border-black/[0.06] bg-[#F4F3EF] px-3 py-1.5 text-xs font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] cursor-pointer dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#FAF9F6] dark:hover:bg-white/[0.08]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = confirmDeleteEvent.id;
                    setConfirmDeleteEvent(null);
                    void handleDeleteEvent(targetId);
                  }}
                  className="rounded-md bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-500 cursor-pointer"
                >
                  Delete Event
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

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
