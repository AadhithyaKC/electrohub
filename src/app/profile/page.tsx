'use client';

import { Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { APPLE_SPRING, TAP_FEEDBACK } from '@/lib/motion';
import {
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  BookmarkMinus,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Edit3,
  Flame,
  GraduationCap,
  Mail,
  MessageSquare,
  Settings,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';

const ReflectiveCard = dynamic(() => import('@/components/ReflectiveCard'), {
  ssr: false,
  loading: () => (
    <div className="mx-auto h-[460px] w-full max-w-[360px] animate-pulse rounded-[22px] border border-white/[0.08] bg-white/[0.03]" />
  ),
});

const ProfileInsightsCharts = dynamic(
  () => import('@/components/ProfileInsightsCharts'),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[auto_minmax(0,1fr)]">
        <div className="h-48 w-full animate-pulse rounded-xl bg-[#FFFFFF] xl:w-[340px] dark:bg-[#101113]" />
        <div className="h-48 w-full animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
      </div>
    ),
  }
);
import { useAuth } from '@/context/AuthContext';
import {
  SCORE_WEIGHTS,
  MAX_ROLL_NUMBER_LENGTH,
  type ActivityHeatmapDay,
  type ClubEvent,
  type FacultyMember,
  type Post,
  type PostCategory,
  type StudentProfile,
  type TechDomain,
  calculateContributionScore,
  computeInitials,
  formatRollNumber,
} from '@/data/mockData';
import { compressAvatarFile } from '@/lib/imageCompress';
import { formatRelativeTimestamp } from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';

const YEAR_OPTIONS = ['1st Year', '2nd Year', '3rd Year', '4th Year'] as const;
const DEPARTMENT_OPTIONS = ['ECE'] as const;

function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

function parseYearAndDepartment(yearLabel: string): {
  year: string;
  department: string;
} {
  const parts = yearLabel
    .split('·')
    .map((p) => p.trim())
    .filter(Boolean);
  const yearMatch =
    YEAR_OPTIONS.find((y) => parts.some((p) => p.startsWith(y))) ?? '';
  const deptMatch =
    DEPARTMENT_OPTIONS.find((d) => parts.includes(d)) ?? '';
  return { year: yearMatch, department: deptMatch };
}

const ROLE_CARD_THEMES = {
  member: {
    label: 'Member',
    tint: '#d4d4d8',
    statusColor: '#e4e4e7',
  },
  admin: {
    label: 'Admin',
    tint: '#d8c28c',
    statusColor: '#fbbf24',
  },
  head_admin: {
    label: 'Head Admin',
    tint: '#d99aa7',
    statusColor: '#fb7185',
  },
} as const;

type ProfileRole = keyof typeof ROLE_CARD_THEMES;

type ActivityTab = 'posts' | 'saved' | 'events' | 'faculty' | 'connections';

interface ConnectionItem {
  requestId: string;
  peerId: string;
  name: string;
  initials: string;
  avatarUrl?: string;
  avatarColor: string;
  rollNumber: string;
  year: string;
  status: 'pending' | 'accepted' | 'declined';
  direction: 'incoming' | 'outgoing';
}

const EMPTY_PROFILE: StudentProfile = {
  displayName: 'Member',
  initials: 'EH',
  rollNumber: '',
  year: '',
  tracks: [],
  bio: '',
  githubUrl: '',
  linkedinUrl: '',
};

function buildUserHeatmap(activityDates: string[]): ActivityHeatmapDay[] {
  const countsByDay = new Map<string, number>();
  activityDates.forEach((iso) => {
    const dayKey = new Date(iso).toISOString().slice(0, 10);
    countsByDay.set(dayKey, (countsByDay.get(dayKey) ?? 0) + 1);
  });

  const now = new Date();
  const endUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const dayMs = 24 * 60 * 60 * 1000;
  const days: ActivityHeatmapDay[] = [];

  for (let i = 111; i >= 0; i--) {
    const iso = new Date(endUtc - i * dayMs).toISOString().slice(0, 10);
    const count = countsByDay.get(iso) ?? 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
    days.push({ date: iso, count, level });
  }
  return days;
}

function buildWeeklyVelocity(postDates: string[], commentDates: string[]) {
  const now = new Date();
  const endUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const dayMs = 24 * 60 * 60 * 1000;
  const weeks: { label: string; posts: number; replies: number }[] = [];

  for (let w = 7; w >= 0; w--) {
    const startMs = endUtc - (w * 7 + 6) * dayMs;
    const stopMs = endUtc - w * 7 * dayMs + dayMs - 1;
    const labelDate = new Date(endUtc - w * 7 * dayMs);
    const label = `${labelDate.getUTCDate()}`;

    const postsCount = postDates.filter((d) => {
      const t = new Date(d).getTime();
      return t >= startMs && t <= stopMs;
    }).length;
    const repliesCount = commentDates.filter((d) => {
      const t = new Date(d).getTime();
      return t >= startMs && t <= stopMs;
    }).length;

    weeks.push({ label, posts: postsCount, replies: repliesCount });
  }
  return weeks;
}

function ProfileContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading, refreshProfile } = useAuth();

  const requestedId = searchParams.get('id');
  const targetUserId = requestedId || user?.id || null;
  const isOwnProfile = Boolean(user && targetUserId === user.id);
  const userId = user?.id ?? null;
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const [profile, setProfile] = useState<StudentProfile>(EMPTY_PROFILE);
  const [profileRole, setProfileRole] = useState<ProfileRole>('member');
  const [myPosts, setMyPosts] = useState<Post[]>([]);
  const [savedPosts, setSavedPosts] = useState<
    Array<{ id: string; title: string; category: string; timestamp: string }>
  >([]);
  const [myEvents, setMyEvents] = useState<ClubEvent[]>([]);
  const [myFaculty, setMyFaculty] = useState<FacultyMember[]>([]);
  const [postDates, setPostDates] = useState<string[]>([]);
  const [commentDates, setCommentDates] = useState<string[]>([]);
  const [friendsCount, setFriendsCount] = useState(0);
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [connectionBusyId, setConnectionBusyId] = useState<string | null>(null);
  const activityLogRef = useRef<HTMLDivElement | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  const [draftProfile, setDraftProfile] = useState<StudentProfile>(EMPTY_PROFILE);
  const [isEditing, setIsEditing] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [activeTab, setActiveTab] = useState<ActivityTab>('posts');
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [avatarCompressing, setAvatarCompressing] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [draftYear, setDraftYear] = useState('');
  const [draftDepartment, setDraftDepartment] = useState('');

  useEffect(() => {
    if (!isLoading && !targetUserId) {
      router.replace('/login?redirect=/profile');
    }
  }, [isLoading, targetUserId, router]);

  useEffect(() => {
    if (!targetUserId) return;
    let active = true;

    const fetchProfileData = async () => {
      setLoadingProfile(true);
      const supabase = createClient();
      const [
        profRes,
        postsRes,
        commentsRes,
        eventsRegRes,
        facultyInqRes,
        friendsCountRes,
      ] = await Promise.all([
        supabase
          .from('profiles')
          .select(
            'display_name, initials, avatar_url, roll_number, year_label, tracks, bio, github_url, linkedin_url, role'
          )
          .eq('id', targetUserId)
          .maybeSingle(),
        supabase
          .from('posts')
          .select(
            'id, title, content, category, tags, upvotes_count, comments_count, created_at'
          )
          .eq('author_id', targetUserId)
          .order('created_at', { ascending: false }),
        supabase
          .from('comments')
          .select('id, created_at')
          .eq('author_id', targetUserId),
        supabase
          .from('event_registrations')
          .select(
            'event:events(id, title, type, date_label, time_label, venue, registration_deadline_label, team_size_limit, total_spots, description, tags, status)'
          )
          .eq('user_id', targetUserId),
        isOwnProfile
          ? supabase
              .from('faculty_inquiries')
              .select(
                'faculty:faculty(id, name, title, department, initials, avatar_color, primary_domains, expertise_tags, keywords, lab_location, office_hours, email, equipment_available, bio)'
              )
              .eq('user_id', targetUserId)
          : Promise.resolve({ data: [], error: null }),
        isOwnProfile
          ? supabase
              .from('friend_requests')
              .select(
                'id, sender_id, receiver_id, status, sender:profiles!friend_requests_sender_id_fkey(id, display_name, initials, avatar_url, avatar_color, roll_number, year_label), receiver:profiles!friend_requests_receiver_id_fkey(id, display_name, initials, avatar_url, avatar_color, roll_number, year_label)'
              )
              .or(`sender_id.eq.${targetUserId},receiver_id.eq.${targetUserId}`)
              .neq('status', 'declined')
              .order('created_at', { ascending: false })
          : supabase
              .from('friend_requests')
              .select('id', { count: 'exact', head: true })
              .or(`sender_id.eq.${targetUserId},receiver_id.eq.${targetUserId}`),
      ]);

      if (!active) return;

      const currentUser = userRef.current;
      let resolvedProfile: StudentProfile;
      if (profRes.data) {
        resolvedProfile = {
          displayName: profRes.data.display_name,
          initials: profRes.data.initials,
          avatarUrl: profRes.data.avatar_url ?? undefined,
          rollNumber: formatRollNumber(profRes.data.roll_number ?? ''),
          year: profRes.data.year_label,
          tracks: (profRes.data.tracks ?? []) as TechDomain[],
          bio: profRes.data.bio ?? '',
          githubUrl: profRes.data.github_url ?? '',
          linkedinUrl: profRes.data.linkedin_url ?? '',
        };
        const rawRole = profRes.data.role;
        setProfileRole(
          rawRole === 'head_admin' || rawRole === 'admin' ? rawRole : 'member'
        );
      } else if (isOwnProfile && currentUser) {
        resolvedProfile = {
          displayName: currentUser.name,
          initials: currentUser.initials,
          avatarUrl: currentUser.avatarUrl,
          rollNumber: currentUser.rollNumber,
          year: currentUser.year,
          tracks: [],
          bio: '',
          githubUrl: '',
          linkedinUrl: '',
        };
        await supabase.from('profiles').upsert(
          {
            id: currentUser.id,
            email: currentUser.email,
            display_name: currentUser.name,
            initials: currentUser.initials,
            roll_number: currentUser.rollNumber || null,
            year_label: currentUser.year || '',
          },
          { onConflict: 'id' }
        );
      } else {
        resolvedProfile = EMPTY_PROFILE;
      }

      setProfile(resolvedProfile);
      setDraftProfile(resolvedProfile);
      const parsed = parseYearAndDepartment(resolvedProfile.year);
      setDraftYear(parsed.year);
      setDraftDepartment(parsed.department);

      const rawPosts = postsRes.data ?? [];
      const mappedPosts: Post[] = rawPosts.map((p) => ({
        id: p.id,
        authorId: targetUserId,
        title: p.title,
        content: p.content,
        category: p.category as PostCategory,
        authorName: resolvedProfile.displayName,
        authorRole: resolvedProfile.year,
        authorInitials: resolvedProfile.initials,
        avatarColor: 'bg-[#0284C7] text-white',
        authorAvatarUrl: resolvedProfile.avatarUrl,
        timestamp: formatRelativeTimestamp(p.created_at),
        upvotes: p.upvotes_count ?? 0,
        tags: p.tags ?? [],
        isMine: isOwnProfile,
        comments: Array.from({ length: p.comments_count ?? 0 }, (_, idx) => ({
          id: `${p.id}-c-${idx}`,
          authorName: '',
          authorRole: '',
          authorInitials: '',
          avatarColor: '',
          timestamp: '',
          content: '',
        })),
      }));
      setMyPosts(mappedPosts);
      setPostDates(rawPosts.map((p) => p.created_at));
      setCommentDates((commentsRes.data ?? []).map((c) => c.created_at));

      try {
        const rawSaved = localStorage.getItem(
          `electrohub_saved_posts_v1_${targetUserId}`
        );
        const parsedSaved = rawSaved ? JSON.parse(rawSaved) : [];
        const savedIds: string[] = Array.isArray(parsedSaved)
          ? parsedSaved
          : parsedSaved && typeof parsedSaved === 'object'
          ? Object.keys(parsedSaved)
          : [];
        if (savedIds.length > 0) {
          const { data: savedRows } = await supabase
            .from('posts')
            .select('id, title, category, created_at')
            .in('id', savedIds)
            .order('created_at', { ascending: false });
          if (savedRows) {
            setSavedPosts(
              savedRows.map((row) => ({
                id: row.id,
                title: row.title,
                category: row.category,
                timestamp: formatRelativeTimestamp(row.created_at),
              }))
            );
          }
        } else {
          setSavedPosts([]);
        }
      } catch {
        setSavedPosts([]);
      }

      const mappedEvents: ClubEvent[] = [];
      (eventsRegRes.data ?? []).forEach((row) => {
        const ev = Array.isArray(row.event) ? row.event[0] : row.event;
        if (!ev) return;
        mappedEvents.push({
          id: ev.id,
          title: ev.title,
          type: ev.type,
          date: ev.date_label,
          time: ev.time_label,
          venue: ev.venue,
          registrationDeadline: ev.registration_deadline_label,
          daysLeft: 14,
          teamSizeLimit: ev.team_size_limit,
          spotsLeft: ev.total_spots,
          totalSpots: ev.total_spots,
          description: ev.description,
          tags: ev.tags ?? [],
          status: ev.status,
        });
      });
      setMyEvents(mappedEvents);

      const mappedFaculty: FacultyMember[] = [];
      (facultyInqRes.data ?? []).forEach((row) => {
        const fac = Array.isArray(row.faculty) ? row.faculty[0] : row.faculty;
        if (!fac) return;
        mappedFaculty.push({
          id: fac.id,
          name: fac.name,
          title: fac.title,
          department: fac.department,
          initials: fac.initials,
          avatarColor: fac.avatar_color,
          primaryDomains: (fac.primary_domains ?? []) as TechDomain[],
          expertiseTags: fac.expertise_tags ?? [],
          keywords: fac.keywords ?? [],
          labLocation: fac.lab_location,
          officeHours: fac.office_hours,
          email: fac.email,
          equipmentAvailable: fac.equipment_available ?? [],
          bio: fac.bio,
        });
      });
      setMyFaculty(mappedFaculty);
      if (isOwnProfile && 'data' in friendsCountRes && Array.isArray(friendsCountRes.data)) {
        type ProfileJoin = {
          id: string;
          display_name: string;
          initials: string;
          avatar_url: string | null;
          avatar_color: string;
          roll_number: string | null;
          year_label: string;
        };
        const mappedConnections: ConnectionItem[] = [];
        for (const row of friendsCountRes.data as Array<{
          id: string;
          sender_id: string;
          receiver_id: string;
          status: 'pending' | 'accepted' | 'declined';
          sender: ProfileJoin | ProfileJoin[] | null;
          receiver: ProfileJoin | ProfileJoin[] | null;
        }>) {
          const isIncoming = row.receiver_id === targetUserId;
          const peerRaw = isIncoming ? row.sender : row.receiver;
          const peer = Array.isArray(peerRaw) ? peerRaw[0] : peerRaw;
          if (!peer) continue;
          mappedConnections.push({
            requestId: row.id,
            peerId: peer.id,
            name: peer.display_name,
            initials: peer.initials,
            avatarUrl: peer.avatar_url ?? undefined,
            avatarColor: peer.avatar_color,
            rollNumber: formatRollNumber(peer.roll_number ?? ''),
            year: peer.year_label,
            status: row.status,
            direction: isIncoming ? 'incoming' : 'outgoing',
          });
        }
        setConnections(mappedConnections);
        setFriendsCount(mappedConnections.length);
      } else {
        setConnections([]);
        setFriendsCount(friendsCountRes.count ?? 0);
      }
      setLoadingProfile(false);
    };

    void fetchProfileData();
    return () => {
      active = false;
    };
  }, [targetUserId, isOwnProfile, userId]);

  const handleAcceptConnection = async (requestId: string) => {
    if (!isOwnProfile || connectionBusyId) return;
    setConnectionBusyId(requestId);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('friend_requests')
        .update({ status: 'accepted' })
        .eq('id', requestId);
      if (!error) {
        setConnections((prev) =>
          prev.map((c) =>
            c.requestId === requestId ? { ...c, status: 'accepted' } : c
          )
        );
      }
    } finally {
      setConnectionBusyId(null);
    }
  };

  const handleRemoveConnection = async (requestId: string) => {
    if (!isOwnProfile || connectionBusyId) return;
    setConnectionBusyId(requestId);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('friend_requests')
        .delete()
        .eq('id', requestId);
      if (!error) {
        setConnections((prev) => {
          const next = prev.filter((c) => c.requestId !== requestId);
          setFriendsCount(next.length);
          return next;
        });
      }
    } finally {
      setConnectionBusyId(null);
    }
  };

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/') || !user) return;
    setProfileError('');
    setAvatarCompressing(true);
    try {
      const { blob, previewUrl } = await compressAvatarFile(file);
      const ext = blob.type === 'image/jpeg' ? 'jpg' : 'webp';
      const storagePath = `avatars/${user.id}/avatar.${ext}`;
      const supabase = createClient();

      const { error: uploadError } = await supabase.storage
        .from('post-images')
        .upload(storagePath, blob, {
          contentType: blob.type || 'image/webp',
          upsert: true,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const { data: urlData } = supabase.storage
        .from('post-images')
        .getPublicUrl(storagePath);
      const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (updateError) {
        throw new Error(updateError.message);
      }

      URL.revokeObjectURL(previewUrl);
      setProfile((prev) => ({ ...prev, avatarUrl: publicUrl }));
      setDraftProfile((prev) => ({ ...prev, avatarUrl: publicUrl }));
      await refreshProfile();
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2200);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Could not upload profile photo.'
      );
    } finally {
      setAvatarCompressing(false);
      e.target.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user) return;
    const supabase = createClient();
    await supabase.storage
      .from('post-images')
      .remove([
        `avatars/${user.id}/avatar.webp`,
        `avatars/${user.id}/avatar.jpg`,
      ]);
    await supabase
      .from('profiles')
      .update({ avatar_url: null })
      .eq('id', user.id);

    setProfile((prev) => ({ ...prev, avatarUrl: undefined }));
    setDraftProfile((prev) => ({ ...prev, avatarUrl: undefined }));
    await refreshProfile();
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || savingProfile) return;

    const cleanedName = draftProfile.displayName.trim() || user.name || 'Member';
    const nextInitials = computeInitials(cleanedName);
    const cleanedRoll = formatRollNumber(draftProfile.rollNumber);
    const cleanedYear = [draftYear, draftDepartment].filter(Boolean).join(' · ');
    const primaryTrack = draftProfile.tracks[0] ?? '';

    const normalizedGithub = normalizeExternalUrl(draftProfile.githubUrl);
    const normalizedLinkedin = normalizeExternalUrl(draftProfile.linkedinUrl);

    setProfileError('');
    setSavingProfile(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('profiles')
        .update({
          display_name: cleanedName,
          initials: nextInitials,
          roll_number: cleanedRoll || null,
          year_label: cleanedYear,
          primary_track: primaryTrack,
          tracks: draftProfile.tracks,
          bio: draftProfile.bio.trim(),
          github_url: normalizedGithub,
          linkedin_url: normalizedLinkedin,
        })
        .eq('id', user.id)
        .select('id')
        .maybeSingle();

      if (error || !data) {
        setProfileError(error?.message || 'Could not save profile changes.');
        return;
      }

      const nextProfile: StudentProfile = {
        ...draftProfile,
        displayName: cleanedName,
        initials: nextInitials,
        rollNumber: cleanedRoll,
        year: cleanedYear,
        githubUrl: normalizedGithub,
        linkedinUrl: normalizedLinkedin,
      };
      setProfile(nextProfile);
      setDraftProfile(nextProfile);
      await refreshProfile();
      setIsEditing(false);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2200);
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleDraftTrack = undefined;
  void toggleDraftTrack;

  const handleUnsaveFaculty = async (facultyId: string) => {
    if (!user || !isOwnProfile) return;
    const snapshot = myFaculty;
    setMyFaculty((prev) => prev.filter((f) => f.id !== facultyId));
    const supabase = createClient();
    const { error } = await supabase
      .from('faculty_inquiries')
      .delete()
      .eq('user_id', user.id)
      .eq('faculty_id', facultyId);
    if (error) {
      setMyFaculty(snapshot);
    }
  };

  // Live formula-driven contribution metrics
  const metrics = useMemo(() => {
    const upvotesReceived = myPosts.reduce((sum, p) => sum + p.upvotes, 0);
    const score = calculateContributionScore({
      postsCreated: myPosts.length,
      helpfulReplies: commentDates.length,
      upvotesReceived,
      eventsAttended: myEvents.length,
    });
    return {
      postsCount: myPosts.length,
      helpfulReplies: commentDates.length,
      upvotesReceived,
      eventsCount: myEvents.length,
      score,
    };
  }, [myPosts, commentDates.length, myEvents.length]);

  const heatmapDays = useMemo(
    () => buildUserHeatmap([...postDates, ...commentDates]),
    [postDates, commentDates]
  );

  const totalHeatmapActions = useMemo(
    () => heatmapDays.reduce((sum, d) => sum + d.count, 0),
    [heatmapDays]
  );

  const streakStats = useMemo(() => {
    let best = 0;
    let running = 0;
    heatmapDays.forEach((day) => {
      if (day.count > 0) {
        running += 1;
        if (running > best) best = running;
      } else {
        running = 0;
      }
    });
    let current = 0;
    for (let i = heatmapDays.length - 1; i >= 0; i--) {
      if (heatmapDays[i].count > 0) current += 1;
      else if (i < heatmapDays.length - 1) break;
    }
    return { current, best };
  }, [heatmapDays]);

  const weeklyVelocity = useMemo(
    () => buildWeeklyVelocity(postDates, commentDates),
    [postDates, commentDates]
  );

  const maxWeeklyTotal = useMemo(
    () => Math.max(...weeklyVelocity.map((w) => w.posts + w.replies), 1),
    [weeklyVelocity]
  );

  if (!targetUserId || loadingProfile) {
    return (
      <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
        <div className="h-8 w-48 animate-pulse rounded bg-[#E6E4DD] dark:bg-[#222326]" />
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className="h-72 animate-pulse rounded-xl bg-[#FFFFFF]/80 dark:bg-[#101113]/80" />
          <div className="h-72 animate-pulse rounded-xl bg-[#FFFFFF]/80 dark:bg-[#101113]/80" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      {/* Centered Header */}
      <div className="border-b border-white/[0.08] pb-6 text-center">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAF9F6]">
          Profile &amp; Insights
        </h1>

        <div className="mt-3 flex items-center justify-center gap-3">
          {savedBanner && (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              <span>Saved</span>
            </div>
          )}
          {isOwnProfile && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B2B7C0] transition-colors hover:text-[#FAF9F6]"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </Link>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left: Reflective ID Card */}
        <div className="space-y-4">
          <section className="pb-2">
            {(() => {
              const roleTheme = ROLE_CARD_THEMES[profileRole];
              return (
                <form onSubmit={handleSaveProfile}>
                  <ReflectiveCard
                    theme="dark"
                    tint={roleTheme.tint}
                    metalness={0.9}
                    roughness={0.32}
                    glare={0.45}
                    enableTilt={!isEditing}
                    statusColor={roleTheme.statusColor}
                    width={360}
                    height={isEditing ? 540 : 470}
                    radius={22}
                    className="mx-auto w-full max-w-[360px]"
                  >
                    <div className="reflective-card__header">
                      <span className="reflective-card__badge">
                        <BadgeCheck className="h-4 w-4 text-[#FAF9F6]" />
                        <span>Verified</span>
                      </span>
                      <span className="reflective-card__status">
                        <span className="reflective-card__dot" />
                        <span>{roleTheme.label}</span>
                      </span>
                    </div>

                    {/* Center PFP Square + Bio under PFP */}
                    <div className="my-auto flex flex-col items-center justify-center text-center">
                      <div className="relative">
                        {profile.avatarUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={profile.avatarUrl}
                            alt={profile.displayName}
                            className="h-20 w-20 rounded-xl border border-white/20 object-cover shadow-lg"
                          />
                        ) : (
                          <span className="flex h-20 w-20 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-xl font-semibold tracking-tight text-[#FAF9F6] shadow-inner backdrop-blur-sm">
                            {profile.initials}
                          </span>
                        )}
                        {isOwnProfile && (
                          <>
                            <button
                              type="button"
                              disabled={avatarCompressing}
                              onClick={() => {
                                avatarInputRef.current?.click();
                              }}
                              title="Upload profile picture"
                              aria-label="Upload profile picture"
                              className="absolute -right-2 -bottom-2 flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#141517]/90 text-[#FAF9F6] shadow-md transition-all hover:bg-[#222326] active:scale-95 cursor-pointer"
                            >
                              <Camera className="h-3.5 w-3.5" />
                            </button>
                            <input
                              ref={avatarInputRef}
                              type="file"
                              accept="image/*"
                              onChange={handleAvatarUpload}
                              className="hidden"
                            />
                          </>
                        )}
                      </div>

                      {!isEditing ? (
                        <p className="mt-3 line-clamp-3 max-w-[280px] text-xs leading-relaxed text-[#E4E4E7]/85">
                          {profile.bio ||
                            (isOwnProfile
                              ? 'Add your bio using Edit Profile.'
                              : 'No bio added yet.')}
                        </p>
                      ) : (
                        <textarea
                          rows={2}
                          value={draftProfile.bio}
                          placeholder="Short bio..."
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            setDraftProfile({
                              ...draftProfile,
                              bio: e.target.value,
                            })
                          }
                          className="mt-3 w-full max-w-[290px] rounded-md border border-white/20 bg-black/45 px-2.5 py-1.5 text-center text-xs text-[#FAF9F6] placeholder-zinc-400 focus:border-white/50 focus:outline-none"
                        />
                      )}
                    </div>

                    <div className="reflective-card__identity">
                      {!isEditing ? (
                        <>
                          <h2 className="reflective-card__name">
                            {profile.displayName}
                          </h2>
                          <p className="reflective-card__role">
                            {profile.year || 'ECE Member'}
                          </p>
                        </>
                      ) : (
                        <div
                          className="space-y-2"
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            required
                            value={draftProfile.displayName}
                            placeholder="Display Name"
                            onChange={(e) =>
                              setDraftProfile({
                                ...draftProfile,
                                displayName: e.target.value,
                              })
                            }
                            className="w-full rounded-md border border-white/20 bg-black/45 px-2.5 py-1 text-base font-medium text-[#FAF9F6] focus:border-white/50 focus:outline-none"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              aria-label="Year"
                              value={draftYear}
                              onChange={(e) => setDraftYear(e.target.value)}
                              className="w-full rounded-md border border-white/20 bg-black/55 px-2 py-1 text-xs text-[#FAF9F6] focus:border-white/50 focus:outline-none [color-scheme:dark]"
                            >
                              <option value="">Year</option>
                              {YEAR_OPTIONS.map((yr) => (
                                <option key={yr} value={yr}>
                                  {yr}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Department"
                              value={draftDepartment}
                              onChange={(e) =>
                                setDraftDepartment(e.target.value)
                              }
                              className="w-full rounded-md border border-white/20 bg-black/55 px-2 py-1 text-xs text-[#FAF9F6] focus:border-white/50 focus:outline-none [color-scheme:dark]"
                            >
                              <option value="">Dept</option>
                              {DEPARTMENT_OPTIONS.map((dept) => (
                                <option key={dept} value={dept}>
                                  {dept}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="reflective-card__footer">
                      <div className="reflective-card__id">
                        <span className="reflective-card__label">ID number</span>
                        {!isEditing ? (
                          <span className="reflective-card__value">
                            {profile.rollNumber || 'Not set'}
                          </span>
                        ) : (
                          <input
                            type="text"
                            maxLength={MAX_ROLL_NUMBER_LENGTH}
                            value={draftProfile.rollNumber}
                            placeholder="25EC001"
                            onPointerDown={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setDraftProfile({
                                ...draftProfile,
                                rollNumber: formatRollNumber(e.target.value),
                              })
                            }
                            className="w-32 rounded-md border border-white/20 bg-black/45 px-2 py-1 font-mono text-xs uppercase text-[#FAF9F6] focus:border-white/50 focus:outline-none"
                          />
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        {/* Connections & Posts icon-only stats aligned above GitHub & LinkedIn */}
                        <div className="flex items-center gap-2 text-xs font-mono text-[#E4E4E7]/90">
                          {isOwnProfile ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('connections');
                                activityLogRef.current?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'start',
                                });
                              }}
                              title="View connections"
                              aria-label={`${friendsCount} connections — click to view`}
                              className="inline-flex w-11 items-center justify-center gap-1 rounded py-0.5 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              <Users className="h-3.5 w-3.5 text-[#3B82F6]" />
                              <span className="tabular-nums">{friendsCount}</span>
                            </button>
                          ) : (
                            <span
                              title="Connections"
                              aria-label={`${friendsCount} connections`}
                              className="inline-flex w-11 items-center justify-center gap-1"
                            >
                              <Users className="h-3.5 w-3.5 text-[#3B82F6]" />
                              <span className="tabular-nums">{friendsCount}</span>
                            </span>
                          )}
                          <span
                            title="Posts"
                            aria-label={`${myPosts.length} posts`}
                            className="inline-flex w-11 items-center justify-center gap-1"
                          >
                            <MessageSquare className="h-3.5 w-3.5 text-[#3B82F6]" />
                            <span className="tabular-nums">
                              {myPosts.length}
                            </span>
                          </span>
                        </div>

                        {!isEditing ? (
                          <div className="flex items-center gap-2">
                            {profile.githubUrl && (
                              <a
                                href={normalizeExternalUrl(profile.githubUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="GitHub profile"
                                title="GitHub"
                                className="reflective-card__tile transition-colors hover:text-white"
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                >
                                  <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.91c.58.11.79-.25.79-.56v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.17 1.18a11.02 11.02 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.77.11 3.06.74.8 1.19 1.83 1.19 3.08 0 4.41-2.7 5.38-5.27 5.67.41.36.78 1.07.78 2.15v3.19c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                                </svg>
                              </a>
                            )}
                            {profile.linkedinUrl && (
                              <a
                                href={normalizeExternalUrl(profile.linkedinUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="LinkedIn profile"
                                title="LinkedIn"
                                className="reflective-card__tile transition-colors hover:text-white"
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                >
                                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
                                </svg>
                              </a>
                            )}
                          </div>
                        ) : (
                          <div
                            className="flex flex-col gap-1.5"
                            onPointerDown={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              inputMode="url"
                              placeholder="GitHub URL"
                              value={draftProfile.githubUrl}
                              onChange={(e) =>
                                setDraftProfile({
                                  ...draftProfile,
                                  githubUrl: e.target.value,
                                })
                              }
                              className="w-36 rounded-md border border-white/20 bg-black/45 px-2 py-1 font-mono text-[11px] text-[#FAF9F6] placeholder-zinc-400 focus:border-white/50 focus:outline-none"
                            />
                            <input
                              type="text"
                              inputMode="url"
                              placeholder="LinkedIn URL"
                              value={draftProfile.linkedinUrl}
                              onChange={(e) =>
                                setDraftProfile({
                                  ...draftProfile,
                                  linkedinUrl: e.target.value,
                                })
                              }
                              className="w-36 rounded-md border border-white/20 bg-black/45 px-2 py-1 font-mono text-[11px] text-[#FAF9F6] placeholder-zinc-400 focus:border-white/50 focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div
                        className="mt-3 flex items-center justify-end gap-2 border-t border-white/10 pt-2.5"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setIsEditing(false)}
                          className="rounded-md border border-white/15 bg-black/40 px-3 py-1 text-[11px] font-medium text-[#FAF9F6] hover:bg-white/10 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingProfile}
                          className="rounded-md bg-[#FAF9F6] px-3 py-1 text-[11px] font-semibold text-[#08090A] hover:bg-white disabled:opacity-60 cursor-pointer"
                        >
                          {savingProfile ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    )}
                  </ReflectiveCard>

                  {profileError && (
                    <p className="mx-auto mt-3 max-w-[360px] rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-400">
                      {profileError}
                    </p>
                  )}
                </form>
              );
            })()}

            {isOwnProfile && !isEditing && (
              <div className="mx-auto mt-4 flex max-w-[360px] flex-wrap items-center justify-between gap-2">
                {profile.avatarUrl ? (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remove photo</span>
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={() => {
                    setDraftProfile(profile);
                    const parsed = parseYearAndDepartment(profile.year);
                    setDraftYear(parsed.year);
                    setDraftDepartment(parsed.department);
                    setIsEditing(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-[#FAF9F6] transition-all hover:bg-white/[0.08] active:scale-[0.97] cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Profile</span>
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Right: Linear-Inspired Activity Insights + Itemized Tabs */}
        <div className="space-y-5">
          {/* 3 KPI Summary Metrics */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="border-l border-white/[0.08] pl-4 py-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                <button
                  type="button"
                  onClick={() => {
                    setFormulaOpen((prev) => !prev);
                  }}
                  aria-expanded={formulaOpen}
                  className="inline-flex items-center gap-1 text-[#6E7075] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]"
                >
                  <span>Contribution</span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 transition-transform ${
                      formulaOpen ? 'rotate-90 text-[#3B82F6]' : ''
                    }`}
                  />
                </button>
                <TrendingUp className="h-3.5 w-3.5 text-[#3B82F6]" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                {metrics.score}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                Live club score
              </p>

              {formulaOpen && (
                <div className="mt-3 space-y-1 border-t border-[#E6E4DD] pt-2.5 font-mono text-[11px] text-[#6E7075] dark:border-[#222326] dark:text-[#B2B7C0]">
                  <div className="flex justify-between">
                    <span>
                      {metrics.postsCount} posts × {SCORE_WEIGHTS.post}
                    </span>
                    <span className="tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                      {metrics.postsCount * SCORE_WEIGHTS.post}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      {metrics.helpfulReplies} replies × {SCORE_WEIGHTS.reply}
                    </span>
                    <span className="tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                      {metrics.helpfulReplies * SCORE_WEIGHTS.reply}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      {metrics.upvotesReceived} upvotes × {SCORE_WEIGHTS.upvote}
                    </span>
                    <span className="tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                      {metrics.upvotesReceived * SCORE_WEIGHTS.upvote}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      {metrics.eventsCount} events × {SCORE_WEIGHTS.event}
                    </span>
                    <span className="tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                      {metrics.eventsCount * SCORE_WEIGHTS.event}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="border-l border-white/[0.08] pl-4 py-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                <span>Active Streak</span>
                <Flame className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                {streakStats.current}d
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                Best: {streakStats.best}d
              </p>
            </div>

            <div className="border-l border-white/[0.08] pl-4 py-1">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                <span>Replies</span>
                <MessageSquare className="h-3.5 w-3.5 text-[#3B82F6]" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                {metrics.helpfulReplies}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                {metrics.upvotesReceived} upvotes
              </p>
            </div>
          </section>

          {/* Balanced Insights Row: Compact Activity Graph + Weekly Velocity */}
          <ProfileInsightsCharts
            totalHeatmapActions={totalHeatmapActions}
            heatmapDays={heatmapDays}
            weeklyVelocity={weeklyVelocity}
            maxWeeklyTotal={maxWeeklyTotal}
          />

          {/* Itemized Activity Tabs */}
          <section ref={activityLogRef} className="border-t border-white/[0.08] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E4DD] pb-3.5 dark:border-[#222326]">
              <h2 className="text-base font-semibold text-[#141517] dark:text-[#F7F8F8]">
                Activity Log
              </h2>
              <div className="flex flex-wrap gap-5" role="tablist">
                <motion.button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'posts'}
                  whileTap={TAP_FEEDBACK}
                  onClick={() => {
                    setActiveTab('posts');
                  }}
                  className={`relative inline-flex items-center gap-1.5 pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'posts'
                      ? 'text-[#FAF9F6]'
                      : 'text-[#B2B7C0] hover:text-[#FAF9F6]'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>My Posts ({myPosts.length})</span>
                  {activeTab === 'connections' && isOwnProfile && (
                connections.length > 0 ? (
                  <div className="space-y-2">
                    {connections.map((conn) => (
                      <div
                        key={conn.requestId}
                        className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] py-3 first:border-t-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Link
                            href={`/profile?id=${conn.peerId}`}
                            className="shrink-0 rounded-md transition-transform hover:scale-105"
                          >
                            {conn.avatarUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={conn.avatarUrl}
                                alt={conn.name}
                                className="h-9 w-9 rounded-md border border-[#222326] object-cover"
                              />
                            ) : (
                              <span
                                className={`flex h-9 w-9 items-center justify-center rounded-md bg-[#141517] text-xs font-semibold text-white ring-1 ring-white/10 ${conn.avatarColor}`}
                              >
                                {conn.initials}
                              </span>
                            )}
                          </Link>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/profile?id=${conn.peerId}`}
                                className="truncate text-sm font-semibold text-[#FAF9F6] hover:underline"
                              >
                                {conn.name}
                              </Link>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  conn.status === 'accepted'
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : conn.direction === 'incoming'
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-white/[0.08] text-[#B2B7C0]'
                                }`}
                              >
                                {conn.status === 'accepted'
                                  ? 'Connected'
                                  : conn.direction === 'incoming'
                                  ? 'Incoming Request'
                                  : 'Request Sent'}
                              </span>
                            </div>
                            <p className="truncate font-mono text-[11px] text-[#B2B7C0]">
                              {[conn.rollNumber, conn.year]
                                .filter(Boolean)
                                .join(' · ') || 'ECE Member'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {conn.status === 'pending' &&
                            conn.direction === 'incoming' && (
                              <button
                                type="button"
                                disabled={connectionBusyId === conn.requestId}
                                onClick={() =>
                                  void handleAcceptConnection(conn.requestId)
                                }
                                className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/30 disabled:opacity-50 cursor-pointer"
                              >
                                Accept
                              </button>
                            )}
                          <button
                            type="button"
                            disabled={connectionBusyId === conn.requestId}
                            onClick={() =>
                              void handleRemoveConnection(conn.requestId)
                            }
                            className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                          >
                            {conn.status === 'accepted'
                              ? 'Disconnect'
                              : conn.direction === 'incoming'
                              ? 'Decline'
                              : 'Cancel'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-[#B2B7C0]">
                    No connections yet. Click Connect on any member&apos;s post to reach out.
                  </p>
                )
              )}

              {activeTab === 'posts' && (
                    <motion.span
                      layoutId="profile-activity-tab"
                      transition={APPLE_SPRING}
                      className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#FAF9F6]"
                    />
                  )}
                </motion.button>
                <motion.button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'saved'}
                  whileTap={TAP_FEEDBACK}
                  onClick={() => {
                    setActiveTab('saved');
                  }}
                  className={`relative inline-flex items-center gap-1.5 pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'saved'
                      ? 'text-[#FAF9F6]'
                      : 'text-[#B2B7C0] hover:text-[#FAF9F6]'
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  <span>Saved Posts ({savedPosts.length})</span>
                  {activeTab === 'saved' && (
                    <motion.span
                      layoutId="profile-activity-tab"
                      transition={APPLE_SPRING}
                      className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#FAF9F6]"
                    />
                  )}
                </motion.button>
                <motion.button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'events'}
                  whileTap={TAP_FEEDBACK}
                  onClick={() => {
                    setActiveTab('events');
                  }}
                  className={`relative inline-flex items-center gap-1.5 pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'events'
                      ? 'text-[#FAF9F6]'
                      : 'text-[#B2B7C0] hover:text-[#FAF9F6]'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>Registered Events ({myEvents.length})</span>
                  {activeTab === 'events' && (
                    <motion.span
                      layoutId="profile-activity-tab"
                      transition={APPLE_SPRING}
                      className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#FAF9F6]"
                    />
                  )}
                </motion.button>
                <motion.button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'faculty'}
                  whileTap={TAP_FEEDBACK}
                  onClick={() => {
                    setActiveTab('faculty');
                  }}
                  className={`relative inline-flex items-center gap-1.5 pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'faculty'
                      ? 'text-[#FAF9F6]'
                      : 'text-[#B2B7C0] hover:text-[#FAF9F6]'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>Saved Faculties ({myFaculty.length})</span>
                  {activeTab === 'faculty' && (
                    <motion.span
                      layoutId="profile-activity-tab"
                      transition={APPLE_SPRING}
                      className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#FAF9F6]"
                    />
                  )}
                </motion.button>
                {isOwnProfile && (
                  <motion.button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'connections'}
                    whileTap={TAP_FEEDBACK}
                    onClick={() => {
                      setActiveTab('connections');
                    }}
                    className={`relative inline-flex items-center gap-1.5 pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      activeTab === 'connections'
                        ? 'text-[#FAF9F6]'
                        : 'text-[#B2B7C0] hover:text-[#FAF9F6]'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Connections ({connections.length})</span>
                    {activeTab === 'connections' && (
                      <motion.span
                        layoutId="profile-activity-tab"
                        transition={APPLE_SPRING}
                        className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#FAF9F6]"
                      />
                    )}
                  </motion.button>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {activeTab === 'connections' && isOwnProfile && (
                connections.length > 0 ? (
                  <div className="space-y-2">
                    {connections.map((conn) => (
                      <div
                        key={conn.requestId}
                        className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] py-3 first:border-t-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Link
                            href={`/profile?id=${conn.peerId}`}
                            className="shrink-0 rounded-md transition-transform hover:scale-105"
                          >
                            {conn.avatarUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={conn.avatarUrl}
                                alt={conn.name}
                                className="h-9 w-9 rounded-md border border-[#222326] object-cover"
                              />
                            ) : (
                              <span
                                className={`flex h-9 w-9 items-center justify-center rounded-md bg-[#141517] text-xs font-semibold text-white ring-1 ring-white/10 ${conn.avatarColor}`}
                              >
                                {conn.initials}
                              </span>
                            )}
                          </Link>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/profile?id=${conn.peerId}`}
                                className="truncate text-sm font-semibold text-[#FAF9F6] hover:underline"
                              >
                                {conn.name}
                              </Link>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  conn.status === 'accepted'
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : conn.direction === 'incoming'
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-white/[0.08] text-[#B2B7C0]'
                                }`}
                              >
                                {conn.status === 'accepted'
                                  ? 'Connected'
                                  : conn.direction === 'incoming'
                                  ? 'Incoming Request'
                                  : 'Request Sent'}
                              </span>
                            </div>
                            <p className="truncate font-mono text-[11px] text-[#B2B7C0]">
                              {[conn.rollNumber, conn.year]
                                .filter(Boolean)
                                .join(' · ') || 'ECE Member'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {conn.status === 'pending' &&
                            conn.direction === 'incoming' && (
                              <button
                                type="button"
                                disabled={connectionBusyId === conn.requestId}
                                onClick={() =>
                                  void handleAcceptConnection(conn.requestId)
                                }
                                className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/30 disabled:opacity-50 cursor-pointer"
                              >
                                Accept
                              </button>
                            )}
                          <button
                            type="button"
                            disabled={connectionBusyId === conn.requestId}
                            onClick={() =>
                              void handleRemoveConnection(conn.requestId)
                            }
                            className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-400 transition-colors hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                          >
                            {conn.status === 'accepted'
                              ? 'Disconnect'
                              : conn.direction === 'incoming'
                              ? 'Decline'
                              : 'Cancel'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-[#B2B7C0]">
                    No connections yet. Click Connect on any member&apos;s post to reach out.
                  </p>
                )
              )}

              {activeTab === 'posts' &&
                (myPosts.length > 0 ? (
                  myPosts.map((post) => (
                    <div
                      key={post.id}
                      className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] py-3 first:border-t-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] text-[#B2B7C0]">
                          <span className="font-medium text-[#60A5FA]">
                            {post.category}
                          </span>
                          <span>·</span>
                          <span>
                            {post.timestamp}
                          </span>
                        </div>
                        <p className="mt-1.5 truncate text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                          {post.title}
                        </p>
                      </div>
                      <Link
                        href="/"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#141517] hover:underline dark:text-[#F7F8F8]"
                      >
                        <span>View</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                    No posts yet.
                  </p>
                ))}

              {activeTab === 'saved' &&
                (savedPosts.length > 0 ? (
                  savedPosts.map((post) => (
                    <div
                      key={post.id}
                      className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] py-3 first:border-t-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] text-[#B2B7C0]">
                          <span className="font-medium text-[#60A5FA]">
                            {post.category}
                          </span>
                          <span>·</span>
                          <span>{post.timestamp}</span>
                        </div>
                        <p className="mt-1 truncate text-sm font-semibold text-[#FAF9F6]">
                          {post.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Link
                          href="/"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#FAF9F6] hover:underline"
                        >
                          <span>View</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                        {isOwnProfile && (
                          <button
                            type="button"
                            onClick={() => {
                              setSavedPosts((prev) =>
                                prev.filter((item) => item.id !== post.id)
                              );
                              try {
                                const key = `electrohub_saved_posts_v1_${targetUserId}`;
                                const raw = localStorage.getItem(key);
                                const parsed = raw ? JSON.parse(raw) : [];
                                const nextIds = (
                                  Array.isArray(parsed)
                                    ? parsed
                                    : parsed && typeof parsed === 'object'
                                    ? Object.keys(parsed)
                                    : []
                                ).filter((id: string) => id !== post.id);
                                localStorage.setItem(key, JSON.stringify(nextIds));
                              } catch {
                                // ignore storage errors
                              }
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-[#B2B7C0]">
                    No saved posts yet.
                  </p>
                ))}

              {activeTab === 'events' &&
                (myEvents.length > 0 ? (
                  myEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] p-3.5 dark:border-[#222326] dark:bg-[#17181B]"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                          {ev.title}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                          {ev.date} · {ev.venue}
                        </p>
                      </div>
                      <Link
                        href="/events"
                        className="inline-flex items-center gap-1 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#141517] hover:bg-[#FAF9F6] dark:border-[#222326] dark:bg-[#101113] dark:text-[#F7F8F8]"
                      >
                        <span>View Event</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                    No registered events yet.
                  </p>
                ))}

              {activeTab === 'faculty' &&
                (myFaculty.length > 0 ? (
                  myFaculty.map((fac) => (
                    <div
                      key={fac.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] p-3.5 dark:border-[#222326] dark:bg-[#17181B]"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                          {fac.name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                          {fac.labLocation} · {fac.officeHours}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <a
                          href={`mailto:${fac.email}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs font-medium text-[#141517] dark:border-[#222326] dark:bg-[#101113] dark:text-[#F7F8F8]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>Email</span>
                        </a>
                        {isOwnProfile && (
                          <button
                            type="button"
                            onClick={() => handleUnsaveFaculty(fac.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-500/20 cursor-pointer dark:text-rose-400"
                          >
                            <BookmarkMinus className="h-3.5 w-3.5" />
                            <span>Unsave</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                    No saved faculties yet.
                  </p>
                ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
          <div className="h-8 w-48 animate-pulse rounded bg-[#E6E4DD] dark:bg-[#222326]" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
