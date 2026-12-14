import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ClubEvent,
  Comment,
  Contributor,
  EventType,
  ModerationStatus,
  Post,
  PostCategory,
} from '@/data/mockData';
import type { CompressedImageResult } from '@/lib/imageCompress';
import type {
  CachedEventRow,
  CachedPostRow,
  CachedPublicFeedData,
} from '@/lib/supabase/cachedFeed';

export interface ActiveModeration {
  userId: string;
  status: ModerationStatus;
  durationLabel: string;
  expiresAt: string | null;
}

interface ProfileSummary {
  id: string;
  display_name: string;
  year_label: string;
  initials: string;
  avatar_color: string;
  avatar_url: string | null;
}

interface RawCommentRow {
  id: string;
  author_id: string;
  parent_id: string | null;
  content: string;
  attachments?: string[] | null;
  upvotes_count: number;
  created_at: string;
  author: ProfileSummary | ProfileSummary[] | null;
}

interface RawPostRow {
  id: string;
  author_id: string;
  title: string;
  content: string;
  category: PostCategory;
  tags: string[] | null;
  images: string[] | null;
  linked_event_id: string | null;
  is_pinned: boolean;
  is_locked: boolean;
  upvotes_count: number;
  created_at: string;
  author: ProfileSummary | ProfileSummary[] | null;
  linked_event: { title: string } | { title: string }[] | null;
  comments: RawCommentRow[] | null;
}

interface RawEventRow {
  id: string;
  title: string;
  type: EventType;
  date_label: string;
  time_label: string;
  venue: string;
  registration_deadline_label: string;
  team_size_limit: string;
  total_spots: number;
  spots_left?: number;
  description: string;
  tags: string[] | null;
  status: 'Open' | 'Closing Soon' | 'Closed';
}

function unwrapOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

export function computeExpiresIso(durationMs: number | null): string | null {
  if (durationMs === null) return null;
  return new Date(Date.now() + durationMs).toISOString();
}

export function formatRelativeTimestamp(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export async function uploadPostImages(
  supabase: SupabaseClient,
  userId: string,
  draftId: string,
  photos: CompressedImageResult[]
): Promise<string[]> {
  const limited = photos.slice(0, 3);
  if (limited.length === 0) return [];

  const urls: string[] = [];
  for (let i = 0; i < limited.length; i += 1) {
    const item = limited[i];
    const ext = item.blob.type === 'image/jpeg' ? 'jpg' : 'webp';
    const path = `${userId}/${draftId}/${i}-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
      .from('post-images')
      .upload(path, item.blob, {
        contentType: item.blob.type || 'image/webp',
        upsert: false,
      });

    if (error) {
      throw new Error(error.message || 'Failed to upload post image');
    }

    const { data } = supabase.storage.from('post-images').getPublicUrl(path);
    urls.push(data.publicUrl);
  }

  return urls;
}

export async function fetchUserFeedBundle(
  supabase: SupabaseClient | null,
  currentUserId: string | null,
  publicData: CachedPublicFeedData
): Promise<{
  posts: Post[];
  events: ClubEvent[];
  bannedWords: string[];
  friendRequestIds: string[];
  moderationsByUser: Record<string, ActiveModeration>;
}> {
  const [upvotesRes, commentUpvotesRes, friendsRes, modsRes] =
    await Promise.all([
      currentUserId && supabase
        ? supabase
            .from('post_upvotes')
            .select('post_id')
            .eq('user_id', currentUserId)
        : Promise.resolve({ data: [] as { post_id: string }[], error: null }),
      currentUserId && supabase
        ? supabase
            .from('comment_upvotes')
            .select('comment_id')
            .eq('user_id', currentUserId)
        : Promise.resolve({
            data: [] as { comment_id: string }[],
            error: null,
          }),
      currentUserId && supabase
        ? supabase
            .from('friend_requests')
            .select('receiver_id')
            .eq('sender_id', currentUserId)
        : Promise.resolve({
            data: [] as { receiver_id: string }[],
            error: null,
          }),
      currentUserId && supabase
        ? supabase
            .from('user_moderations')
            .select('user_id, status, duration_label, expires_at')
        : Promise.resolve({
            data: [] as {
              user_id: string;
              status: ModerationStatus;
              duration_label: string;
              expires_at: string | null;
            }[],
            error: null,
          }),
    ]);

  return assembleFeedBundle(
    publicData.rawPosts,
    publicData.rawEvents,
    publicData.bannedWords,
    upvotesRes.data ?? [],
    commentUpvotesRes.data ?? [],
    friendsRes.data ?? [],
    modsRes.data ?? [],
    currentUserId
  );
}

function assembleFeedBundle(
  rawPosts: (RawPostRow | CachedPostRow)[],
  rawEvents: (RawEventRow | CachedEventRow)[],
  bannedWords: string[],
  upvotes: { post_id: string }[],
  commentUpvotes: { comment_id: string }[],
  friends: { receiver_id: string }[],
  mods: {
    user_id: string;
    status: ModerationStatus;
    duration_label: string;
    expires_at: string | null;
  }[],
  currentUserId: string | null
) {
  const upvotedSet = new Set(upvotes.map((row) => row.post_id));
  const upvotedCommentSet = new Set(
    commentUpvotes.map((row) => row.comment_id)
  );

  const posts: Post[] = rawPosts.map((row) => {
    const author = unwrapOne(row.author);
    const linkedEv = unwrapOne(row.linked_event);
    const sortedComments: Comment[] = [...(row.comments ?? [])]
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
      .map((cm) => {
        const cmAuthor = unwrapOne(cm.author);
        return {
          id: cm.id,
          authorId: cm.author_id,
          parentId: cm.parent_id,
          authorName: cmAuthor?.display_name ?? 'ECE Member',
          authorRole: cmAuthor?.year_label ?? 'ECE Member',
          authorInitials: cmAuthor?.initials ?? 'EH',
          avatarColor: cmAuthor?.avatar_color ?? 'bg-[#2563EB] text-white',
          authorAvatarUrl: cmAuthor?.avatar_url ?? undefined,
          timestamp: formatRelativeTimestamp(cm.created_at),
          content: cm.content,
          attachments:
            cm.attachments && cm.attachments.length > 0
              ? cm.attachments
              : undefined,
          upvotes: cm.upvotes_count ?? 0,
          isUpvoted: upvotedCommentSet.has(cm.id),
        };
      });

    return {
      id: row.id,
      authorId: row.author_id,
      title: row.title,
      content: row.content,
      category: row.category,
      authorName: author?.display_name ?? 'ECE Member',
      authorRole: author?.year_label ?? 'ECE Member',
      authorInitials: author?.initials ?? 'EH',
      avatarColor: author?.avatar_color ?? 'bg-[#2563EB] text-white',
      authorAvatarUrl: author?.avatar_url ?? undefined,
      timestamp: formatRelativeTimestamp(row.created_at),
      upvotes: row.upvotes_count ?? 0,
      isUpvoted: upvotedSet.has(row.id),
      tags: row.tags ?? [],
      images: row.images && row.images.length > 0 ? row.images : undefined,
      linkedEventId: row.linked_event_id ?? undefined,
      linkedEventTitle: linkedEv?.title ?? undefined,
      isPinned: row.is_pinned,
      isLocked: row.is_locked,
      isMine: Boolean(currentUserId && row.author_id === currentUserId),
      comments: sortedComments,
    };
  });

  const events: ClubEvent[] = rawEvents.map((ev) => ({
    id: ev.id,
    title: ev.title,
    type: ev.type,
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
    status: ev.status,
  }));

  const friendRequestIds = friends.map((f) => f.receiver_id);
  const moderationsByUser: Record<string, ActiveModeration> = {};
  const nowMs = Date.now();
  mods.forEach((m) => {
    if (m.expires_at && new Date(m.expires_at).getTime() <= nowMs) {
      return;
    }
    moderationsByUser[m.user_id] = {
      userId: m.user_id,
      status: m.status,
      durationLabel: m.duration_label,
      expiresAt: m.expires_at,
    };
  });

  return {
    posts,
    events,
    bannedWords,
    friendRequestIds,
    moderationsByUser,
  };
}

export async function fetchFeedBundle(
  supabase: SupabaseClient,
  currentUserId: string | null
): Promise<{
  posts: Post[];
  events: ClubEvent[];
  bannedWords: string[];
  friendRequestIds: string[];
  moderationsByUser: Record<string, ActiveModeration>;
}> {
  const [
    postsRes,
    eventsRes,
    wordsRes,
    upvotesRes,
    commentUpvotesRes,
    friendsRes,
    modsRes,
  ] = await Promise.all([
    supabase
      .from('posts')
      .select(
        `
          id,
          author_id,
          title,
          content,
          category,
          tags,
          images,
          linked_event_id,
          is_pinned,
          is_locked,
          upvotes_count,
          created_at,
          author:profiles!posts_author_id_fkey(id, display_name, year_label, initials, avatar_color, avatar_url),
          linked_event:events(title),
          comments(
            id,
            author_id,
            parent_id,
            content,
            attachments,
            upvotes_count,
            created_at,
            author:profiles!comments_author_id_fkey(id, display_name, year_label, initials, avatar_color, avatar_url)
          )
        `
      )
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('events_with_counts')
      .select(
        'id, title, type, date_label, time_label, venue, registration_deadline_label, team_size_limit, total_spots, spots_left, description, tags, status'
      )
      .order('created_at', { ascending: true }),
    supabase.from('banned_words').select('word'),
    currentUserId
      ? supabase
          .from('post_upvotes')
          .select('post_id')
          .eq('user_id', currentUserId)
      : Promise.resolve({ data: [] as { post_id: string }[], error: null }),
    currentUserId
      ? supabase
          .from('comment_upvotes')
          .select('comment_id')
          .eq('user_id', currentUserId)
      : Promise.resolve({ data: [] as { comment_id: string }[], error: null }),
    currentUserId
      ? supabase
          .from('friend_requests')
          .select('receiver_id')
          .eq('sender_id', currentUserId)
      : Promise.resolve({
          data: [] as { receiver_id: string }[],
          error: null,
        }),
    currentUserId
      ? supabase
          .from('user_moderations')
          .select('user_id, status, duration_label, expires_at')
      : Promise.resolve({
          data: [] as {
            user_id: string;
            status: ModerationStatus;
            duration_label: string;
            expires_at: string | null;
          }[],
          error: null,
        }),
  ]);

  const upvotedSet = new Set(
    (upvotesRes.data ?? []).map((row) => row.post_id)
  );
  const upvotedCommentSet = new Set(
    (commentUpvotesRes.data ?? []).map((row) => row.comment_id)
  );

  const posts: Post[] = ((postsRes.data ?? []) as RawPostRow[]).map((row) => {
    const author = unwrapOne(row.author);
    const linkedEv = unwrapOne(row.linked_event);
    const sortedComments: Comment[] = [...(row.comments ?? [])]
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
      .map((cm) => {
        const cmAuthor = unwrapOne(cm.author);
        return {
          id: cm.id,
          authorId: cm.author_id,
          parentId: cm.parent_id,
          authorName: cmAuthor?.display_name ?? 'ECE Member',
          authorRole: cmAuthor?.year_label ?? 'ECE Member',
          authorInitials: cmAuthor?.initials ?? 'EH',
          avatarColor: cmAuthor?.avatar_color ?? 'bg-[#2563EB] text-white',
          authorAvatarUrl: cmAuthor?.avatar_url ?? undefined,
          timestamp: formatRelativeTimestamp(cm.created_at),
          content: cm.content,
          attachments:
            cm.attachments && cm.attachments.length > 0
              ? cm.attachments
              : undefined,
          upvotes: cm.upvotes_count ?? 0,
          isUpvoted: upvotedCommentSet.has(cm.id),
        };
      });

    return {
      id: row.id,
      authorId: row.author_id,
      title: row.title,
      content: row.content,
      category: row.category,
      authorName: author?.display_name ?? 'ECE Member',
      authorRole: author?.year_label ?? 'ECE Member',
      authorInitials: author?.initials ?? 'EH',
      avatarColor: author?.avatar_color ?? 'bg-[#2563EB] text-white',
      authorAvatarUrl: author?.avatar_url ?? undefined,
      timestamp: formatRelativeTimestamp(row.created_at),
      upvotes: row.upvotes_count ?? 0,
      isUpvoted: upvotedSet.has(row.id),
      tags: row.tags ?? [],
      images: row.images && row.images.length > 0 ? row.images : undefined,
      linkedEventId: row.linked_event_id ?? undefined,
      linkedEventTitle: linkedEv?.title ?? undefined,
      isPinned: row.is_pinned,
      isLocked: row.is_locked,
      isMine: Boolean(currentUserId && row.author_id === currentUserId),
      comments: sortedComments,
    };
  });

  const events: ClubEvent[] = ((eventsRes.data ?? []) as RawEventRow[]).map(
    (ev) => ({
      id: ev.id,
      title: ev.title,
      type: ev.type,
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
      status: ev.status,
    })
  );

  const bannedWords = (wordsRes.data ?? []).map((w) => w.word);
  const friendRequestIds = (friendsRes.data ?? []).map((f) => f.receiver_id);

  const moderationsByUser: Record<string, ActiveModeration> = {};
  const nowMs = Date.now();
  (modsRes.data ?? []).forEach((m) => {
    if (m.expires_at && new Date(m.expires_at).getTime() <= nowMs) {
      return;
    }
    moderationsByUser[m.user_id] = {
      userId: m.user_id,
      status: m.status,
      durationLabel: m.duration_label,
      expiresAt: m.expires_at,
    };
  });

  return {
    posts,
    events,
    bannedWords,
    friendRequestIds,
    moderationsByUser,
  };
}

export interface LeaderboardContributor extends Contributor {
  avatarUrl?: string;
}

export async function fetchSidebarData(supabase: SupabaseClient): Promise<{
  contributors: LeaderboardContributor[];
  membersCount: number;
  activeBuildsCount: number;
  eventsCount: number;
}> {
  const [lbRes, membersCountRes, buildsCountRes, eventsCountRes] =
    await Promise.all([
      supabase
        .from('contributor_leaderboard')
        .select(
          'id, name, role_label, initials, avatar_color, avatar_url, specialty, posts_created, helpful_answers, upvotes_received, events_attended, points'
        )
        .gt('points', 0)
        .order('points', { ascending: false })
        .limit(5),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase
        .from('posts')
        .select('id', { count: 'exact', head: true })
        .in('category', ['Achievements', 'Need Help', 'Team / Hackathon']),
      supabase.from('events').select('id', { count: 'exact', head: true }),
    ]);

  const contributors: LeaderboardContributor[] = (lbRes.data ?? []).map(
    (row) => ({
      id: row.id,
      name: row.name,
      role: row.role_label,
      initials: row.initials,
      avatarColor: row.avatar_color,
      avatarUrl: row.avatar_url ?? undefined,
      postsCreated: row.posts_created,
      helpfulAnswers: row.helpful_answers,
      upvotesReceived: row.upvotes_received,
      eventsAttended: row.events_attended,
      points: row.points,
      specialty: row.specialty,
    })
  );

  return {
    contributors,
    membersCount: membersCountRes.count ?? 0,
    activeBuildsCount: buildsCountRes.count ?? 0,
    eventsCount: eventsCountRes.count ?? 0,
  };
}
