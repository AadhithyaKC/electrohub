'use client';

import { useEffect, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowBigUp,
  Ban,
  CalendarDays,
  Check,
  Clock,
  Edit3,
  Flag,
  Lock,
  MessageSquare,
  MoreVertical,
  Pin,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserPlus,
  X,
} from 'lucide-react';

const ImageLightboxModal = dynamic(
  () => import('@/components/ImageLightboxModal'),
  { ssr: false }
);
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_BANNED_WORDS,
  MODERATION_DURATIONS,
  type Post,
  type PostCategory,
  containsBannedWord,
} from '@/data/mockData';
import type { ActiveModeration } from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';
import { playClick, playError, playSuccess, playUpvote } from '@/lib/sound';

const REPORT_REASONS = [
  'Spam or self-promotion',
  'Harassment or abuse',
  'Off-topic / not ECE',
  'Misinformation',
] as const;

interface PostCardProps {
  post: Post;
  bannedWords?: string[];
  authorModeration?: ActiveModeration | null;
  currentUserModeration?: ActiveModeration | null;
  isFriendRequested?: boolean;
  onToggleUpvote: (postId: string) => void;
  onAddComment: (
    postId: string,
    content: string,
    parentId?: string | null
  ) => Promise<void> | void;
  onToggleCommentUpvote?: (postId: string, commentId: string) => void;
  onToggleConnect?: (authorId: string, authorName: string) => void;
  onEditPost?: (
    postId: string,
    payload: { title: string; content: string; tags: string[] }
  ) => Promise<void> | void;
  onTogglePin?: (postId: string) => void;
  onToggleLock?: (postId: string) => void;
  onDeletePost?: (postId: string) => void;
  onApplyModeration?: (
    authorId: string,
    authorName: string,
    optionId: string
  ) => void;
  onRemoveModeration?: (authorId: string, authorName: string) => void;
}

const CATEGORY_STYLES: Record<PostCategory, string> = {
  Achievements:
    'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  'Need Help':
    'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
  'Team / Hackathon':
    'border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]',
  'Join Group':
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
};

export default function PostCard({
  post,
  bannedWords = DEFAULT_BANNED_WORDS,
  authorModeration = null,
  currentUserModeration = null,
  isFriendRequested = false,
  onToggleUpvote,
  onAddComment,
  onToggleCommentUpvote,
  onToggleConnect,
  onEditPost,
  onTogglePin,
  onToggleLock,
  onDeletePost,
  onApplyModeration,
  onRemoveModeration,
}: PostCardProps) {
  const { user, isAdmin, requireAuth } = useAuth();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');
  const [replyingTo, setReplyingTo] = useState<{
    rootId: string;
    targetId: string;
    targetName: string;
  } | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyError, setReplyError] = useState('');
  const [expandedThreads, setExpandedThreads] = useState<
    Record<string, boolean>
  >({});
  const [upvoteAnimKey, setUpvoteAnimKey] = useState(0);
  const [restrictModalOpen, setRestrictModalOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isEditingPost, setIsEditingPost] = useState(false);
  const [editTitle, setEditTitle] = useState(post.title);
  const [editContent, setEditContent] = useState(post.content);
  const [editTagsInput, setEditTagsInput] = useState(post.tags.join(', '));
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportedByMe, setReportedByMe] = useState(false);

  const isRequestSent = isFriendRequested;
  const isOwnPost = Boolean(
    post.isMine ||
      (user && post.authorId && user.id === post.authorId) ||
      user?.name === post.authorName
  );
  const images = post.images ?? [];

  useEffect(() => {
    if (lightboxIndex === null || images.length === 0) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playClick();
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        playClick();
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev + 1) % images.length
        );
      } else if (e.key === 'ArrowLeft') {
        playClick();
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev - 1 + images.length) % images.length
        );
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, images.length]);

  const handleUpvote = () => {
    if (!requireAuth('upvote community posts')) return;
    playUpvote();
    setUpvoteAnimKey((k) => k + 1);
    onToggleUpvote(post.id);
  };

  const handleConnect = () => {
    if (!requireAuth(`connect with ${post.authorName}`)) return;
    if (!post.authorId || !onToggleConnect) return;
    onToggleConnect(post.authorId, post.authorName);
  };

  const handleApplyModeration = (optionId: string) => {
    if (!isAdmin || isOwnPost || !post.authorId || !onApplyModeration) return;
    onApplyModeration(post.authorId, post.authorName, optionId);
    playSuccess();
    setRestrictModalOpen(false);
  };

  const handleRemoveModeration = () => {
    if (!isAdmin || !post.authorId || !onRemoveModeration) return;
    onRemoveModeration(post.authorId, post.authorName);
    playClick();
    setRestrictModalOpen(false);
  };

  const handleSubmitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (post.isLocked) return;
    if (!requireAuth('comment on community posts')) return;

    if (user && currentUserModeration) {
      playError();
      setCommentError(
        currentUserModeration.status === 'banned'
          ? 'Your account is permanently banned.'
          : `Your account is restricted (${currentUserModeration.durationLabel}).`
      );
      return;
    }

    const trimmed = commentText.trim();
    if (!trimmed) return;

    const matchedWord = containsBannedWord(trimmed, bannedWords);
    if (matchedWord) {
      playError();
      setCommentError(`Comment contains a restricted word: "${matchedWord}"`);
      return;
    }

    setCommentError('');
    await onAddComment(post.id, trimmed, null);
    playSuccess();
    setCommentText('');
    setCommentsOpen(true);
  };

  const handleSubmitReply = async (e: FormEvent) => {
    e.preventDefault();
    if (post.isLocked || !replyingTo) return;
    if (!requireAuth('reply to comments')) return;

    if (user && currentUserModeration) {
      playError();
      setReplyError(
        currentUserModeration.status === 'banned'
          ? 'Your account is permanently banned.'
          : `Your account is restricted (${currentUserModeration.durationLabel}).`
      );
      return;
    }

    const trimmed = replyText.trim();
    if (!trimmed) return;

    const matchedWord = containsBannedWord(trimmed, bannedWords);
    if (matchedWord) {
      playError();
      setReplyError(`Reply contains a restricted word: "${matchedWord}"`);
      return;
    }

    const finalContent =
      replyingTo.targetId !== replyingTo.rootId &&
      !trimmed.startsWith(`@${replyingTo.targetName}`)
        ? `@${replyingTo.targetName} ${trimmed}`
        : trimmed;

    setReplyError('');
    await onAddComment(post.id, finalContent, replyingTo.rootId);
    playSuccess();
    setExpandedThreads((prev) => ({ ...prev, [replyingTo.rootId]: true }));
    setReplyText('');
    setReplyingTo(null);
  };

  const handleCommentUpvoteClick = (commentId: string) => {
    if (!requireAuth('upvote comments')) return;
    if (user && currentUserModeration) {
      playError();
      return;
    }
    playUpvote();
    onToggleCommentUpvote?.(post.id, commentId);
  };

  const commentById = new Map(post.comments.map((c) => [c.id, c]));
  const topLevelComments = post.comments.filter(
    (c) => !c.parentId || !commentById.has(c.parentId)
  );
  const repliesByRootId = new Map<string, typeof post.comments>();
  post.comments.forEach((c) => {
    if (!c.parentId || !commentById.has(c.parentId)) return;
    let rootId = c.parentId;
    const seen = new Set<string>([c.id]);
    while (rootId) {
      if (seen.has(rootId)) break;
      seen.add(rootId);
      const parent = commentById.get(rootId);
      if (!parent?.parentId || !commentById.has(parent.parentId)) break;
      rootId = parent.parentId;
    }
    const existing = repliesByRootId.get(rootId) ?? [];
    existing.push(c);
    repliesByRootId.set(rootId, existing);
  });

  const renderCommentNode = (
    comment: (typeof post.comments)[number],
    rootId: string,
    isReply: boolean
  ) => (
    <div key={comment.id} className="flex items-start gap-2.5">
      {comment.authorAvatarUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={comment.authorAvatarUrl}
          alt={comment.authorName}
          loading="lazy"
          decoding="async"
          className={`mt-0.5 shrink-0 rounded border border-[#E6E4DD] object-cover dark:border-[#222326] ${
            isReply ? 'h-5 w-5' : 'h-6 w-6'
          }`}
        />
      ) : (
        <span
          className={`mt-0.5 flex shrink-0 items-center justify-center rounded text-[10px] font-semibold ${
            isReply ? 'h-5 w-5' : 'h-6 w-6'
          } ${comment.avatarColor}`}
        >
          {comment.authorInitials}
        </span>
      )}
      <div className="min-w-0 flex-1 rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3.5 py-2.5 dark:border-[#222326] dark:bg-[#101113]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#141517] dark:text-[#F7F8F8]">
            {comment.authorName}
          </span>
          <span className="text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
            {comment.authorRole} · {comment.timestamp}
          </span>
        </div>
        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#6E7075] dark:text-[#8A8F98]">
          {comment.content}
        </p>
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleCommentUpvoteClick(comment.id)}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
              comment.isUpvoted
                ? 'bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                : 'text-[#6E7075] hover:bg-[#F4F3EF] hover:text-[#141517] dark:text-[#8A8F98] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]'
            }`}
          >
            <ArrowBigUp
              className={`h-3.5 w-3.5 ${
                comment.isUpvoted ? 'fill-[#3B82F6] text-[#3B82F6]' : ''
              }`}
              strokeWidth={1.9}
            />
            <span className="tabular-nums">{comment.upvotes ?? 0}</span>
          </button>

          {!post.isLocked && (
            <button
              type="button"
              onClick={() => {
                if (!requireAuth('reply to comments')) return;
                playClick();
                setReplyError('');
                setReplyingTo({
                  rootId,
                  targetId: comment.id,
                  targetName: comment.authorName,
                });
              }}
              className="text-[11px] font-medium text-[#6E7075] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#8A8F98] dark:hover:text-[#F7F8F8]"
            >
              Reply
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const handleSavePostEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOwnPost || !onEditPost || savingEdit) return;
    const cleanTitle = editTitle.trim();
    const cleanContent = editContent.trim();
    if (!cleanTitle || !cleanContent) {
      playError();
      setEditError('Title and details cannot be empty.');
      return;
    }
    const matchedWord = containsBannedWord(
      `${cleanTitle} ${cleanContent} ${editTagsInput}`,
      bannedWords
    );
    if (matchedWord) {
      playError();
      setEditError(`Post contains a restricted word: "${matchedWord}"`);
      return;
    }
    const tags = editTagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean)
      .slice(0, 5);

    setEditError('');
    setSavingEdit(true);
    try {
      await onEditPost(post.id, {
        title: cleanTitle,
        content: cleanContent,
        tags,
      });
      playSuccess();
      setIsEditingPost(false);
    } catch (err) {
      playError();
      setEditError(
        err instanceof Error ? err.message : 'Failed to update post.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || reporting) return;
    setReporting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from('post_reports').upsert(
        {
          post_id: post.id,
          reporter_id: user.id,
          reason: reportReason,
          details: reportDetails.trim() || null,
        },
        { onConflict: 'post_id,reporter_id' }
      );
      if (error) {
        playError();
        return;
      }
      playSuccess();
      setReportedByMe(true);
      setReportModalOpen(false);
      setReportDetails('');
    } finally {
      setReporting(false);
    }
  };

  return (
    <>
      <article className="liquid-glass min-w-0 rounded-xl border p-4 sm:p-5 transition-colors duration-150 hover:border-[#D0CEC4] dark:hover:border-[#2E3035]">
        {/* Author + Category Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {post.authorAvatarUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={post.authorAvatarUrl}
                alt={post.authorName}
                loading="lazy"
                decoding="async"
                className="h-9 w-9 shrink-0 rounded-md border border-[#E6E4DD] object-cover dark:border-[#222326]"
              />
            ) : (
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#141517] text-xs font-semibold text-white ring-1 ring-black/10 dark:ring-white/10 ${post.avatarColor}`}
              >
                {post.authorInitials}
              </span>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                  {post.authorName}
                </span>
                {!isOwnPost && (
                  <button
                    type="button"
                    onClick={handleConnect}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-all active:scale-[0.97] cursor-pointer ${
                      isRequestSent
                        ? 'animate-pop border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#8A8F98] dark:hover:text-[#F7F8F8]'
                    }`}
                  >
                    {isRequestSent ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Request Sent</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3" />
                        <span>Connect</span>
                      </>
                    )}
                  </button>
                )}
                {authorModeration && (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-400">
                    <Ban className="h-3 w-3" />
                    <span>
                      {authorModeration.status === 'banned'
                        ? 'Banned'
                        : `Restricted · ${authorModeration.durationLabel}`}
                    </span>
                  </span>
                )}
                {post.isPinned && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#F4F3EF] px-1.5 py-0.5 text-[11px] font-medium text-[#6E7075] dark:bg-[#17181B] dark:text-[#8A8F98]">
                    <Pin className="h-3 w-3" />
                    Pinned
                  </span>
                )}
                {post.isLocked && (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-400">
                    <Lock className="h-3 w-3" />
                    Locked
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6E7075] dark:text-[#8A8F98]">
                {post.authorRole} · {post.timestamp}
              </p>
            </div>
          </div>

          <div className="relative flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${CATEGORY_STYLES[post.category]}`}
            >
              {post.category}
            </span>

            {reportedByMe && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                <Flag className="h-2.5 w-2.5" />
                Reported
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                playClick();
                setMenuOpen((prev) => !prev);
              }}
              aria-label="Post options"
              aria-expanded={menuOpen}
              className="rounded-md p-1 text-[#6E7075] transition-colors hover:bg-[#F4F3EF] hover:text-[#141517] cursor-pointer dark:text-[#8A8F98] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div
                className="liquid-glass absolute top-8 right-0 z-30 w-40 rounded-lg border p-1 shadow-lg"
                onMouseLeave={() => setMenuOpen(false)}
              >
                {isOwnPost && !post.isLocked && onEditPost && (
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setEditTitle(post.title);
                      setEditContent(post.content);
                      setEditTagsInput(post.tags.join(', '));
                      setEditError('');
                      setIsEditingPost(true);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-[#141517] transition-colors hover:bg-[#F4F3EF] cursor-pointer dark:text-[#F7F8F8] dark:hover:bg-[#17181B]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                )}

                {(isOwnPost || isAdmin) && onDeletePost && (
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setMenuOpen(false);
                      onDeletePost(post.id);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-rose-700 transition-colors hover:bg-rose-500/10 cursor-pointer dark:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (!requireAuth('report this post')) return;
                    playClick();
                    setReportModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/10 cursor-pointer dark:text-amber-400"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>{reportedByMe ? 'Reported' : 'Report'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Linked Event Pill */}
        {post.linkedEventTitle && (
          <div className="mt-3">
            <Link
              href="/events"
              onClick={() => playClick()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-2.5 py-1 text-xs font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
            >
              <CalendarDays className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>Recruiting for: {post.linkedEventTitle}</span>
            </Link>
          </div>
        )}

        {/* Title & Body (or Inline Author Edit Form) */}
        {isEditingPost ? (
          <form onSubmit={handleSavePostEdit} className="mt-3.5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                Title
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                Details
              </label>
              <textarea
                rows={4}
                required
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
                Technical Tags (comma-separated)
              </label>
              <input
                type="text"
                value={editTagsInput}
                onChange={(e) => setEditTagsInput(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
            {editError && (
              <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400">
                {editError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setIsEditingPost(false);
                }}
                className="rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141517] hover:bg-[#F4F3EF] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-md bg-[#141517] px-3.5 py-1.5 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2C30] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-3.5">
            <h3 className="text-base sm:text-[17px] font-semibold leading-snug text-[#141517] dark:text-[#F7F8F8]">
              {post.title}
            </h3>
            <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-[#6E7075] dark:text-[#8A8F98]">
              {post.content}
            </p>
          </div>
        )}

        {/* Adaptive Photo Grid (1, 2, or 3 images) */}
        {images.length > 0 && (
          <div className="mt-3.5">
            {images.length === 1 && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setLightboxIndex(0);
                }}
                className="block w-full overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] transition-opacity hover:opacity-95 cursor-pointer dark:border-[#222326] dark:bg-[#17181B]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={images[0]}
                  alt={`${post.title} attachment 1`}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[16/9] max-h-80 w-full object-cover"
                />
              </button>
            )}

            {images.length === 2 && (
              <div className="grid grid-cols-2 gap-1.5">
                {images.map((src, idx) => (
                  <button
                    key={src + idx}
                    type="button"
                    onClick={() => {
                      playClick();
                      setLightboxIndex(idx);
                    }}
                    className="overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] transition-opacity hover:opacity-95 cursor-pointer dark:border-[#222326] dark:bg-[#17181B]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`${post.title} attachment ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {images.length >= 3 && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setLightboxIndex(0);
                  }}
                  className="row-span-2 overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] transition-opacity hover:opacity-95 cursor-pointer dark:border-[#222326] dark:bg-[#17181B]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={images[0]}
                    alt={`${post.title} attachment 1`}
                    loading="lazy"
                    decoding="async"
                    className="h-full min-h-[210px] w-full object-cover"
                  />
                </button>
                {images.slice(1, 3).map((src, idx) => (
                  <button
                    key={src + idx}
                    type="button"
                    onClick={() => {
                      playClick();
                      setLightboxIndex(idx + 1);
                    }}
                    className="overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] transition-opacity hover:opacity-95 cursor-pointer dark:border-[#222326] dark:bg-[#17181B]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`${post.title} attachment ${idx + 2}`}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Technical Tags */}
        {post.tags.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="rounded border border-[#E6E4DD] bg-[#F4F3EF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#6E7075] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#8A8F98]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Action Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E4DD] pt-3.5 dark:border-[#222326]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUpvote}
              aria-pressed={Boolean(post.isUpvoted)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                post.isUpvoted
                  ? 'border-[#3B82F6]/50 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E6E4DD] bg-[#FFFFFF] text-[#6E7075] hover:bg-[#F4F3EF] hover:text-[#141517] dark:border-[#222326] dark:bg-[#101113] dark:text-[#8A8F98] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]'
              }`}
            >
              <ArrowBigUp
                key={upvoteAnimKey}
                className={`h-4 w-4 ${
                  post.isUpvoted ? 'fill-current animate-pop' : ''
                }`}
              />
              <span className="font-mono tabular-nums">{post.upvotes}</span>
              <span>Upvote</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playClick();
                setCommentsOpen((prev) => !prev);
              }}
              aria-expanded={commentsOpen}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#6E7075] transition-all hover:bg-[#F4F3EF] hover:text-[#141517] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#101113] dark:text-[#8A8F98] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">{post.comments.length}</span>
              <span>{post.comments.length === 1 ? 'Comment' : 'Comments'}</span>
            </button>
          </div>

          {/* Admin Moderation Controls */}
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <ShieldCheck className="h-3 w-3" />
              </span>
              {onTogglePin && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    onTogglePin(post.id);
                  }}
                  title={post.isPinned ? 'Unpin post' : 'Pin post'}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-2 py-1 text-[11px] font-medium text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                >
                  <Pin className="h-3 w-3" />
                  <span>{post.isPinned ? 'Unpin' : 'Pin'}</span>
                </button>
              )}
              {onToggleLock && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    onToggleLock(post.id);
                  }}
                  title={post.isLocked ? 'Unlock post' : 'Lock post'}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-2 py-1 text-[11px] font-medium text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                >
                  {post.isLocked ? (
                    <>
                      <Unlock className="h-3 w-3" />
                      <span>Unlock</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3" />
                      <span>Lock</span>
                    </>
                  )}
                </button>
              )}
              {!isOwnPost && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setRestrictModalOpen(true);
                  }}
                  title="Restrict or ban user"
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-all active:scale-[0.97] cursor-pointer ${
                    authorModeration
                      ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                  }`}
                >
                  <Ban className="h-3 w-3" />
                  <span>
                    {authorModeration
                      ? authorModeration.status === 'banned'
                        ? 'Banned'
                        : 'Restricted'
                      : 'Restrict User'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Expandable Comments Drawer */}
        {commentsOpen && (
          <div className="mt-4 space-y-3 rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] p-4 dark:border-[#222326] dark:bg-[#08090A]">
            {topLevelComments.length > 0 ? (
              <div className="space-y-3">
                {topLevelComments.map((comment) => {
                  const replies = repliesByRootId.get(comment.id) ?? [];
                  const isExpanded = Boolean(expandedThreads[comment.id]);
                  const isReplyingHere = replyingTo?.rootId === comment.id;

                  return (
                    <div key={comment.id} className="space-y-2">
                      {renderCommentNode(comment, comment.id, false)}

                      {isReplyingHere && (
                        <form
                          onSubmit={handleSubmitReply}
                          className="ml-3.5 space-y-1.5 border-l-2 border-[#E6E4DD] pl-2.5 sm:ml-8 sm:pl-3 dark:border-[#222326]"
                        >
                          {replyError && (
                            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-400">
                              {replyError}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                            <input
                              type="text"
                              autoFocus
                              value={replyText}
                              onChange={(e) => {
                                setReplyText(e.target.value);
                                if (replyError) setReplyError('');
                              }}
                              placeholder={`Reply to ${replyingTo.targetName}...`}
                              className="min-w-0 flex-1 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#101113] dark:text-[#F7F8F8] dark:placeholder-[#8A8F98]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingTo(null);
                                setReplyText('');
                                setReplyError('');
                              }}
                              className="rounded-md px-2 py-1.5 text-[11px] font-medium text-[#6E7075] hover:text-[#141517] cursor-pointer dark:text-[#8A8F98] dark:hover:text-[#F7F8F8]"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={!replyText.trim()}
                              className="inline-flex items-center gap-1 rounded-md bg-[#141517] px-2.5 py-1.5 text-[11px] font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] disabled:opacity-45 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
                            >
                              <Send className="h-3 w-3" />
                              <span>Reply</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {replies.length > 0 && (
                        <div className="ml-3.5 border-l-2 border-[#E6E4DD] pl-2.5 sm:ml-8 sm:pl-3 dark:border-[#222326]">
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              setExpandedThreads((prev) => ({
                                ...prev,
                                [comment.id]: !isExpanded,
                              }));
                            }}
                            className="mb-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#3B82F6] hover:bg-[#3B82F6]/10 cursor-pointer"
                          >
                            <span>
                              {isExpanded
                                ? `Hide ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`
                                : `View ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="space-y-2 pt-1">
                              {replies.map((reply) =>
                                renderCommentNode(reply, comment.id, true)
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#6E7075] dark:text-[#8A8F98]">
                No replies yet.
              </p>
            )}

            {post.isLocked ? (
              <p className="flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400">
                <Lock className="h-3.5 w-3.5" />
                <span>Thread locked by admin.</span>
              </p>
            ) : (
              <form onSubmit={handleSubmitComment} className="space-y-2 pt-1">
                {commentError && (
                  <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-400">
                    {commentError}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => {
                      setCommentText(e.target.value);
                      if (commentError) setCommentError('');
                    }}
                    placeholder="Write a reply..."
                    className="min-w-0 flex-1 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#101113] dark:text-[#F7F8F8] dark:placeholder-[#8A8F98]"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#141517] px-3 py-2 text-xs font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Reply</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </article>

      {/* Report Post Modal */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setReportModalOpen(false)}
        >
          <div
            className="animate-modal-in liquid-glass w-full max-w-sm rounded-2xl border p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E6E4DD] pb-3 dark:border-[#222326]">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                  Report Post
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="rounded p-1 text-[#6E7075] hover:bg-[#F4F3EF] cursor-pointer dark:text-[#8A8F98] dark:hover:bg-[#17181B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="mt-4 space-y-3">
              <div className="space-y-1.5">
                {REPORT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      playClick();
                      setReportReason(reason);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                      reportReason === reason
                        ? 'border-amber-500/50 bg-amber-500/10 text-[#141517] dark:text-[#F7F8F8]'
                        : 'border-[#E6E4DD] bg-[#F4F3EF]/80 text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B]/80 dark:text-[#8A8F98]'
                    }`}
                  >
                    <span>{reason}</span>
                    {reportReason === reason && (
                      <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    )}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E7075] dark:text-[#8A8F98]">
                  Additional details (optional)
                </label>
                <textarea
                  rows={2}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReportModalOpen(false)}
                  className="rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141517] hover:bg-[#F4F3EF] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reporting}
                  className="rounded-md bg-[#141517] px-3.5 py-1.5 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2C30] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
                >
                  {reporting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WhatsApp-Style Restrict / Ban User Modal */}
      {restrictModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`Moderate ${post.authorName}`}
          onClick={() => {
            playClick();
            setRestrictModalOpen(false);
          }}
        >
          <div
            className="animate-modal-in w-full max-w-sm rounded-2xl border border-[#E6E4DD]/80 bg-[#FFFFFF]/90 p-5 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_24px_60px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.65)] dark:border-[#222326] dark:bg-[#101113]/90 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E6E4DD] pb-3 dark:border-[#222326]">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                  Restrict or Ban {post.authorName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setRestrictModalOpen(false);
                }}
                aria-label="Close moderation dialog"
                className="rounded-md p-1 text-[#6E7075] hover:bg-[#F4F3EF] cursor-pointer dark:text-[#8A8F98] dark:hover:bg-[#17181B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3.5 space-y-1.5">
              {MODERATION_DURATIONS.map((opt) => {
                const isBan = opt.status === 'banned';
                const isSelected =
                  authorModeration?.durationLabel === opt.label &&
                  authorModeration?.status === opt.status;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleApplyModeration(opt.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-all active:scale-[0.98] cursor-pointer ${
                      isBan
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-400'
                        : isSelected
                        ? 'border-[#3B82F6]/50 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                        : 'border-[#E6E4DD] bg-[#F4F3EF]/70 text-[#141517] hover:bg-[#EAE8E1] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {isBan ? (
                        <Ban className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      <span>{opt.label}</span>
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}

              {authorModeration && (
                <button
                  type="button"
                  onClick={handleRemoveModeration}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition-all hover:bg-emerald-500/15 active:scale-[0.98] cursor-pointer dark:text-emerald-400"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Remove Restriction / Unban</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Lightbox Photo Viewer Modal */}
      {lightboxIndex !== null && images[lightboxIndex] && (
        <ImageLightboxModal
          images={images}
          currentIndex={lightboxIndex}
          title={post.title}
          onChangeIndex={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </>
  );
}
