'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { APPLE_SPRING, BACKDROP_VARIANTS, MODAL_VARIANTS, TAP_FEEDBACK } from '@/lib/motion';
import {
  Ban,
  Bug,
  CalendarPlus,
  Check,
  Clock,
  Flag,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  MODERATION_DURATIONS,
  normalizeExternalUrl,
  type ClubEvent,
  type ClubMember,
  type EventScope,
  type EventType,
  type ModerationStatus,
  type PostCategory,
  type TechDomain,
  type UserRole,
} from '@/data/mockData';
import { computeExpiresIso, formatRelativeTimestamp } from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';

type AdminTab = 'posts' | 'reports' | 'events' | 'members' | 'restricted' | 'words' | 'feedback';

interface AdminPostReportItem {
  id: string;
  postId: string;
  postTitle: string;
  postCategory: PostCategory;
  postAuthorName: string;
  reporterName: string;
  reporterEmail: string | null;
  reason: string;
  details: string | null;
  timestamp: string;
}

interface AdminPostItem {
  id: string;
  title: string;
  category: PostCategory;
  authorName: string;
  timestamp: string;
  isPinned: boolean;
  isLocked: boolean;
}

interface AdminModerationItem {
  userId: string;
  userName: string;
  status: ModerationStatus;
  durationLabel: string;
  expiresAt: string | null;
}

interface AdminFeedbackItem {
  id: string;
  type: 'bug' | 'feedback';
  title: string;
  description: string;
  imageUrls: string[];
  status: 'open' | 'resolved';
  timestamp: string;
  authorName: string;
  authorEmail: string | null;
}

const TEAM_SIZE_OPTIONS = ['1', '2', '3', '4', '5', '6', '8', '10'];
const EVENT_TYPES: EventType[] = ['Hackathon', 'Workshop'];

function formatDateValue(isoDate: string): string {
  const trimmed = isoDate.trim();
  if (!trimmed) return 'TBA';
  const parsed = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTeamSizeLimit(minVal: string, maxVal: string): string {
  const min = minVal ? Number(minVal) : null;
  const max = maxVal ? Number(maxVal) : null;
  if (min !== null && max !== null) {
    const low = Math.min(min, max);
    const high = Math.max(min, max);
    return low === high
      ? `${low} ${low === 1 ? 'member' : 'members'}`
      : `${low}–${high} members`;
  }
  if (min !== null) return `Min ${min} ${min === 1 ? 'member' : 'members'}`;
  if (max !== null) return `Up to ${max} ${max === 1 ? 'member' : 'members'}`;
  return 'TBA';
}

interface AdminEventFormFields {
  title: string;
  type: EventType;
  date: string;
  time: string;
  venue: string;
  deadline: string;
  teamSize: string;
  url: string;
  desc: string;
  tagsRaw: string;
}

function AdminEventFormCard({
  heading,
  submitLabel,
  submitClassName,
  onPublish,
}: {
  heading: string;
  submitLabel: string;
  submitClassName: string;
  onPublish: (fields: AdminEventFormFields) => Promise<boolean>;
}) {
  const [type, setType] = useState<EventType>('Hackathon');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [deadline, setDeadline] = useState('');
  const [minTeam, setMinTeam] = useState('');
  const [maxTeam, setMaxTeam] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [desc, setDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const ok = await onPublish({
        title,
        type,
        date: formatDateValue(date),
        time,
        venue,
        deadline: formatDateValue(deadline),
        teamSize: formatTeamSizeLimit(minTeam, maxTeam),
        url,
        desc,
        tagsRaw,
      });
      if (ok) {
        setTitle('');
        setUrl('');
        setDate('');
        setTime('');
        setVenue('');
        setDeadline('');
        setMinTeam('');
        setMaxTeam('');
        setTagsRaw('');
        setDesc('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-black/[0.06] p-5 dark:border-white/[0.08]">
      <h2 className="text-base font-semibold text-[#141517] dark:text-[#F7F8F8]">
        {heading}
      </h2>
      <div className="mt-4 space-y-3.5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]">
            Event Type
          </label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {EVENT_TYPES.map((item) => {
              const active = type === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setType(item);
                  }}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                    active
                      ? 'border-[#141517] bg-[#141517] text-[#FAF9F6] dark:border-[#E2E4E9] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                      : 'border-black/[0.06] bg-[#F4F3EF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#B2B7C0]'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
            Title
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
            Hackathon / Registration Site URL
          </label>
          <input
            type="text"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
              Date
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] [color-scheme:light] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
              Time / Duration
            </label>
            <input
              type="text"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
              Venue
            </label>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
              Registration Deadline
            </label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] [color-scheme:light] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
              Team Size
            </label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <select
                aria-label="Minimum team size"
                value={minTeam}
                onChange={(e) => {
                  const nextMin = e.target.value;
                  setMinTeam(nextMin);
                  if (nextMin && maxTeam && Number(nextMin) > Number(maxTeam)) {
                    setMaxTeam(nextMin);
                  }
                }}
                className="w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              >
                <option value="">Min</option>
                {TEAM_SIZE_OPTIONS.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
              <select
                aria-label="Maximum team size"
                value={maxTeam}
                onChange={(e) => {
                  const nextMax = e.target.value;
                  setMaxTeam(nextMax);
                  if (nextMax && minTeam && Number(nextMax) < Number(minTeam)) {
                    setMinTeam(nextMax);
                  }
                }}
                className="w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              >
                <option value="">Max</option>
                {TEAM_SIZE_OPTIONS.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
              Tags (comma-separated)
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
            Description
          </label>
          <textarea
            rows={3}
            required
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={submitClassName}
        >
          {submitting ? 'Publishing...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const { user, isAdmin, isHeadAdmin, isLoading } = useAuth();

  const [posts, setPosts] = useState<AdminPostItem[]>([]);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [bannedWords, setBannedWords] = useState<string[]>([]);
  const [userModerations, setUserModerations] = useState<AdminModerationItem[]>(
    []
  );
  const [feedbackReports, setFeedbackReports] = useState<AdminFeedbackItem[]>([]);
  const [postReports, setPostReports] = useState<AdminPostReportItem[]>([]);

  const [activeTab, setActiveTab] = useState<AdminTab>('posts');
  const [newWordInput, setNewWordInput] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<ClubEvent | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [memberActionError, setMemberActionError] = useState('');

  const activeModerations = userModerations;

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace('/login?redirect=/admin');
    } else if (!isAdmin) {
      router.replace('/');
    }
  }, [isLoading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || !isAdmin) return;
    let active = true;

    const loadAdminData = async () => {
      const supabase = createClient();
      const [postsRes, eventsRes, membersRes, privateRes, modsRes, postReportsRes, wordsRes, feedbackRes] =
        await Promise.all([
          supabase
            .from('posts')
            .select(
              'id, title, category, is_pinned, is_locked, created_at, author:profiles!posts_author_id_fkey(display_name)'
            )
            .order('is_pinned', { ascending: false })
            .order('created_at', { ascending: false }),
          supabase
            .from('events_with_counts')
            .select(
              'id, title, type, scope, date_label, time_label, venue, registration_deadline_label, team_size_limit, total_spots, spots_left, description, tags, registration_url, status'
            )
            .order('created_at', { ascending: false }),
          supabase
            .from('profiles')
            .select(
              'id, display_name, roll_number, year_label, initials, avatar_color, avatar_url, role, primary_track'
            )
            .order('display_name', { ascending: true }),
          supabase.from('profile_private').select('id, email'),
          supabase
            .from('user_moderations')
            .select(
              'user_id, status, duration_label, expires_at, profile:profiles!user_moderations_user_id_fkey(display_name)'
            )
            .order('created_at', { ascending: false }),
          supabase
            .from('post_reports')
            .select(
              'id, post_id, reporter_id, reason, details, created_at, post:posts(id, title, category, author:profiles!posts_author_id_fkey(display_name)), reporter:profiles(display_name)'
            )
            .order('created_at', { ascending: false }),
          supabase.from('banned_words').select('word').order('word'),
          supabase
            .from('feedback_reports')
            .select(
              'id, user_id, type, title, description, image_urls, status, created_at, author:profiles!feedback_reports_user_id_fkey(display_name)'
            )
            .order('created_at', { ascending: false }),
        ]);

      if (!active) return;

      const emailById = new Map<string, string>(
        ((privateRes.data ?? []) as Array<{ id: string; email: string }>).map(
          (row) => [row.id, row.email]
        )
      );

      setPosts(
        (postsRes.data ?? []).map((p) => {
          const author = Array.isArray(p.author) ? p.author[0] : p.author;
          return {
            id: p.id,
            title: p.title,
            category: p.category as PostCategory,
            authorName: author?.display_name ?? 'ECE Member',
            timestamp: formatRelativeTimestamp(p.created_at),
            isPinned: p.is_pinned,
            isLocked: p.is_locked,
          };
        })
      );



      setEvents(
        (eventsRes.data ?? []).map((ev) => ({
          id: ev.id,
          title: ev.title,
          type: ev.type as EventType,
          scope: (ev.scope as EventScope) ?? 'club',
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
          status: ev.status as ClubEvent['status'],
        }))
      );



      setMembers(
        (membersRes.data ?? []).map((m) => ({
          id: m.id,
          name: m.display_name,
          email: emailById.get(m.id) ?? '—',
          rollNumber: m.roll_number ?? '—',
          year: m.year_label,
          initials: m.initials,
          avatarColor: m.avatar_color,
          avatarUrl: m.avatar_url ?? undefined,
          role: m.role as UserRole,
          track: m.primary_track as TechDomain,
        }))
      );

      const nowMs = Date.now();
      const activeMods: AdminModerationItem[] = [];
      (modsRes.data ?? []).forEach((rec) => {
        if (rec.expires_at && new Date(rec.expires_at).getTime() <= nowMs) {
          return;
        }
        const prof = Array.isArray(rec.profile)
          ? rec.profile[0]
          : rec.profile;
        activeMods.push({
          userId: rec.user_id,
          userName: prof?.display_name ?? 'Member',
          status: rec.status as ModerationStatus,
          durationLabel: rec.duration_label,
          expiresAt: rec.expires_at,
        });
      });
      setUserModerations(activeMods);

      setBannedWords((wordsRes.data ?? []).map((w) => w.word));

      setPostReports(
        (postReportsRes.data ?? []).map((item) => {
          const postObj = Array.isArray(item.post) ? item.post[0] : item.post;
          const postAuthorRaw = postObj?.author;
          const postAuthor = Array.isArray(postAuthorRaw)
            ? postAuthorRaw[0]
            : postAuthorRaw;
          const reporter = Array.isArray(item.reporter)
            ? item.reporter[0]
            : item.reporter;
          return {
            id: item.id,
            postId: item.post_id,
            postTitle: postObj?.title ?? 'Deleted Post',
            postCategory: (postObj?.category as PostCategory) ?? 'Need Help',
            postAuthorName: postAuthor?.display_name ?? 'ECE Member',
            reporterName: reporter?.display_name ?? 'ECE Member',
            reporterEmail: emailById.get(item.reporter_id) ?? null,
            reason: item.reason,
            details: item.details ?? null,
            timestamp: formatRelativeTimestamp(item.created_at),
          };
        })
      );

      setFeedbackReports(
        (feedbackRes.data ?? []).map((item) => {
          const author = Array.isArray(item.author) ? item.author[0] : item.author;
          return {
            id: item.id,
            type: item.type === 'feedback' ? 'feedback' : 'bug',
            title: item.title,
            description: item.description,
            imageUrls: Array.isArray(item.image_urls) ? item.image_urls : [],
            status: item.status === 'resolved' ? 'resolved' : 'open',
            timestamp: formatRelativeTimestamp(item.created_at),
            authorName: author?.display_name ?? 'Guest / Anonymous',
            authorEmail: item.user_id ? emailById.get(item.user_id) ?? null : null,
          };
        })
      );
    };

    void loadAdminData();
    return () => {
      active = false;
    };
  }, [user, isAdmin]);

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 dark:border-[#1F2937] dark:bg-[#131926]">
          <ShieldAlert className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" />
          <h1 className="mt-3 text-lg font-semibold text-[#111827] dark:text-[#F9FAFB]">
            Admin Access Required
          </h1>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#B8BDC7]">
            Redirecting you to the appropriate page...
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white"
          >
            Return to Feed
          </Link>
        </div>
      </div>
    );
  }

  const toggleFeedbackStatus = async (reportId: string) => {
    const target = feedbackReports.find((r) => r.id === reportId);
    if (!target) return;
    const nextStatus = target.status === 'open' ? 'resolved' : 'open';
    setFeedbackReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status: nextStatus } : r))
    );
    const supabase = createClient();
    await supabase
      .from('feedback_reports')
      .update({ status: nextStatus })
      .eq('id', reportId);
  };

  const dismissPostReport = async (reportId: string) => {
    setPostReports((prev) => prev.filter((r) => r.id !== reportId));
    const supabase = createClient();
    await supabase.from('post_reports').delete().eq('id', reportId);
  };

  const deleteReportedPost = async (postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setPostReports((prev) => prev.filter((r) => r.postId !== postId));
    const supabase = createClient();
    await supabase.from('posts').delete().eq('id', postId);
  };

  const deleteFeedbackReport = async (reportId: string) => {
    setFeedbackReports((prev) => prev.filter((r) => r.id !== reportId));
    const supabase = createClient();
    await supabase.from('feedback_reports').delete().eq('id', reportId);
  };

  const togglePin = async (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    const nextPinned = !target.isPinned;
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, isPinned: nextPinned } : p))
    );
    const supabase = createClient();
    const { error } = await supabase
      .from('posts')
      .update({ is_pinned: nextPinned })
      .eq('id', postId);
    if (error) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, isPinned: target.isPinned } : p
        )
      );
    }
  };

  const toggleLock = async (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    const nextLocked = !target.isLocked;
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, isLocked: nextLocked } : p))
    );
    const supabase = createClient();
    const { error } = await supabase
      .from('posts')
      .update({ is_locked: nextLocked })
      .eq('id', postId);
    if (error) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, isLocked: target.isLocked } : p
        )
      );
    }
  };

  const deletePost = async (postId: string) => {
    const snapshot = posts;
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    const supabase = createClient();
    const { error } = await supabase.from('posts').delete().eq('id', postId);
    if (error) {
      setPosts(snapshot);
    }
  };

  const cycleEventStatus = async (eventId: string) => {
    const target = events.find((ev) => ev.id === eventId);
    if (!target) return;
    const order: ClubEvent['status'][] = ['Open', 'Closing Soon', 'Closed'];
    const nextStatus = order[(order.indexOf(target.status) + 1) % order.length];
    setEvents((prev) =>
      prev.map((ev) => (ev.id === eventId ? { ...ev, status: nextStatus } : ev))
    );
    const supabase = createClient();
    const { error } = await supabase
      .from('events')
      .update({ status: nextStatus })
      .eq('id', eventId);
    if (error) {


      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === eventId ? { ...ev, status: target.status } : ev
        )
      );
    }
  };

  const submitEventToSupabase = async (
    scope: EventScope,
    fields: {
      title: string;
      type: EventType;
      date: string;
      time: string;
      venue: string;
      deadline: string;
      teamSize: string;
      url: string;
      desc: string;
      tagsRaw: string;
    }
  ): Promise<boolean> => {
    if (!fields.title.trim() || !fields.desc.trim()) return false;
    const tags = fields.tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);

    const supabase = createClient();
    const { data, error } = await supabase
      .from('events')
      .insert({
        title: fields.title.trim(),
        type: fields.type,
        scope,
        date_label: fields.date.trim() || 'TBA',
        time_label: fields.time.trim() || 'TBA',
        venue: fields.venue.trim() || 'TBA',
        registration_deadline_label: fields.deadline.trim() || 'TBA',
        team_size_limit: fields.teamSize.trim() || '2–4 members',
        total_spots: 100,
        description: fields.desc.trim(),
        tags,
        registration_url: normalizeExternalUrl(fields.url) || null,
        status: 'Open',
        created_by: user.id,
      })
      .select(
        'id, title, type, scope, date_label, time_label, venue, registration_deadline_label, team_size_limit, total_spots, description, tags, registration_url, status'
      )
      .single();

    if (error || !data) {
      return false;
    }

    const newEvent: ClubEvent = {
      id: data.id,
      title: data.title,
      type: data.type as EventType,
      scope: (data.scope as EventScope) ?? scope,
      date: data.date_label,
      time: data.time_label,
      venue: data.venue,
      registrationDeadline: data.registration_deadline_label,
      daysLeft: 14,
      teamSizeLimit: data.team_size_limit,
      spotsLeft: data.total_spots,
      totalSpots: data.total_spots,
      description: data.description,
      tags: data.tags ?? [],
      registrationUrl: data.registration_url ?? undefined,
      status: data.status as ClubEvent['status'],
    };
    setEvents((prev) => [newEvent, ...prev]);
    return true;
  };

  const handleDeleteEvent = async (eventId: string) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
    const supabase = createClient();
    await supabase.from('events').delete().eq('id', eventId);
  };

  const toggleMemberRole = async (memberId: string) => {
    if (memberId === user.id) return;
    const target = members.find((m) => m.id === memberId);
    if (!target) return;
    if (target.role === 'head_admin') return;
    if (target.role === 'admin' && !isHeadAdmin) return;

    const nextRole: UserRole = target.role === 'admin' ? 'member' : 'admin';
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, role: nextRole } : m))
    );
    const supabase = createClient();
    const { error } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', memberId);
    if (error) {


      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: target.role } : m))
      );
    }
  };

  const handleDeleteUser = async (memberId: string) => {
    if (!isHeadAdmin || memberId === user.id || deletingUserId) return;
    setMemberActionError('');
    setDeletingUserId(memberId);
    try {
      const res = await fetch('/api/admin/delete-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: memberId }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        setMemberActionError(json.error || 'Failed to delete user.');
        return;
      }


      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      setUserModerations((prev) => prev.filter((r) => r.userId !== memberId));
      setConfirmDeleteUserId(null);
    } catch {
      setMemberActionError('Network error while deleting user.');
    } finally {
      setDeletingUserId(null);
    }
  };

  const applyModerationToUser = async (
    targetUserId: string,
    targetName: string,
    optionId: string
  ) => {
    if (targetUserId === user.id) return;
    const option = MODERATION_DURATIONS.find((o) => o.id === optionId);
    if (!option) return;

    const expiresAt = computeExpiresIso(option.durationMs);

    const supabase = createClient();
    const { error } = await supabase.from('user_moderations').upsert(
      {
        user_id: targetUserId,
        status: option.status,
        duration_label: option.label,
        expires_at: expiresAt,
        issued_by: user.id,
      },
      { onConflict: 'user_id' }
    );

    if (error) {
      return;
    }

    const record: AdminModerationItem = {
      userId: targetUserId,
      userName: targetName,
      status: option.status,
      durationLabel: option.label,
      expiresAt,
    };
    setUserModerations((prev) => [
      ...prev.filter((r) => r.userId !== targetUserId),
      record,
    ]);
  };

  const removeModerationFromUser = async (targetUserId: string) => {
    const snapshot = userModerations;
    setUserModerations((prev) => prev.filter((r) => r.userId !== targetUserId));
    const supabase = createClient();
    const { error } = await supabase
      .from('user_moderations')
      .delete()
      .eq('user_id', targetUserId);
    if (error) {
      setUserModerations(snapshot);
    }
  };

  const handleAddBannedWord = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newWordInput.trim().toLowerCase();
    if (!clean) return;
    if (bannedWords.some((w) => w.toLowerCase() === clean)) {
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from('banned_words').insert({
      word: clean,
      added_by: user.id,
    });
    if (error) {
      return;
    }
    setBannedWords((prev) => [...prev, clean].sort());
    setNewWordInput('');
  };

  const handleRemoveBannedWord = async (word: string) => {
    const snapshot = bannedWords;
    setBannedWords((prev) => prev.filter((w) => w !== word));
    const supabase = createClient();
    const { error } = await supabase
      .from('banned_words')
      .delete()
      .eq('word', word);
    if (error) {
      setBannedWords(snapshot);
    }
  };

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      {/* Centered Header */}
      <div className="border-b border-black/[0.06] pb-6 text-center dark:border-white/[0.08]">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>
            {isHeadAdmin ? 'Head Admin' : 'Club Lead'} · {user.name}
          </span>
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]">
          Admin Dashboard
        </h1>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-6">
          <div className="border-l border-black/[0.06] pl-3 py-1 dark:border-white/[0.08]">
            <p className="text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">Members</p>
            <p className="font-mono text-base font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
              {members.length}
            </p>
          </div>
          <div className="border-l border-black/[0.06] pl-3 py-1 dark:border-white/[0.08]">
            <p className="text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">Posts</p>
            <p className="font-mono text-base font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
              {posts.length}
            </p>
          </div>
          <div className="border-l border-black/[0.06] pl-3 py-1 dark:border-white/[0.08]">
            <p className="text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">Events</p>
            <p className="font-mono text-base font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
              {events.length}
            </p>
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div
        className="mt-5 flex flex-nowrap items-center gap-5 overflow-x-auto border-b border-black/[0.06] pb-2 sm:flex-wrap dark:border-white/[0.08]"
        role="tablist"
      >
        {(
          [
            { key: 'posts', label: `Moderate Posts (${posts.length})`, icon: MessageSquare },
            { key: 'reports', label: `Reported Posts (${postReports.length})`, icon: Flag },
            { key: 'events', label: `Manage Events (${events.length})`, icon: CalendarPlus },
            { key: 'members', label: `Member Roles (${members.length})`, icon: Users },
            { key: 'restricted', label: `Restricted & Banned (${activeModerations.length})`, icon: Ban },
            { key: 'words', label: `Banned Words (${bannedWords.length})`, icon: Ban },
            {
              key: 'feedback',
              label: `Bugs & Feedback (${feedbackReports.filter((r) => r.status === 'open').length})`,
              icon: Bug,
            },
          ] as const
        ).map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <m.button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              whileTap={TAP_FEEDBACK}
              onClick={() => setActiveTab(key)}
              className={`relative inline-flex shrink-0 items-center gap-2 pb-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                active ? 'text-[#141517] dark:text-[#FAF9F6]' : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              {active && (
                <m.span
                  layoutId="admin-section-tab"
                  transition={APPLE_SPRING}
                  className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#141517] dark:bg-[#FAF9F6]"
                />
              )}
            </m.button>
          );
        })}
      </div>

      {/* Tab 1: Moderate Posts */}
      {activeTab === 'posts' && (
        <section className="mt-5 divide-y divide-white/[0.08]">
          {posts.map((post) => (
            <div
              key={post.id}
              className="flex flex-wrap items-center justify-between gap-4 py-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#374151] dark:bg-[#1A2233] dark:text-[#D1D5DB]">
                    {post.category}
                  </span>
                  {post.isPinned && (
                    <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300">
                      Pinned
                    </span>
                  )}
                  {post.isLocked && (
                    <span className="rounded-md bg-[#FFE4E6] px-2 py-0.5 text-[11px] font-medium text-[#BE123C] dark:bg-rose-950/60 dark:text-rose-300">
                      Locked
                    </span>
                  )}
                  <span className="text-xs text-[#6B7280] dark:text-[#B8BDC7]">
                    by {post.authorName} · {post.timestamp}
                  </span>
                </div>
                <p className="mt-1.5 truncate text-sm font-semibold text-[#111827] dark:text-[#F9FAFB]">
                  {post.title}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => togglePin(post.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                    post.isPinned
                      ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] dark:border-blue-800/60 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'border-[#E5E7EB] bg-[#F8F9FA] text-[#374151] dark:border-[#1F2937] dark:bg-[#1A2233] dark:text-[#D1D5DB]'
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" />
                  <span>{post.isPinned ? 'Unpin' : 'Pin'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleLock(post.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                    post.isLocked
                      ? 'border-[#FECDD3] bg-[#FFE4E6] text-[#BE123C] dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'border-[#E5E7EB] bg-[#F8F9FA] text-[#374151] dark:border-[#1F2937] dark:bg-[#1A2233] dark:text-[#D1D5DB]'
                  }`}
                >
                  {post.isLocked ? (
                    <>
                      <Unlock className="h-3.5 w-3.5" />
                      <span>Unlock</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      <span>Lock</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => deletePost(post.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#FECDD3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#BE123C] transition-all hover:bg-[#FFE4E6] active:scale-[0.97] cursor-pointer dark:border-rose-900/60 dark:bg-[#131926] dark:text-rose-400 dark:hover:bg-rose-950/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {activeTab === 'reports' && (
        <section className="mt-5 space-y-3">
          {postReports.length > 0 ? (
            postReports.map((report) => (
              <div
                key={report.id}
                className="flex flex-wrap items-start justify-between gap-4 border-t border-black/[0.06] py-4 first:border-t-0 dark:border-white/[0.08]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded px-2 py-0.5 text-[11px] font-medium bg-rose-500/15 text-rose-400">
                      {report.reason}
                    </span>
                    <span className="font-medium text-[#2563EB] dark:text-[#60A5FA]">
                      {report.postCategory}
                    </span>
                    <span className="font-mono text-[11px] text-[#52565E] dark:text-[#B2B7C0]">
                      Reported by {report.reporterName}
                      {report.reporterEmail ? ` (${report.reporterEmail})` : ''} ·{' '}
                      {report.timestamp}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#141517] dark:text-[#FAF9F6]">
                    {report.postTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-[#52565E] dark:text-[#B2B7C0]">
                    Author: {report.postAuthorName}
                  </p>
                  {report.details && (
                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#374151] dark:text-[#E4E4E7]">
                      {report.details}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void dismissPostReport(report.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-black/[0.06] bg-[#F4F3EF] px-2.5 py-1.5 text-xs font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] cursor-pointer dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-[#FAF9F6] dark:hover:bg-white/[0.08]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Dismiss</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteReportedPost(report.postId)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/20 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Post</span>
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-[#141517] dark:text-[#FAF9F6]">
                No reported posts
              </p>
              <p className="mt-1 text-xs text-[#52565E] dark:text-[#B2B7C0]">
                Posts flagged by members will appear here for review.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Manage Events */}
      {activeTab === 'events' && (
        <div className="mt-5 space-y-6">
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[repeat(2,minmax(0,400px))]">
            <AdminEventFormCard
              heading="Publish Workshop / Hackathon"
              submitLabel="Publish Workshop / Hackathon"
              submitClassName="w-full rounded-lg bg-[#141517] px-4 py-2.5 text-sm font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
              onPublish={(fields) => submitEventToSupabase('club', fields)}
            />
            <AdminEventFormCard
              heading="Publish Other College Workshop / Hackathon"
              submitLabel="Publish Other College Workshop / Hackathon"
              submitClassName="w-full rounded-lg bg-[#141517] px-4 py-2.5 text-sm font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
              onPublish={(fields) =>
                submitEventToSupabase('other_college', fields)
              }
            />
          </div>

          <div className="divide-y divide-white/[0.08]">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#374151] dark:bg-[#1A2233] dark:text-[#D1D5DB]">
                      {ev.type}
                    </span>
                    {ev.scope === 'other_college' && (
                      <span className="rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[11px] font-medium text-purple-700 dark:text-purple-300">
                        Other College
                      </span>
                    )}
                    <span className="font-mono text-xs text-[#6B7280] dark:text-[#B8BDC7]">
                      {ev.date} · {ev.teamSizeLimit}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                    {ev.title}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => cycleEventStatus(ev.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer ${
                      ev.status === 'Open'
                        ? 'border-[#A7F3D0] bg-[#D1FAE5] text-[#047857] dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : ev.status === 'Closing Soon'
                        ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#B45309] dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300'
                        : 'border-[#FECDD3] bg-[#FFE4E6] text-[#BE123C] dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300'
                    }`}
                  >
                    Status: {ev.status} (Click to cycle)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteEvent(ev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-all hover:bg-rose-500/15 active:scale-[0.97] cursor-pointer dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {confirmDeleteEvent && (
          <m.div
            key="admin-delete-event-confirm-backdrop"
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

      {/* Tab 3: Member Roles & Quick Restrictions */}
      {activeTab === 'members' && (
        <div className="mt-5 space-y-3">
          {memberActionError && (
            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-400">
              {memberActionError}
            </p>
          )}
          <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {members.map((member) => {
            const activeMod = userModerations.find(
              (r) => r.userId === member.id
            );
            const isRestrictedOrBanned = Boolean(activeMod);
            const isSelf = member.id === user.id;

            return (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-4 pb-2 dark:border-white/[0.08]"
              >
                <div className="flex items-center gap-3">
                  <Link
                    href={`/profile?id=${member.id}`}
                    title={`View ${member.name}'s profile`}
                    aria-label={`View ${member.name}'s profile`}
                    className="shrink-0 rounded-md transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                  >
                    {member.avatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={member.avatarUrl}
                        alt={member.name}
                        loading="lazy"
                        decoding="async"
                        className="h-9 w-9 rounded-md border border-[#222326] object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#141517] text-xs font-semibold text-[#FAF9F6] ring-1 ring-black/10 dark:bg-[#1C1E22] dark:ring-white/15">
                        {member.initials}
                      </span>
                    )}
                  </Link>
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/profile?id=${member.id}`}
                        className="text-sm font-semibold text-[#141517] transition-colors hover:text-black hover:underline dark:text-[#F7F8F8] dark:hover:text-white"
                      >
                        {member.name}
                      </Link>
                      {activeMod && (
                        <span className="rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-700 dark:text-rose-400">
                          {activeMod.status === 'banned'
                            ? 'Banned'
                            : `Restricted · ${activeMod.durationLabel}`}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                      {member.rollNumber} · {member.track}
                    </p>
                    <p className="font-mono text-[11px] text-[#52565E] dark:text-[#9CA3AF]">
                      {member.email}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {member.role === 'head_admin' ? (
                    <span className="rounded-md border border-purple-500/30 bg-purple-500/10 px-2.5 py-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300">
                      Head Admin
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        isSelf || (member.role === 'admin' && !isHeadAdmin)
                      }
                      onClick={() => toggleMemberRole(member.id)}
                      title={
                        member.role === 'admin' && !isHeadAdmin
                          ? 'Only Head Admin can demote admins'
                          : undefined
                      }
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                        member.role === 'admin'
                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                          : 'border-black/[0.06] bg-[#F4F3EF] text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]'
                      }`}
                    >
                      {member.role === 'admin' ? 'Admin' : 'Member'}
                    </button>
                  )}

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() =>
                        isRestrictedOrBanned
                          ? removeModerationFromUser(member.id)
                          : applyModerationToUser(member.id, member.name, 'ban')
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                        isRestrictedOrBanned
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>{isRestrictedOrBanned ? 'Unban' : 'Ban'}</span>
                    </button>
                  )}

                  {isHeadAdmin && !isSelf && member.role !== 'head_admin' && (
                    confirmDeleteUserId === member.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingUserId === member.id}
                          onClick={() => void handleDeleteUser(member.id)}
                          className="rounded-md bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                        >
                          {deletingUserId === member.id ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUserId(null)}
                          className="rounded-md border border-black/[0.06] px-2 py-1.5 text-xs font-medium text-[#52565E] hover:text-[#141517] cursor-pointer dark:border-[#222326] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMemberActionError('');
                          setConfirmDeleteUserId(member.id);
                        }}
                        title="Delete user permanently"
                        aria-label={`Delete ${member.name}`}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-400 transition-all hover:bg-rose-500/20 active:scale-[0.97] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </section>
        </div>
      )}

      {/* Tab 4: Restricted & Banned Users */}
      {activeTab === 'restricted' && (
        <section className="mt-5 divide-y divide-white/[0.08]">
          {activeModerations.length > 0 ? (
            activeModerations.map((rec) => (
              <div
                key={rec.userId}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                      {rec.userName}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                        rec.status === 'banned'
                          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {rec.status === 'banned' ? (
                        <Ban className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      <span>
                        {rec.status === 'banned'
                          ? 'Permanent Ban'
                          : `Restricted · ${rec.durationLabel}`}
                      </span>
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                    {rec.expiresAt !== null
                      ? `Expires: ${new Date(rec.expiresAt).toLocaleString()}`
                      : 'Duration: Indefinite'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Change restriction for ${rec.userName}`}
                    value={
                      MODERATION_DURATIONS.find(
                        (d) => d.label === rec.durationLabel
                      )?.id || 'indef'
                    }
                    onChange={(e) =>
                      applyModerationToUser(
                        rec.userId,
                        rec.userName,
                        e.target.value
                      )
                    }
                    className="rounded-md border border-black/[0.06] bg-[#F4F3EF] px-2.5 py-1.5 text-xs text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
                  >
                    {MODERATION_DURATIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => removeModerationFromUser(rec.userId)}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-all hover:bg-emerald-500/15 active:scale-[0.97] cursor-pointer dark:text-emerald-400"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Unrestrict</span>
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                No restricted or banned users
              </p>
            </div>
          )}
        </section>
      )}

      {/* Tab 4: Banned Words Filter */}
      {activeTab === 'words' && (
        <section className="mt-5 max-w-2xl border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
          <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
            Restricted Words &amp; Phrases
          </h2>

          <form onSubmit={handleAddBannedWord} className="mt-3.5 flex items-center gap-2">
            <input
              type="text"
              value={newWordInput}
              onChange={(e) => setNewWordInput(e.target.value)}
              placeholder="Add restricted word or phrase..."
              className="flex-1 rounded-md border border-black/[0.06] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:placeholder-[#B2B7C0]"
            />
            <button
              type="submit"
              disabled={!newWordInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#141517] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] disabled:opacity-45 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Word</span>
            </button>
          </form>

          <div className="mt-4 flex flex-wrap gap-2">
            {bannedWords.length > 0 ? (
              bannedWords.map((word) => (
                <span
                  key={word}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 font-mono text-xs font-medium text-rose-700 dark:text-rose-400"
                >
                  <span>{word}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBannedWord(word)}
                    aria-label={`Remove ${word}`}
                    className="rounded p-0.5 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))
            ) : (
              <p className="text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                No restricted words configured.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Tab 5: Bugs & Feedback */}
      {activeTab === 'feedback' && (
        <section className="mt-5 divide-y divide-white/[0.08]">
          {feedbackReports.length > 0 ? (
            feedbackReports.map((report) => (
              <div
                key={report.id}
                className="flex flex-wrap items-start justify-between gap-4 py-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        report.type === 'bug'
                          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                          : 'bg-[#3B82F6]/10 text-[#3B82F6]'
                      }`}
                    >
                      {report.type === 'bug' ? 'Bug Report' : 'Feedback'}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        report.status === 'resolved'
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {report.status === 'resolved' ? 'Resolved' : 'Open'}
                    </span>
                    <span className="text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                      by {report.authorName}
                      {report.authorEmail ? ` (${report.authorEmail})` : ''} ·{' '}
                      {report.timestamp}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                    {report.title}
                  </h3>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                    {report.description}
                  </p>
                  {report.imageUrls.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {report.imageUrls.map((url, idx) => (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group relative h-20 w-28 overflow-hidden rounded-lg border border-black/[0.06] bg-[#F4F3EF] transition-transform hover:scale-[1.02] dark:border-[#222326] dark:bg-[#17181B]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={url}
                            alt={`${report.title} screenshot ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleFeedbackStatus(report.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                      report.status === 'resolved'
                        ? 'border-black/[0.06] bg-[#FFFFFF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#B2B7C0]'
                        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {report.status === 'resolved' ? 'Reopen' : 'Mark Resolved'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteFeedbackReport(report.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-all hover:bg-rose-500/15 active:scale-[0.97] cursor-pointer dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                No bug reports or feedback yet
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
