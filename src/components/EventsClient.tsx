'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { CalendarDays, CheckCircle2, Plus, Sparkles } from 'lucide-react';
import type { CreateEventPayload } from '@/components/CreateEventModal';
import EventCard from '@/components/EventCard';

const CreateEventModal = dynamic(() => import('@/components/CreateEventModal'), {
  ssr: false,
});
import { useAuth } from '@/context/AuthContext';
import type { ClubEvent, EventScope, EventType } from '@/data/mockData';
import { createClient } from '@/lib/supabase/client';
import { playClick, playError, playTabSwitch } from '@/lib/sound';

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
      playError();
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
      playError();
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
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E4DD] pb-5 dark:border-[#222326]">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="h-5 w-5 text-[#3B82F6]" />
          <h1 className="text-xl font-semibold tracking-tight text-[#141517] dark:text-[#F7F8F8]">
            Events &amp; Hackathons
          </h1>
        </div>

        {/* Summary Chips & Admin Add Button */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="liquid-glass-sm rounded-lg border px-3 py-1.5 text-xs">
            <span className="text-[#6E7075] dark:text-[#8A8F98]">
              Closing soon:{' '}
            </span>
            <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {closingSoonCount}
            </span>
          </div>
          <div className="liquid-glass-sm rounded-lg border px-3 py-1.5 text-xs">
            <span className="text-[#6E7075] dark:text-[#8A8F98]">
              Registered:{' '}
            </span>
            <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {registeredIds.length}
            </span>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                playClick();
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
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Hackathon', 'Workshop', 'Other Colleges'] as EventFilter[]).map((item) => {
            const active = filter === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => {
                  playTabSwitch();
                  setFilter(item);
                }}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                  active
                    ? 'border-[#141517] bg-[#141517] text-[#FAF9F6] dark:border-[#E2E4E9] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                    : 'border-[#E6E4DD] bg-[#FFFFFF] text-[#6E7075] hover:bg-[#F4F3EF] dark:border-[#222326] dark:bg-[#101113] dark:text-[#8A8F98] dark:hover:bg-[#17181B]'
                }`}
              >
                {item === 'All'
                  ? 'All Events'
                  : item === 'Other Colleges'
                  ? 'Other Colleges'
                  : `${item}s`}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            playClick();
            setRegisteredOnly((prev) => !prev);
          }}
          aria-pressed={registeredOnly}
          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
            registeredOnly
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-[#E6E4DD] bg-[#FFFFFF] text-[#6E7075] hover:bg-[#F4F3EF] dark:border-[#222326] dark:bg-[#101113] dark:text-[#8A8F98]'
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
        <div className="liquid-glass mt-8 rounded-xl border border-dashed p-10 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-[#6E7075] dark:text-[#8A8F98]" />
          <p className="mt-2 text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
            No events or hackathons scheduled yet
          </p>
          <p className="mt-1 text-xs text-[#6E7075] dark:text-[#8A8F98]">
            {isAdmin
              ? 'Add an upcoming hackathon or workshop to publish it to the club.'
              : 'Check back soon for upcoming workshops and hackathons.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {(filter !== 'All' || registeredOnly) && (
              <button
                type="button"
                onClick={() => {
                  playClick();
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
                  playClick();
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

      {modalOpen && (
        <CreateEventModal
          key={modalScope}
          isOpen={modalOpen}
          initialScope={modalScope}
          onClose={() => setModalOpen(false)}
          onSubmit={handleCreateEvent}
        />
      )}
    </div>
  );
}
