'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { APPLE_SPRING, MODAL_ENTER_TRANSITION, TAP_FEEDBACK } from '@/lib/motion';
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
import { useSpiralRevealed } from '@/components/MotionProvider';
import TypewriterTitle from '@/components/TypewriterTitle';

const CreatePostModal = dynamic(() => import('@/components/CreatePostModal'), {
  ssr: false,
});
const Sidebar = dynamic(() => import('@/components/Sidebar'), {
  ssr: false,
});
import { useAuth } from '@/context/AuthContext';
import {
  containsBannedWord,
  MODERATION_DURATIONS,
  POST_CATEGORIES,
  type ClubEvent,
  type Post,
  type PostCategory,
} from '@/data/mockData';
import { uploadAttachmentsToStorage } from '@/lib/attachments';
import {
  fetchFeedBundle,
  type ActiveModeration,
} from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';
import { isValidUuid } from '@/lib/urlValidation';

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
  const spiralRevealed = useSpiralRevealed();

  const [posts, setPosts] = useState<Post[]>(initialData.posts);
  const [events, setEvents] = useState<ClubEvent[]>(initialData.events);
  const [bannedWords, setBannedWords] = useState<string[]>(
    initialData.bannedWords
  );
  const [friendRequestIds, setFriendRequestIds] = useState<string[]>(
    initialData.friendRequestIds
  );
  const [moderationsByUser, setModerationsByUser] = useState<
    Record<string, ActiveModeration>
  >(initialData.moderationsByUser);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const prevUserIdRef = useRef<string | null>(initialData.userId);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [editedCommentIds, setEditedCommentIds] = useState<string[]>([]);

  const savedStorageKey = `electrohub_saved_posts_v1_${user?.id ?? 'guest'}`;
  const editedCommentsStorageKey = 'electrohub_edited_comments_v1';

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const rawEdited = localStorage.getItem(editedCommentsStorageKey);
        if (rawEdited) {
          const parsed = JSON.parse(rawEdited);
          if (Array.isArray(parsed)) setEditedCommentIds(parsed);
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const rawSaved = localStorage.getItem(savedStorageKey);
        if (!rawSaved) {
          setSavedPostIds([]);
          return;
        }
        const parsed = JSON.parse(rawSaved);
        if (Array.isArray(parsed)) {
          setSavedPostIds(parsed);
        } else if (parsed && typeof parsed === 'object') {
          setSavedPostIds(Object.keys(parsed));
        } else {
          setSavedPostIds([]);
        }
      } catch {
        setSavedPostIds([]);
      }
    });
    return () => {
      active = false;
    };
  }, [savedStorageKey]);

  const handleToggleSavePost = useCallback(
    (postId: string, nextSaved: boolean) => {
      setSavedPostIds((prev) => {
        const next = nextSaved
          ? prev.includes(postId)
            ? prev
            : [...prev, postId]
          : prev.filter((id) => id !== postId);
        try {
          localStorage.setItem(savedStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [savedStorageKey]
  );

  const categoryParam = searchParams.get('category');
  const composeParam = searchParams.get('compose');
  const eventParam = searchParams.get('event');

  const [selectedFilter, setSelectedFilter] = useState<FeedFilter | null>(null);
  const [manualModalState, setManualModalState] = useState<{
    open: boolean;
    category: PostCategory;
    eventId: string;
  } | null>(null);
  const [hasOpenedModal, setHasOpenedModal] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [visibleCount, setVisibleCount] = useState(15);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    Promise.resolve().then(update);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const loadFeed = useCallback(async () => {
    const supabase = createClient();
    try {
      const bundle = await fetchFeedBundle(supabase, user?.id ?? null);
      setPosts(bundle.posts);
      setEvents(bundle.events);
      setBannedWords(bundle.bannedWords);
      setFriendRequestIds(bundle.friendRequestIds);
      setModerationsByUser(bundle.moderationsByUser);
    } finally {
      setLoadingFeed(false);
    }
  }, [user?.id]);

  useEffect(() => {
    const supabase = createClient();
    void supabase
      .from('banned_words')
      .select('word')
      .then(({ data }) => {
        if (data) {
          setBannedWords(data.map((w) => w.word));
        }
      });
  }, []);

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
    setHasOpenedModal(true);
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

    if (!isAdmin) {
      const { data: latestPost } = await supabase
        .from('posts')
        .select('created_at')
        .eq('author_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestPost?.created_at) {
        const elapsedMs = Date.now() - Date.parse(latestPost.created_at);
        const cooldownMs = 5 * 60 * 1000;
        if (elapsedMs >= 0 && elapsedMs < cooldownMs) {
          const remainingSec = Math.ceil((cooldownMs - elapsedMs) / 1000);
          const mins = Math.floor(remainingSec / 60);
          const secs = remainingSec % 60;
          const waitText =
            mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
          throw new Error(
            `You can only post once every 5 minutes. Please wait ${waitText} before posting again.`
          );
        }
      }
    }

    const { data: freshWordsData } = await supabase
      .from('banned_words')
      .select('word');
    const activeWords = freshWordsData
      ? freshWordsData.map((w) => w.word)
      : bannedWords;
    if (freshWordsData) {
      setBannedWords(activeWords);
    }

    const matchedWord = containsBannedWord(
      `${payload.title} ${payload.content} ${payload.tags.join(' ')}`,
      activeWords
    );
    if (matchedWord) {
      throw new Error(`Post contains a restricted word: "${matchedWord}"`);
    }

    let uploadedUrls: string[] = [];
    if (payload.files && payload.files.length > 0) {
      const draftId = crypto.randomUUID();
      uploadedUrls = await uploadAttachmentsToStorage(
        supabase,
        `${user.id}/${draftId}`,
        payload.files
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
      await loadFeed();
    }
  };

  const handleAddComment = async (
    postId: string,
    content: string,
    parentId?: string | null,
    files?: File[]
  ) => {
    if (!user) return;
    const supabase = createClient();

    let attachmentUrls: string[] = [];
    if (files && files.length > 0) {
      const draftId = crypto.randomUUID();
      attachmentUrls = await uploadAttachmentsToStorage(
        supabase,
        `${user.id}/comment-${draftId}`,
        files
      );
    }

    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: postId,
        author_id: user.id,
        parent_id: parentId ?? null,
        content,
        attachments: attachmentUrls,
      })
      .select('id')
      .single();

    if (error) {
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
              attachments:
                attachmentUrls.length > 0 ? attachmentUrls : undefined,
              upvotes: 0,
              isUpvoted: false,
            },
          ],
        };
      })
    );
  };

  const handleEditComment = async (
    postId: string,
    commentId: string,
    content: string
  ) => {
    if (!user) return;
    const supabase = createClient();
    const { error } = await supabase
      .from('comments')
      .update({ content })
      .eq('id', commentId);

    if (error) {
      throw new Error(error.message || 'Could not update comment.');
    }

    setEditedCommentIds((prev) => {
      if (prev.includes(commentId)) return prev;
      const next = [...prev, commentId];
      try {
        localStorage.setItem(editedCommentsStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          comments: post.comments.map((cm) =>
            cm.id === commentId ? { ...cm, content, isEdited: true } : cm
          ),
        };
      })
    );
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!user) return;
    const supabase = createClient();
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId);

    if (error) return;

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const toRemove = new Set<string>([commentId]);
        let added = true;
        while (added) {
          added = false;
          for (const cm of post.comments) {
            if (cm.parentId && toRemove.has(cm.parentId) && !toRemove.has(cm.id)) {
              toRemove.add(cm.id);
              added = true;
            }
          }
        }
        return {
          ...post,
          comments: post.comments.filter((cm) => !toRemove.has(cm.id)),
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
      await loadFeed();
    }
  };

  const handleToggleConnect = async (memberId: string) => {
    if (!user || !isValidUuid(memberId)) return;
    const supabase = createClient();
    const exists = friendRequestIds.includes(memberId);

    if (exists) {
      setFriendRequestIds((prev) => prev.filter((id) => id !== memberId));
      await supabase
        .from('friend_requests')
        .delete()
        .or(
          `and(sender_id.eq.${user.id},receiver_id.eq.${memberId}),and(sender_id.eq.${memberId},receiver_id.eq.${user.id})`
        );
    } else {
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
      {/* Centered Page Heading with Typewriter Effect */}
      <div className="mb-6 border-b border-black/[0.06] pb-6 text-center dark:border-white/[0.08]">
        <TypewriterTitle
          as="h1"
          sequences={[{ text: 'Community Feed', deleteAfter: false }]}
          autoLoop={false}
          paused={!spiralRevealed}
          typingSpeed={65}
          typos
          naturalVariance
          textClassName="text-2xl sm:text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]"
        />
      </div>

      {/* Full-Width 3-Column Desktop Grid: 260px Channels | Center Feed | 260px Telemetry */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)_260px]">
        {/* Left Feed Channels (de-boxed, floating on canvas) */}
        <aside className="hidden lg:block lg:sticky lg:top-20 space-y-2.5 py-1">
          <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
            Channels
          </p>
          <nav className="space-y-1" aria-label="Feed categories" data-arrow-nav="vertical">
            {FILTER_OPTIONS.map(({ value, label, icon: Icon }) => {
              const active = activeFilter === value;
              return (
                <m.button
                  key={value}
                  type="button"
                  whileTap={TAP_FEEDBACK}
                  onClick={() => {
                    setSelectedFilter(value);
                  }}
                  className={`relative flex w-full items-center justify-between py-1.5 pl-2.5 pr-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-[#141517] dark:text-[#FAF9F6]'
                      : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
                  }`}
                >
                  {active && (
                    <m.span
                      layoutId="feed-channel-indicator"
                      transition={APPLE_SPRING}
                      className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-[#141517] dark:bg-[#FAF9F6]"
                    />
                  )}
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                    <span>{label}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#52565E] dark:text-[#B2B7C0]">
                    {categoryCounts[value]}
                  </span>
                </m.button>
              );
            })}
          </nav>
        </aside>

        {/* Center Feed Column */}
        <div className="relative min-w-0 space-y-4">
          {/* Linked Event Recruiting Banner */}
          {linkedBannerEvent && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-black/[0.06] px-1 py-3 text-xs text-[#141517] dark:border-white/[0.08] dark:text-[#F7F8F8]">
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
                    setSelectedFilter('All');
                    router.replace('/', { scroll: false });
                  }}
                  aria-label="Clear event filter"
                  className="rounded p-1 text-[#6E7075] hover:bg-[#F4F3EF] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Inline Post Composer */}
          <div className="border-b border-black/[0.06] pb-4 dark:border-white/[0.08]">
            <div className="flex items-center gap-3">
              {user?.avatarUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  loading="lazy"
                  decoding="async"
                  className="h-8 w-8 shrink-0 rounded-md border border-black/[0.06] object-cover dark:border-[#222326]"
                />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#141517] text-xs font-semibold text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                  {user?.initials || 'EH'}
                </span>
              )}
              <m.button
                type="button"
                whileTap={TAP_FEEDBACK}
                onClick={() => openComposer('Need Help')}
                className="flex flex-1 items-center justify-between px-1 py-1.5 text-left text-sm text-[#52565E] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
              >
                <span>
                  Share a build, ask for circuit help, or recruit for a hackathon...
                </span>
                <PenSquare className="ml-2 h-4 w-4 shrink-0 text-[#52565E] dark:text-[#B2B7C0]" />
              </m.button>
            </div>
          </div>

          {/* Mobile Horizontal Category Tabs */}
          <div
            className="flex lg:hidden items-center gap-4 overflow-x-auto border-b border-black/[0.06] pb-2 dark:border-white/[0.08]"
            role="tablist"
            aria-label="Filter posts by category"
          >
            {(['All', ...POST_CATEGORIES] as FeedFilter[]).map((category) => {
              const active = activeFilter === category;
              return (
                <m.button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  whileTap={TAP_FEEDBACK}
                  onClick={() => {
                    setSelectedFilter(category);
                  }}
                  className={`relative inline-flex shrink-0 items-center gap-1.5 pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-[#141517] dark:text-[#FAF9F6]'
                      : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
                  }`}
                >
                  <span>{category}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#52565E] dark:text-[#B2B7C0]">
                    {categoryCounts[category]}
                  </span>
                  {active && (
                    <m.span
                      layoutId="feed-mobile-tab"
                      transition={APPLE_SPRING}
                      className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#141517] dark:bg-[#FAF9F6]"
                    />
                  )}
                </m.button>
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
            <>
              <div className="divide-y divide-white/[0.08]">
                <AnimatePresence initial={false}>
                  {filteredPosts.slice(0, visibleCount).map((post) => (
                    <m.div
                      key={post.id}
                      initial={{ opacity: 0, y: 12, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.985 }}
                      transition={MODAL_ENTER_TRANSITION}
                    >
                      <PostCard
                        post={{
                          ...post,
                          comments: post.comments.map((cm) =>
                            editedCommentIds.includes(cm.id)
                              ? { ...cm, isEdited: true }
                              : cm
                          ),
                        }}
                        bannedWords={bannedWords}
                        authorModeration={
                          post.authorId ? moderationsByUser[post.authorId] ?? null : null
                        }
                        currentUserModeration={currentUserModeration}
                        isFriendRequested={Boolean(
                          post.authorId && friendRequestIds.includes(post.authorId)
                        )}
                        isSaved={savedPostIds.includes(post.id)}
                        onToggleSave={handleToggleSavePost}
                        onToggleUpvote={handleToggleUpvote}
                        onAddComment={handleAddComment}
                        onEditComment={handleEditComment}
                        onDeleteComment={handleDeleteComment}
                        onToggleCommentUpvote={handleToggleCommentUpvote}
                        onToggleConnect={handleToggleConnect}
                        onEditPost={handleEditPost}
                        onTogglePin={handleTogglePin}
                        onToggleLock={handleToggleLock}
                        onDeletePost={handleDeletePost}
                        onApplyModeration={handleApplyModeration}
                        onRemoveModeration={handleRemoveModeration}
                      />
                    </m.div>
                  ))}
                </AnimatePresence>
              </div>
              {filteredPosts.length > visibleCount && (
                <div className="pt-4 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + 15)}
                    className="rounded-md border border-black/[0.06] bg-[#F4F3EF] px-4 py-2 text-xs font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] cursor-pointer dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#FAF9F6] dark:hover:bg-white/[0.08]"
                  >
                    Load more posts ({filteredPosts.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center">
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

        {/* Right Sidebar (desktop only — never downloaded or subscribed on mobile) */}
        {isDesktop && (
          <Sidebar
            totalPostsCount={posts.length}
            friendRequestIds={friendRequestIds}
            onToggleConnect={handleToggleConnect}
          />
        )}
      </div>

      {/* Create Post Modal */}
      {(isModalOpen || hasOpenedModal) && (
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
