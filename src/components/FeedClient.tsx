'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CalendarDays,
  Compass,
  HelpCircle,
  Layers,
  PenSquare,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { CreatePostPayload } from '@/components/CreatePostModal';
import PostCard from '@/components/PostCard';

const CreatePostModal = dynamic(() => import('@/components/CreatePostModal'), {
  ssr: false,
});
import Sidebar from '@/components/Sidebar';
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_BANNED_WORDS,
  MODERATION_DURATIONS,
  POST_CATEGORIES,
  type ClubEvent,
  type Post,
  type PostCategory,
} from '@/data/mockData';
import {
  fetchFeedBundle,
  uploadPostImages,
  type ActiveModeration,
} from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';
import { playClick, playError, playSuccess, playTabSwitch } from '@/lib/sound';

type FeedFilter = 'All' | PostCategory;

const FILTER_OPTIONS: {
  value: FeedFilter;
  label: string;
  icon: typeof Compass;
}[] = [
  { value: 'All', label: 'All Threads', icon: Compass },
  { value: 'Achievements', label: 'Achievements', icon: Trophy },
  { value: 'Need Help', label: 'Need Help', icon: HelpCircle },
  { value: 'Team / Hackathon', label: 'Team / Hackathon', icon: Users },
  { value: 'Join Group', label: 'Join Group', icon: Layers },
];

function mapCategoryParam(param: string | null): FeedFilter | null {
  if (param === 'team') return 'Team / Hackathon';
  if (param === 'help') return 'Need Help';
  if (param === 'achievements') return 'Achievements';
  if (param === 'groups') return 'Join Group';
  return null;
}

export interface FeedInitialData {
  posts: Post[];
  events: ClubEvent[];
  bannedWords: string[];
  friendRequestIds: string[];
  moderationsByUser: Record<string, ActiveModeration>;
  userId: string | null;
}

export default function FeedClient({
  initialData,
}: {
  initialData: FeedInitialData;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated, isAdmin, requireAuth } = useAuth();

  const [posts, setPosts] = useState<Post[]>(initialData.posts);
  const [events, setEvents] = useState<ClubEvent[]>(initialData.events);
  const [bannedWords, setBannedWords] = useState<string[]>(
    initialData.bannedWords.length > 0
      ? initialData.bannedWords
      : DEFAULT_BANNED_WORDS
  );
  const [friendRequestIds, setFriendRequestIds] = useState<string[]>(
    initialData.friendRequestIds
  );
  const [moderationsByUser, setModerationsByUser] = useState<
    Record<string, ActiveModeration>
  >(initialData.moderationsByUser);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const prevUserIdRef = useRef<string | null>(initialData.userId);

  const categoryParam = searchParams.get('category');
  const composeParam = searchParams.get('compose');
  const eventParam = searchParams.get('event');

  const [selectedFilter, setSelectedFilter] = useState<FeedFilter | null>(null);
  const [manualModalState, setManualModalState] = useState<{
    open: boolean;
    category: PostCategory;
    eventId: string;
  } | null>(null);

  const loadFeed = useCallback(async () => {
    const supabase = createClient();
    try {
      const bundle = await fetchFeedBundle(supabase, user?.id ?? null);
      setPosts(bundle.posts);
      setEvents(bundle.events);
      if (bundle.bannedWords.length > 0) {
        setBannedWords(bundle.bannedWords);
      }
      setFriendRequestIds(bundle.friendRequestIds);
      setModerationsByUser(bundle.moderationsByUser);
    } finally {
      setLoadingFeed(false);
    }
  }, [user?.id]);

  useEffect(() => {
    const currentId = user?.id ?? null;
    if (prevUserIdRef.current === currentId) return;
    prevUserIdRef.current = currentId;
    void loadFeed();
  }, [user?.id, loadFeed]);

  const activeFilter: FeedFilter =
    selectedFilter ?? mapCategoryParam(categoryParam) ?? 'All';

  const isComposeFromUrl =
    isAuthenticated && (composeParam === 'team' || composeParam === 'true');
  const isModalOpen = manualModalState
    ? manualModalState.open
    : isComposeFromUrl;
  const modalInitialCategory: PostCategory = manualModalState
    ? manualModalState.category
    : composeParam === 'team'
    ? 'Team / Hackathon'
    : 'Need Help';
  const modalInitialEventId = manualModalState
    ? manualModalState.eventId
    : eventParam ?? '';

  const linkedBannerEvent = useMemo(
    () =>
      eventParam ? events.find((ev) => ev.id === eventParam) : undefined,
    [eventParam, events]
  );

  const filteredPosts = useMemo(() => {
    if (activeFilter === 'All') return posts;
    return posts.filter((post) => post.category === activeFilter);
  }, [posts, activeFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<FeedFilter, number> = {
      All: posts.length,
      Achievements: 0,
      'Need Help': 0,
      'Team / Hackathon': 0,
      'Join Group': 0,
    };
    posts.forEach((p) => {
      counts[p.category] += 1;
    });
    return counts;
  }, [posts]);

  const openComposer = (cat: PostCategory = 'Need Help', evtId = '') => {
    if (!requireAuth('create a community post')) return;
    playClick();
    setManualModalState({ open: true, category: cat, eventId: evtId });
  };

  const closeModal = () => {
    setManualModalState({ open: false, category: 'Need Help', eventId: '' });
    if (composeParam) {
      const nextUrl =
        categoryParam === 'team' && eventParam
          ? `/?category=team&event=${eventParam}`
          : categoryParam
          ? `/?category=${categoryParam}`
          : '/';
      router.replace(nextUrl, { scroll: false });
    }
  };

  const handleCreatePost = async (payload: CreatePostPayload) => {
    if (!user) throw new Error('You must be logged in to publish.');
    const supabase = createClient();

    let uploadedUrls: string[] = [];
    if (payload.photos && payload.photos.length > 0) {
      const draftId = crypto.randomUUID();
      uploadedUrls = await uploadPostImages(
        supabase,
        user.id,
        draftId,
        payload.photos
      );
    }

    const { error } = await supabase.from('posts').insert({
      author_id: user.id,
      title: payload.title,
      content: payload.content,
      category: payload.category,
      tags: payload.tags,
      images: uploadedUrls,
      linked_event_id: payload.linkedEventId || null,
    });

    if (error) {
      throw new Error(error.message || 'Failed to publish post.');
    }

    await loadFeed();
    if (activeFilter !== 'All' && activeFilter !== payload.category) {
      setSelectedFilter(payload.category);
    }
  };

  const handleToggleUpvote = async (postId: string) => {
    if (!user) return;
    const target = posts.find((p) => p.id === postId);
    if (!target) return;

    const nextUpvoted = !target.isUpvoted;
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              isUpvoted: nextUpvoted,
              upvotes: nextUpvoted
                ? post.upvotes + 1
                : Math.max(0, post.upvotes - 1),
            }
          : post
      )
    );

    const supabase = createClient();
    const { error } = nextUpvoted
      ? await supabase
          .from('post_upvotes')
          .insert({ post_id: postId, user_id: user.id })
      : await supabase
          .from('post_upvotes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);

    if (error) {
      playError();
      await loadFeed();
    }
  };

  const handleAddComment = async (
    postId: string,
    content: string,
    parentId?: string | null
  ) => {
    if (!user) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: postId,
        author_id: user.id,
        parent_id: parentId ?? null,
        content,
      })
      .select('id')
      .single();

    if (error) {
      playError();
      return;
    }

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          comments: [
            ...post.comments,
            {
              id: data.id,
              authorId: user.id,
              parentId: parentId ?? null,
              authorName: user.name,
              authorRole: user.year,
              authorInitials: user.initials,
              avatarColor: 'bg-[#0284C7] text-white',
              authorAvatarUrl: user.avatarUrl,
              timestamp: 'Just now',
              content,
              upvotes: 0,
              isUpvoted: false,
            },
          ],
        };
      })
    );
  };

  const handleToggleCommentUpvote = async (
    postId: string,
    commentId: string
  ) => {
    if (!user) return;
    const targetPost = posts.find((p) => p.id === postId);
    const targetComment = targetPost?.comments.find((c) => c.id === commentId);
    if (!targetComment) return;

    const nextUpvoted = !targetComment.isUpvoted;
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          comments: post.comments.map((cm) =>
            cm.id === commentId
              ? {
                  ...cm,
                  isUpvoted: nextUpvoted,
                  upvotes: Math.max(
                    0,
                    (cm.upvotes ?? 0) + (nextUpvoted ? 1 : -1)
                  ),
                }
              : cm
          ),
        };
      })
    );

    const supabase = createClient();
    const { error } = nextUpvoted
      ? await supabase
          .from('comment_upvotes')
          .insert({ comment_id: commentId, user_id: user.id })
      : await supabase
          .from('comment_upvotes')
          .delete()
          .eq('comment_id', commentId)
          .eq('user_id', user.id);

    if (error) {
      playError();
      await loadFeed();
    }
  };

  const handleTogglePin = async (postId: string) => {
    if (!isAdmin) return;
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    const nextPinned = !target.isPinned;

    const supabase = createClient();
    const { error } = await supabase
      .from('posts')
      .update({ is_pinned: nextPinned })
      .eq('id', postId);

    if (!error) {
      await loadFeed();
    }
  };

  const handleToggleLock = async (postId: string) => {
    if (!isAdmin) return;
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
      await loadFeed();
    }
  };

  const handleEditPost = async (
    postId: string,
    payload: { title: string; content: string; tags: string[] }
  ) => {
    if (!user) return;
    const supabase = createClient();
    const { error } = await supabase
      .from('posts')
      .update({
        title: payload.title,
        content: payload.content,
        tags: payload.tags,
      })
      .eq('id', postId)
      .eq('author_id', user.id);

    if (error) {
      throw new Error(error.message || 'Failed to update post.');
    }

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              title: payload.title,
              content: payload.content,
              tags: payload.tags,
            }
          : p
      )
    );
  };

  const handleDeletePost = async (postId: string) => {
    const supabase = createClient();
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    const { error } = await supabase.from('posts').delete().eq('id', postId);
    if (error) {
      playError();
      await loadFeed();
    }
  };

  const handleToggleConnect = async (memberId: string) => {
    if (!user) return;
    const supabase = createClient();
    const exists = friendRequestIds.includes(memberId);

    if (exists) {
      playClick();
      setFriendRequestIds((prev) => prev.filter((id) => id !== memberId));
      await supabase
        .from('friend_requests')
        .delete()
        .eq('sender_id', user.id)
        .eq('receiver_id', memberId);
    } else {
      playSuccess();
      setFriendRequestIds((prev) => [...prev, memberId]);
      await supabase.from('friend_requests').insert({
        sender_id: user.id,
        receiver_id: memberId,
        status: 'pending',
      });
    }
  };

  const handleApplyModeration = async (
    authorId: string,
    _authorName: string,
    optionId: string
  ) => {
    if (!isAdmin || !user) return;
    const option = MODERATION_DURATIONS.find((o) => o.id === optionId);
    if (!option) return;

    const expiresAt =
      option.durationMs !== null
        ? new Date(Date.now() + option.durationMs).toISOString()
        : null;

    const supabase = createClient();
    const { error } = await supabase.from('user_moderations').upsert(
      {
        user_id: authorId,
        status: option.status,
        duration_label: option.label,
        expires_at: expiresAt,
        issued_by: user.id,
      },
      { onConflict: 'user_id' }
    );

    if (!error) {
      setModerationsByUser((prev) => ({
        ...prev,
        [authorId]: {
          userId: authorId,
          status: option.status,
          durationLabel: option.label,
          expiresAt,
        },
      }));
    }
  };

  const handleRemoveModeration = async (authorId: string) => {
    if (!isAdmin) return;
    const supabase = createClient();
    const { error } = await supabase
      .from('user_moderations')
      .delete()
      .eq('user_id', authorId);

    if (!error) {
      setModerationsByUser((prev) => {
        const next = { ...prev };
        delete next[authorId];
        return next;
      });
    }
  };

  const currentUserModeration = user
    ? moderationsByUser[user.id] ?? null
    : null;

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      {/* Crisp Page Heading */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-[#141517] dark:text-[#F7F8F8]">
          Community Feed
        </h1>
      </div>

      {/* Full-Width 3-Column Desktop Grid: 240px Channels | Center Feed | 300px Telemetry */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)_300px]">
        {/* Left Feed Channels */}
        <aside className="hidden lg:block lg:sticky lg:top-20 space-y-4">
          <div className="liquid-glass-legacy rounded-xl border p-3.5">
            <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#8A8F98]">
              Channels
            </p>
            <nav className="mt-2.5 space-y-0.5" aria-label="Feed categories">
              {FILTER_OPTIONS.map(({ value, label, icon: Icon }) => {
                const active = activeFilter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      playTabSwitch();
                      setSelectedFilter(value);
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                      active
                        ? 'bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                        : 'text-[#6E7075] hover:bg-[#F4F3EF] hover:text-[#141517] dark:text-[#8A8F98] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                      <span>{label}</span>
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.2 font-mono text-[11px] tabular-nums ${
                        active
                          ? 'bg-white/15 text-[#FAF9F6] dark:bg-[#08090A]/15 dark:text-[#08090A]'
                          : 'bg-[#F4F3EF] text-[#6E7075] dark:bg-[#17181B] dark:text-[#8A8F98]'
                      }`}
                    >
                      {categoryCounts[value]}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Center Feed Column */}
        <div className="min-w-0 space-y-4">
          {/* Linked Event Recruiting Banner */}
          {linkedBannerEvent && (
            <div className="liquid-glass flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs text-[#141517] dark:text-[#F7F8F8]">
              <div className="flex items-center gap-2.5">
                <CalendarDays className="h-4 w-4 shrink-0 text-[#3B82F6]" />
                <span>
                  Recruiting mode for{' '}
                  <strong className="font-semibold">
                    {linkedBannerEvent.title}
                  </strong>{' '}
                  ({linkedBannerEvent.teamSizeLimit}).
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openComposer('Team / Hackathon', linkedBannerEvent.id)}
                  className="rounded-md bg-[#141517] px-2.5 py-1 font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
                >
                  Post Request
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setSelectedFilter('All');
                    router.replace('/', { scroll: false });
                  }}
                  aria-label="Clear event filter"
                  className="rounded p-1 text-[#6E7075] hover:bg-[#F4F3EF] cursor-pointer dark:text-[#8A8F98] dark:hover:bg-[#17181B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Inline Post Composer Card */}
          <div className="liquid-glass-legacy rounded-xl border p-4">
            <div className="flex items-center gap-3">
              {user?.avatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  loading="lazy"
                  decoding="async"
                  className="h-8 w-8 shrink-0 rounded-md border border-[#E6E4DD] object-cover dark:border-[#222326]"
                />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#141517] text-xs font-semibold text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                  {user?.initials || 'EH'}
                </span>
              )}
              <button
                type="button"
                onClick={() => openComposer('Need Help')}
                className="flex flex-1 items-center justify-between rounded-lg border border-[#E6E4DD] bg-[#F4F3EF]/80 px-3.5 py-2 text-left text-sm text-[#6E7075] transition-all hover:bg-[#EAE8E1] active:scale-[0.99] cursor-pointer dark:border-[#222326] dark:bg-[#17181B]/80 dark:text-[#8A8F98] dark:hover:bg-[#1F2024]"
              >
                <span>
                  Share a build, ask for circuit help, or recruit for a hackathon...
                </span>
                <PenSquare className="ml-2 h-4 w-4 shrink-0 text-[#6E7075] dark:text-[#8A8F98]" />
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Category Pills */}
          <div
            className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Filter posts by category"
          >
            {(['All', ...POST_CATEGORIES] as FeedFilter[]).map((category) => {
              const active = activeFilter === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    playTabSwitch();
                    setSelectedFilter(category);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                    active
                      ? 'border-[#141517] bg-[#141517] text-[#FAF9F6] dark:border-[#E2E4E9] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                      : 'border-[#E6E4DD] bg-[#FFFFFF]/80 text-[#6E7075] hover:bg-[#F4F3EF] dark:border-[#222326] dark:bg-[#101113]/80 dark:text-[#8A8F98]'
                  }`}
                >
                  <span>{category}</span>
                  <span
                    className={`rounded px-1.5 py-0.2 font-mono text-[11px] tabular-nums ${
                      active
                        ? 'bg-white/15 text-[#FAF9F6] dark:bg-[#08090A]/15 dark:text-[#08090A]'
                        : 'bg-[#F4F3EF] text-[#6E7075] dark:bg-[#17181B] dark:text-[#8A8F98]'
                    }`}
                  >
                    {categoryCounts[category]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Post Stream */}
          {loadingFeed ? (
            <div className="space-y-4">
              <div className="h-44 animate-pulse rounded-xl bg-[#FFFFFF]/80 dark:bg-[#101113]/80" />
              <div className="h-44 animate-pulse rounded-xl bg-[#FFFFFF]/80 dark:bg-[#101113]/80" />
            </div>
          ) : filteredPosts.length > 0 ? (
            <div className="space-y-4">
              {filteredPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  bannedWords={bannedWords}
                  authorModeration={
                    post.authorId ? moderationsByUser[post.authorId] ?? null : null
                  }
                  currentUserModeration={currentUserModeration}
                  isFriendRequested={Boolean(
                    post.authorId && friendRequestIds.includes(post.authorId)
                  )}
                  onToggleUpvote={handleToggleUpvote}
                  onAddComment={handleAddComment}
                  onToggleCommentUpvote={handleToggleCommentUpvote}
                  onToggleConnect={handleToggleConnect}
                  onEditPost={handleEditPost}
                  onTogglePin={handleTogglePin}
                  onToggleLock={handleToggleLock}
                  onDeletePost={handleDeletePost}
                  onApplyModeration={handleApplyModeration}
                  onRemoveModeration={handleRemoveModeration}
                />
              ))}
            </div>
          ) : (
            <div className="liquid-glass rounded-xl border border-dashed p-10 text-center">
              <p className="text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
                {activeFilter === 'All'
                  ? 'No community posts yet'
                  : `No threads in ${activeFilter}`}
              </p>
              <button
                type="button"
                onClick={() =>
                  openComposer(
                    activeFilter === 'All' ? 'Need Help' : activeFilter
                  )
                }
                className="mt-4 rounded-md bg-[#141517] px-4 py-2 text-xs font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
              >
                Create Post
              </button>
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <Sidebar
          totalPostsCount={posts.length}
          friendRequestIds={friendRequestIds}
          onToggleConnect={handleToggleConnect}
        />
      </div>

      {/* Create Post Modal */}
      {isModalOpen && (
        <CreatePostModal
          key={`${modalInitialCategory}-${modalInitialEventId}`}
          isOpen={isModalOpen}
          initialCategory={modalInitialCategory}
          initialEventId={modalInitialEventId}
          events={events}
          bannedWords={bannedWords}
          currentUserModeration={currentUserModeration}
          onClose={closeModal}
          onSubmit={handleCreatePost}
        />
      )}
    </div>
  );
}
