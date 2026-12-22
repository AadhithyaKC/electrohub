import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import ProfileClient, {
  type ConnectionItem,
  type ProfileInitialData,
  type ProfileRole,
} from '@/components/ProfileClient';
import {
  type ClubEvent,
  type FacultyMember,
  type Post,
  type PostCategory,
  type StudentProfile,
  type TechDomain,
} from '@/data/mockData';
import { formatRelativeTimestamp } from '@/lib/supabase/feed';
import { FEATURE_FLAGS } from '@/lib/features';
import { createClient } from '@/lib/supabase/server';
import { isValidUuid } from '@/lib/urlValidation';

const formatRollNumber = (raw: string) =>
  raw.replace(/\s+/g, '').toUpperCase().slice(0, 10);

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

async function ProfileServer({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  await connection();
  const [resolvedParams, cookieStore] = await Promise.all([
    searchParams,
    cookies(),
  ]);
  const rawRequestedId =
    typeof resolvedParams.id === 'string' && resolvedParams.id.trim()
      ? resolvedParams.id.trim()
      : null;
  const requestedId = isValidUuid(rawRequestedId) ? rawRequestedId : null;

  const hasAuthCookie = cookieStore
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));

  if (!requestedId && !hasAuthCookie) {
    return <ProfileClient initialData={null} />;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = hasAuthCookie
    ? await supabase.auth.getUser()
    : { data: { user: null } };

  const targetUserId = requestedId || user?.id || null;
  if (!targetUserId) {
    return <ProfileClient initialData={null} />;
  }

  const isOwnProfile = Boolean(user && targetUserId === user.id);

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
      .select('id, title, category, upvotes_count, created_at')
      .eq('author_id', targetUserId)
      .order('created_at', { ascending: false }),
    supabase
      .from('comments')
      .select('id, created_at')
      .eq('author_id', targetUserId),
    supabase
      .from('event_registrations')
      .select('event:events(id, title, date_label, venue)')
      .eq('user_id', targetUserId),
    FEATURE_FLAGS.facultyMatch && isOwnProfile
      ? supabase
          .from('faculty_inquiries')
          .select('faculty:faculty(id, name, lab_location, office_hours, email)')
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

  let resolvedProfile: StudentProfile = EMPTY_PROFILE;
  let profileRole: ProfileRole = 'member';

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
    profileRole =
      rawRole === 'head_admin' || rawRole === 'admin' ? rawRole : 'member';
  } else if (isOwnProfile && user) {
    const email = user.email ?? '';
    const metaName =
      (typeof user.user_metadata?.display_name === 'string' &&
        user.user_metadata.display_name.trim()) ||
      email.split('@')[0] ||
      'Member';
    resolvedProfile = {
      ...EMPTY_PROFILE,
      displayName: metaName,
    };
  }

  const rawPosts = postsRes.data ?? [];
  const myPosts: Post[] = rawPosts.map((p) => ({
    id: p.id,
    authorId: targetUserId,
    title: p.title,
    content: '',
    category: p.category as PostCategory,
    authorName: resolvedProfile.displayName,
    authorRole: resolvedProfile.year,
    authorInitials: resolvedProfile.initials,
    avatarColor: 'bg-[#0284C7] text-white',
    authorAvatarUrl: resolvedProfile.avatarUrl,
    timestamp: formatRelativeTimestamp(p.created_at),
    upvotes: p.upvotes_count ?? 0,
    tags: [],
    isMine: isOwnProfile,
    comments: [],
  }));

  const myEvents: ClubEvent[] = [];
  (eventsRegRes.data ?? []).forEach((row) => {
    const ev = Array.isArray(row.event) ? row.event[0] : row.event;
    if (!ev) return;
    myEvents.push({
      id: ev.id,
      title: ev.title,
      type: 'Workshop',
      date: ev.date_label,
      time: '',
      venue: ev.venue,
      registrationDeadline: '',
      daysLeft: 14,
      teamSizeLimit: '',
      spotsLeft: 0,
      totalSpots: 0,
      description: '',
      tags: [],
      status: 'Open',
    });
  });

  const myFaculty: FacultyMember[] = [];
  (facultyInqRes.data ?? []).forEach((row) => {
    const fac = Array.isArray(row.faculty) ? row.faculty[0] : row.faculty;
    if (!fac) return;
    myFaculty.push({
      id: fac.id,
      name: fac.name,
      title: '',
      department: '',
      initials: '',
      avatarColor: '',
      primaryDomains: [],
      expertiseTags: [],
      keywords: [],
      labLocation: fac.lab_location,
      officeHours: fac.office_hours,
      email: fac.email,
      equipmentAvailable: [],
      bio: '',
    });
  });

  let connections: ConnectionItem[] = [];
  let friendsCount = 0;

  if (
    isOwnProfile &&
    'data' in friendsCountRes &&
    Array.isArray(friendsCountRes.data)
  ) {
    type ProfileJoin = {
      id: string;
      display_name: string;
      initials: string;
      avatar_url: string | null;
      avatar_color: string;
      roll_number: string | null;
      year_label: string;
    };
    connections = (
      friendsCountRes.data as Array<{
        id: string;
        sender_id: string;
        receiver_id: string;
        status: 'pending' | 'accepted' | 'declined';
        sender: ProfileJoin | ProfileJoin[] | null;
        receiver: ProfileJoin | ProfileJoin[] | null;
      }>
    ).flatMap((row) => {
      const isIncoming = row.receiver_id === targetUserId;
      const peerRaw = isIncoming ? row.sender : row.receiver;
      const peer = Array.isArray(peerRaw) ? peerRaw[0] : peerRaw;
      if (!peer) return [];
      return [
        {
          requestId: row.id,
          peerId: peer.id,
          name: peer.display_name,
          initials: peer.initials,
          avatarUrl: peer.avatar_url ?? undefined,
          avatarColor: peer.avatar_color,
          rollNumber: formatRollNumber(peer.roll_number ?? ''),
          year: peer.year_label,
          status: row.status,
          direction: isIncoming ? ('incoming' as const) : ('outgoing' as const),
        },
      ];
    });
    friendsCount = connections.length;
  } else {
    friendsCount = friendsCountRes.count ?? 0;
  }

  const initialData: ProfileInitialData = {
    targetUserId,
    isOwnProfile,
    profile: resolvedProfile,
    profileRole,
    myPosts,
    myEvents,
    myFaculty,
    postDates: rawPosts.map((p) => p.created_at),
    commentDates: (commentsRes.data ?? []).map((c) => c.created_at),
    friendsCount,
    connections,
  };

  return <ProfileClient initialData={initialData} />;
}

function ProfileShellFallback() {
  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="border-b border-[#E6E4DD] pb-6 text-center dark:border-white/[0.08]">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]">
          Profile &amp; Insights
        </h1>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="mx-auto h-[470px] w-full max-w-[360px] animate-pulse rounded-[22px] bg-black/[0.05] dark:bg-white/[0.04]" />
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="h-20 animate-pulse rounded-lg bg-black/[0.05] dark:bg-white/[0.04]" />
            <div className="h-20 animate-pulse rounded-lg bg-black/[0.05] dark:bg-white/[0.04]" />
            <div className="h-20 animate-pulse rounded-lg bg-black/[0.05] dark:bg-white/[0.04]" />
          </div>
          <div className="h-64 animate-pulse rounded-lg bg-black/[0.05] dark:bg-white/[0.04]" />
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  return (
    <Suspense fallback={<ProfileShellFallback />}>
      <ProfileServer searchParams={searchParams} />
    </Suspense>
  );
}
