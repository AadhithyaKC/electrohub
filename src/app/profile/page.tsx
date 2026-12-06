'use client';

import { Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpRight,
  BarChart3,
  BookmarkMinus,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Edit3,
  ExternalLink,
  Flame,
  GraduationCap,
  Mail,
  MessageSquare,
  Settings,
  Trash2,
  TrendingUp,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  SCORE_WEIGHTS,
  type ActivityHeatmapDay,
  type ClubEvent,
  type FacultyMember,
  type Post,
  type PostCategory,
  type StudentProfile,
  type TechDomain,
  calculateContributionScore,
  computeInitials,
} from '@/data/mockData';
import { compressAvatarFile } from '@/lib/imageCompress';
import { formatRelativeTimestamp } from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';
import { playClick, playError, playSuccess, playTabSwitch } from '@/lib/sound';

const YEAR_OPTIONS = ['1st Year', '2nd Year', '3rd Year', '4th Year'] as const;
const DEPARTMENT_OPTIONS = ['ECE'] as const;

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

type ActivityTab = 'posts' | 'events' | 'faculty';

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

const HEATMAP_LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[#ECEAE3] dark:bg-[#17181B] border-[#E6E4DD] dark:border-[#222326]',
  1: 'bg-[#3B82F6]/20 dark:bg-[#3B82F6]/25 border-[#3B82F6]/25',
  2: 'bg-[#3B82F6]/45 dark:bg-[#3B82F6]/50 border-[#3B82F6]/40',
  3: 'bg-[#3B82F6]/70 dark:bg-[#3B82F6]/75 border-[#3B82F6]/60',
  4: 'bg-[#2563EB] dark:bg-[#60A5FA] border-[#2563EB] dark:border-[#60A5FA]',
};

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
  const [myPosts, setMyPosts] = useState<Post[]>([]);
  const [myEvents, setMyEvents] = useState<ClubEvent[]>([]);
  const [myFaculty, setMyFaculty] = useState<FacultyMember[]>([]);
  const [postDates, setPostDates] = useState<string[]>([]);
  const [commentDates, setCommentDates] = useState<string[]>([]);
  const [friendsCount, setFriendsCount] = useState(0);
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
            'display_name, initials, avatar_url, roll_number, year_label, tracks, bio, github_url, linkedin_url'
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
        supabase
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
          rollNumber: profRes.data.roll_number ?? '',
          year: profRes.data.year_label,
          tracks: (profRes.data.tracks ?? []) as TechDomain[],
          bio: profRes.data.bio ?? '',
          githubUrl: profRes.data.github_url ?? '',
          linkedinUrl: profRes.data.linkedin_url ?? '',
        };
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
      setFriendsCount(friendsCountRes.count ?? 0);
      setLoadingProfile(false);
    };

    void fetchProfileData();
    return () => {
      active = false;
    };
  }, [targetUserId, isOwnProfile, userId]);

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
      playSuccess();
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2200);
    } catch (err) {
      playError();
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
    playClick();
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
    const cleanedRoll = draftProfile.rollNumber.trim();
    const cleanedYear = [draftYear, draftDepartment].filter(Boolean).join(' · ');
    const primaryTrack = draftProfile.tracks[0] ?? '';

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
          github_url: draftProfile.githubUrl.trim(),
          linkedin_url: draftProfile.linkedinUrl.trim(),
        })
        .eq('id', user.id)
        .select('id')
        .maybeSingle();

      if (error || !data) {
        playError();
        setProfileError(error?.message || 'Could not save profile changes.');
        return;
      }

      const nextProfile: StudentProfile = {
        ...draftProfile,
        displayName: cleanedName,
        initials: nextInitials,
        rollNumber: cleanedRoll,
        year: cleanedYear,
      };
      setProfile(nextProfile);
      setDraftProfile(nextProfile);
      await refreshProfile();
      playSuccess();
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
    playClick();
    const snapshot = myFaculty;
    setMyFaculty((prev) => prev.filter((f) => f.id !== facultyId));
    const supabase = createClient();
    const { error } = await supabase
      .from('faculty_inquiries')
      .delete()
      .eq('user_id', user.id)
      .eq('faculty_id', facultyId);
    if (error) {
      playError();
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
      {/* Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E4DD] pb-5 dark:border-[#222326]">
        <div className="flex items-center gap-2.5">
          <User className="h-5 w-5 text-[#3B82F6]" />
          <h1 className="text-xl font-semibold tracking-tight text-[#141517] dark:text-[#F7F8F8]">
            Profile &amp; Insights
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {savedBanner && (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              <span>Saved</span>
            </div>
          )}
          {isOwnProfile && (
            <Link
              href="/settings"
              onClick={() => playClick()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#FFFFFF]/85 px-3 py-1.5 text-xs font-medium text-[#141517] transition-all hover:bg-[#F4F3EF] active:scale-[0.97] dark:border-[#222326] dark:bg-[#101113]/85 dark:text-[#F7F8F8] dark:hover:bg-[#17181B]"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </Link>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left: Student Identity Card & Connection Stats */}
        <div className="space-y-4">
          <section className="liquid-glass rounded-xl border p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="relative shrink-0">
                  {profile.avatarUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={profile.avatarUrl}
                      alt={profile.displayName}
                      className="h-14 w-14 rounded-lg border border-[#E6E4DD] object-cover dark:border-[#222326]"
                    />
                  ) : (
                    <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-[#141517] text-base font-semibold text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                      {profile.initials}
                    </span>
                  )}
                  {isOwnProfile && (
                    <>
                      <button
                        type="button"
                        disabled={avatarCompressing}
                        onClick={() => {
                          playClick();
                          avatarInputRef.current?.click();
                        }}
                        title="Upload profile picture (WebP compressed)"
                        aria-label="Upload profile picture"
                        className="absolute -right-1.5 -bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-[#E6E4DD] bg-[#FFFFFF] text-[#141517] shadow-xs transition-all hover:bg-[#F4F3EF] active:scale-95 cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                      >
                        <Camera className="h-3 w-3" />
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
                <div>
                  <h2 className="text-base font-semibold text-[#141517] dark:text-[#F7F8F8]">
                    {profile.displayName}
                  </h2>
                  {(profile.rollNumber || profile.year) && (
                    <p className="font-mono text-xs text-[#6E7075] dark:text-[#8A8F98]">
                      {[profile.rollNumber, profile.year].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {isOwnProfile && profile.avatarUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 hover:underline cursor-pointer dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove photo</span>
                    </button>
                  )}
                </div>
              </div>

              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setDraftProfile(profile);
                    const parsed = parseYearAndDepartment(profile.year);
                    setDraftYear(parsed.year);
                    setDraftDepartment(parsed.department);
                    setIsEditing((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-2.5 py-1.5 text-xs font-medium text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                </button>
              )}
            </div>

            {!isEditing ? (
              <div className="mt-5 space-y-4">
                <p className="text-sm leading-relaxed text-[#6E7075] dark:text-[#8A8F98]">
                  {profile.bio ||
                    (isOwnProfile
                      ? 'Add your bio and links using Edit.'
                      : 'No bio added yet.')}
                </p>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#E6E4DD] pt-4 text-xs dark:border-[#222326]">
                  {profile.githubUrl && (
                    <a
                      href={profile.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-3 py-1.5 font-mono text-[#141517] transition-colors hover:bg-[#EAE8E1] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
                    >
                      <span>GitHub</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {profile.linkedinUrl && (
                    <a
                      href={profile.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-3 py-1.5 font-mono text-[#141517] transition-colors hover:bg-[#EAE8E1] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
                    >
                      <span>LinkedIn</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSaveProfile}
                className="mt-5 space-y-3.5 border-t border-[#E6E4DD] pt-4 dark:border-[#222326]"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                      Display Name
                    </label>
                    <input
                      type="text"
                      required
                      value={draftProfile.displayName}
                      onChange={(e) =>
                        setDraftProfile({
                          ...draftProfile,
                          displayName: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                      Roll Number
                    </label>
                    <input
                      type="text"
                      value={draftProfile.rollNumber}
                      onChange={(e) =>
                        setDraftProfile({
                          ...draftProfile,
                          rollNumber: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 font-mono text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="profile-year-select"
                      className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]"
                    >
                      Year
                    </label>
                    <select
                      id="profile-year-select"
                      value={draftYear}
                      onChange={(e) => setDraftYear(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
                    >
                      <option value="">Select Year</option>
                      {YEAR_OPTIONS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="profile-dept-select"
                      className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]"
                    >
                      Department
                    </label>
                    <select
                      id="profile-dept-select"
                      value={draftDepartment}
                      onChange={(e) => setDraftDepartment(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
                    >
                      <option value="">Select Department</option>
                      {DEPARTMENT_OPTIONS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                    Bio
                  </label>
                  <textarea
                    rows={3}
                    value={draftProfile.bio}
                    onChange={(e) =>
                      setDraftProfile({ ...draftProfile, bio: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                      GitHub URL
                    </label>
                    <input
                      type="url"
                      value={draftProfile.githubUrl}
                      onChange={(e) =>
                        setDraftProfile({
                          ...draftProfile,
                          githubUrl: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                      LinkedIn URL
                    </label>
                    <input
                      type="url"
                      value={draftProfile.linkedinUrl}
                      onChange={(e) =>
                        setDraftProfile({
                          ...draftProfile,
                          linkedinUrl: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                    />
                  </div>
                </div>

                {profileError && (
                  <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400">
                    {profileError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#141517] hover:bg-[#F4F3EF] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="rounded-md bg-[#141517] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2C30] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
                  >
                    {savingProfile ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Connection & Post Stats */}
          <section className="grid grid-cols-2 gap-3">
            <div className="liquid-glass rounded-xl border p-4">
              <div className="flex items-center justify-between text-xs text-[#6E7075] dark:text-[#8A8F98]">
                <span>Connections</span>
                <Users className="h-3.5 w-3.5 text-[#3B82F6]" />
              </div>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                {friendsCount}
              </p>
            </div>
            <div className="liquid-glass rounded-xl border p-4">
              <div className="flex items-center justify-between text-xs text-[#6E7075] dark:text-[#8A8F98]">
                <span>Posts</span>
                <MessageSquare className="h-3.5 w-3.5 text-[#3B82F6]" />
              </div>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                {myPosts.length}
              </p>
            </div>
          </section>
        </div>

        {/* Right: Linear-Inspired Activity Insights + Itemized Tabs */}
        <div className="space-y-5">
          {/* 3 KPI Summary Tiles (Bench Hours removed; Score Formula behind chevron) */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="liquid-glass rounded-xl border p-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6E7075] dark:text-[#8A8F98]">
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setFormulaOpen((prev) => !prev);
                  }}
                  aria-expanded={formulaOpen}
                  className="inline-flex items-center gap-1 text-[#6E7075] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#8A8F98] dark:hover:text-[#F7F8F8]"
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
              <p className="mt-0.5 font-mono text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
                Live club score
              </p>

              {formulaOpen && (
                <div className="mt-3 space-y-1 border-t border-[#E6E4DD] pt-2.5 font-mono text-[11px] text-[#6E7075] dark:border-[#222326] dark:text-[#8A8F98]">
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

            <div className="liquid-glass rounded-xl border p-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6E7075] dark:text-[#8A8F98]">
                <span>Active Streak</span>
                <Flame className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                {streakStats.current}d
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
                Best: {streakStats.best}d
              </p>
            </div>

            <div className="liquid-glass rounded-xl border p-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-[#6E7075] dark:text-[#8A8F98]">
                <span>Replies</span>
                <MessageSquare className="h-3.5 w-3.5 text-[#3B82F6]" />
              </div>
              <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
                {metrics.helpfulReplies}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
                {metrics.upvotesReceived} upvotes
              </p>
            </div>
          </section>

          {/* Balanced Insights Row: Compact Activity Graph + Weekly Velocity */}
          <section className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[auto_minmax(0,1fr)]">
            {/* Compact Activity Graph */}
            <div className="liquid-glass flex flex-col justify-between rounded-xl border p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-[#3B82F6]" />
                  <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                    Activity Graph
                  </h2>
                </div>
                <span className="rounded bg-[#F4F3EF] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#6E7075] dark:bg-[#17181B] dark:text-[#8A8F98]">
                  {totalHeatmapActions} / 16w
                </span>
              </div>

              <div className="mt-4 overflow-x-auto">
                <div className="inline-flex items-start gap-2">
                  <div className="grid grid-rows-7 gap-1 pt-0.5 font-mono text-[10px] leading-[14px] text-[#6E7075] dark:text-[#8A8F98]">
                    <span className="h-3.5" />
                    <span className="h-3.5">Mon</span>
                    <span className="h-3.5" />
                    <span className="h-3.5">Wed</span>
                    <span className="h-3.5" />
                    <span className="h-3.5">Fri</span>
                    <span className="h-3.5" />
                  </div>

                  <div className="grid grid-flow-col grid-rows-7 gap-1">
                    {heatmapDays.map((day) => (
                      <div
                        key={day.date}
                        title={`${day.date}: ${day.count} actions`}
                        className={`h-3.5 w-3.5 rounded-[3px] border transition-transform hover:scale-125 ${HEATMAP_LEVEL_CLASSES[day.level]}`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-end gap-3 font-mono text-[10px] text-[#6E7075] dark:text-[#8A8F98]">
                <div className="flex items-center gap-1">
                  <span>Less</span>
                  {([0, 1, 2, 3, 4] as const).map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-2.5 w-2.5 rounded-[2px] border ${HEATMAP_LEVEL_CLASSES[lvl]}`}
                    />
                  ))}
                  <span>More</span>
                </div>
              </div>
            </div>

            {/* Weekly Velocity */}
            <div className="liquid-glass flex flex-col justify-between rounded-xl border p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#3B82F6]" />
                  <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                    Weekly Velocity
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
                  posts + replies
                </span>
              </div>

              <div className="mt-4 flex h-32 items-end gap-2">
                {weeklyVelocity.map((pt, idx) => {
                  const total = pt.posts + pt.replies;
                  const heightPct =
                    total === 0
                      ? 4
                      : Math.max(12, Math.round((total / maxWeeklyTotal) * 100));
                  return (
                    <div
                      key={`${pt.label}-${idx}`}
                      className="flex flex-1 flex-col items-center gap-1.5"
                    >
                      <span className="font-mono text-[10px] tabular-nums text-[#6E7075] dark:text-[#8A8F98]">
                        {total}
                      </span>
                      <div className="flex h-20 w-full items-end rounded bg-[#F4F3EF] p-0.5 dark:bg-[#17181B]">
                        <div
                          style={{ height: `${heightPct}%` }}
                          className="w-full rounded-[3px] bg-[#141517] transition-all dark:bg-[#E2E4E9]"
                          title={`${pt.posts} posts, ${pt.replies} replies`}
                        />
                      </div>
                      <span className="font-mono text-[9px] text-[#6E7075] dark:text-[#8A8F98]">
                        W{idx + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Itemized Activity Tabs */}
          <section className="liquid-glass rounded-xl border p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E4DD] pb-3.5 dark:border-[#222326]">
              <h2 className="text-base font-semibold text-[#141517] dark:text-[#F7F8F8]">
                Activity Log
              </h2>
              <div className="flex flex-wrap gap-1.5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'posts'}
                  onClick={() => {
                    playTabSwitch();
                    setActiveTab('posts');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                    activeTab === 'posts'
                      ? 'bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                      : 'text-[#6E7075] hover:bg-[#F4F3EF] dark:text-[#8A8F98] dark:hover:bg-[#17181B]'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>My Posts ({myPosts.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'events'}
                  onClick={() => {
                    playTabSwitch();
                    setActiveTab('events');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                    activeTab === 'events'
                      ? 'bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                      : 'text-[#6E7075] hover:bg-[#F4F3EF] dark:text-[#8A8F98] dark:hover:bg-[#17181B]'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>Registered Events ({myEvents.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'faculty'}
                  onClick={() => {
                    playTabSwitch();
                    setActiveTab('faculty');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                    activeTab === 'faculty'
                      ? 'bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                      : 'text-[#6E7075] hover:bg-[#F4F3EF] dark:text-[#8A8F98] dark:hover:bg-[#17181B]'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>Saved Faculties ({myFaculty.length})</span>
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {activeTab === 'posts' &&
                (myPosts.length > 0 ? (
                  myPosts.map((post) => (
                    <div
                      key={post.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] p-3.5 dark:border-[#222326] dark:bg-[#17181B]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded border border-[#E6E4DD] bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium text-[#6E7075] dark:border-[#222326] dark:bg-[#101113] dark:text-[#8A8F98]">
                            {post.category}
                          </span>
                          <span className="text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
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
                  <p className="py-6 text-center text-xs text-[#6E7075] dark:text-[#8A8F98]">
                    No posts yet.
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
                        <p className="mt-0.5 font-mono text-xs text-[#6E7075] dark:text-[#8A8F98]">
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
                  <p className="py-6 text-center text-xs text-[#6E7075] dark:text-[#8A8F98]">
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
                        <p className="mt-0.5 text-xs text-[#6E7075] dark:text-[#8A8F98]">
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
                  <p className="py-6 text-center text-xs text-[#6E7075] dark:text-[#8A8F98]">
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
