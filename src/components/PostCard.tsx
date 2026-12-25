'use client';

import { memo, useEffect, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import {
  APPLE_SPRING,
  BACKDROP_VARIANTS,
  MODAL_ENTER_TRANSITION,
  MODAL_VARIANTS,
  POPOVER_VARIANTS,
  TAP_FEEDBACK,
} from '@/lib/motion';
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
  Rocket,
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
import AttachmentList from '@/components/AttachmentList';
import AttachmentUploadField from '@/components/AttachmentUploadField';
import SaveButton from '@/components/SaveButton';
import { isImageAttachment } from '@/lib/attachments';
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_BANNED_WORDS,
  MODERATION_DURATIONS,
  type Post,
  containsBannedWord,
} from '@/data/mockData';
import type { ActiveModeration } from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';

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
  isSaved?: boolean;
  onToggleSave?: (postId: string, saved: boolean) => void;
  onToggleUpvote: (postId: string) => void;
  onAddComment: (
    postId: string,
    content: string,
    parentId?: string | null,
    files?: File[]
  ) => Promise<void> | void;
  onEditComment?: (
    postId: string,
    commentId: string,
    content: string
  ) => Promise<void> | void;
  onDeleteComment?: (postId: string, commentId: string) => Promise<void> | void;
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

function PostCard({
  post,
  bannedWords = DEFAULT_BANNED_WORDS,
  authorModeration = null,
  currentUserModeration = null,
  isFriendRequested = false,
  isSaved = false,
  onToggleSave,
  onToggleUpvote,
  onAddComment,
  onEditComment,
  onDeleteComment,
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
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [editCommentError, setEditCommentError] = useState('');
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | null>(null);
  const [expandedThreads, setExpandedThreads] = useState<
    Record<string, boolean>
  >({});
  const [upvoteAnimKey, setUpvoteAnimKey] = useState(0);
  const [commentRocketKey, setCommentRocketKey] = useState(0);
  const [replyRocketKey, setReplyRocketKey] = useState(0);
  const [commentFiles, setCommentFiles] = useState<File[]>([]);
  const [commentUploadKey, setCommentUploadKey] = useState(0);
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [replyUploadKey, setReplyUploadKey] = useState(0);
  const [restrictModalOpen, setRestrictModalOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isEditingPost, setIsEditingPost] = useState(false);
  const [editTitle, setEditTitle] = useState(post.title);
  const [editContent, setEditContent] = useState(post.content);
  const [editTagsInput, setEditTagsInput] = useState(post.tags.join(', '));
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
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
  const attachments = post.images ?? [];
  const images = attachments.filter(isImageAttachment);

  useEffect(() => {
    if (lightboxIndex === null || images.length === 0) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev + 1) % images.length
        );
      } else if (e.key === 'ArrowLeft') {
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
    setRestrictModalOpen(false);
  };

  const handleRemoveModeration = () => {
    if (!isAdmin || !post.authorId || !onRemoveModeration) return;
    onRemoveModeration(post.authorId, post.authorName);
    setRestrictModalOpen(false);
  };

  const handleSubmitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (post.isLocked) return;
    if (!requireAuth('comment on community posts')) return;

    if (user && currentUserModeration) {
      setCommentError(
        currentUserModeration.status === 'banned'
          ? 'Your account is permanently banned.'
          : `Your account is restricted (${currentUserModeration.durationLabel}).`
      );
      return;
    }

    const trimmed = commentText.trim();
    if (!trimmed && commentFiles.length === 0) return;

    const finalContent = trimmed || 'Shared an attachment';

    const matchedWord = containsBannedWord(finalContent, bannedWords);
    if (matchedWord) {
      setCommentError(`Comment contains a restricted word: "${matchedWord}"`);
      return;
    }

    setCommentError('');
    setCommentRocketKey((prev) => prev + 1);
    const filesToUpload = commentFiles.length > 0 ? [...commentFiles] : undefined;
    await onAddComment(post.id, finalContent, null, filesToUpload);
    setCommentText('');
    setCommentFiles([]);
    setCommentUploadKey((prev) => prev + 1);
    setCommentsOpen(true);
  };

  const handleSubmitReply = async (e: FormEvent) => {
    e.preventDefault();
    if (post.isLocked || !replyingTo) return;
    if (!requireAuth('reply to comments')) return;

    if (user && currentUserModeration) {
      setReplyError(
        currentUserModeration.status === 'banned'
          ? 'Your account is permanently banned.'
          : `Your account is restricted (${currentUserModeration.durationLabel}).`
      );
      return;
    }

    const trimmed = replyText.trim();
    if (!trimmed && replyFiles.length === 0) return;

    const baseContent = trimmed || 'Shared an attachment';

    const matchedWord = containsBannedWord(baseContent, bannedWords);
    if (matchedWord) {
      setReplyError(`Reply contains a restricted word: "${matchedWord}"`);
      return;
    }

    const finalContent =
      replyingTo.targetId !== replyingTo.rootId &&
      !baseContent.startsWith(`@${replyingTo.targetName}`)
        ? `@${replyingTo.targetName} ${baseContent}`
        : baseContent;

    setReplyError('');
    setReplyRocketKey((prev) => prev + 1);
    const filesToUpload = replyFiles.length > 0 ? [...replyFiles] : undefined;
    await onAddComment(post.id, finalContent, replyingTo.rootId, filesToUpload);
    setExpandedThreads((prev) => ({ ...prev, [replyingTo.rootId]: true }));
    setReplyText('');
    setReplyFiles([]);
    setReplyUploadKey((prev) => prev + 1);
    setReplyingTo(null);
  };

  const handleSaveCommentEdit = async (e: FormEvent, commentId: string) => {
    e.preventDefault();
    if (!onEditComment || post.isLocked) return;
    const trimmed = editCommentText.trim();
    if (!trimmed) {
      setEditCommentError('Comment cannot be empty.');
      return;
    }
    const matchedWord = containsBannedWord(trimmed, bannedWords);
    if (matchedWord) {
      setEditCommentError(`Comment contains a restricted word: "${matchedWord}"`);
      return;
    }
    setSavingCommentEdit(true);
    setEditCommentError('');
    try {
      await onEditComment(post.id, commentId, trimmed);
      setEditingCommentId(null);
      setEditCommentText('');
    } catch (err) {
      setEditCommentError(
        err instanceof Error ? err.message : 'Could not update comment.'
      );
    } finally {
      setSavingCommentEdit(false);
    }
  };

  const handleCommentUpvoteClick = (commentId: string) => {
    if (!requireAuth('upvote comments')) return;
    if (user && currentUserModeration) {
      return;
    }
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
  ) => {
    const isOwnComment = Boolean(
      user &&
        ((comment.authorId && user.id === comment.authorId) ||
          user.name === comment.authorName)
    );
    const isEditingThis = editingCommentId === comment.id;
    const isConfirmingDelete = confirmDeleteCommentId === comment.id;

    return (
      <m.div
        key={comment.id}
        initial={{ opacity: 0, y: 8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.985 }}
        transition={MODAL_ENTER_TRANSITION}
        className="flex items-start gap-2.5"
      >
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
            <span className="text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
              {comment.authorRole} · {comment.timestamp}
            </span>
          </div>

          {isEditingThis ? (
            <form
              onSubmit={(e) => handleSaveCommentEdit(e, comment.id)}
              className="mt-2 space-y-2"
            >
              {editCommentError && (
                <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-400">
                  {editCommentError}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <input
                  type="text"
                  autoFocus
                  value={editCommentText}
                  onChange={(e) => {
                    setEditCommentText(e.target.value);
                    if (editCommentError) setEditCommentError('');
                  }}
                  className="min-w-0 flex-1 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setEditingCommentId(null);
                    setEditCommentText('');
                    setEditCommentError('');
                  }}
                  className="rounded-md px-2 py-1 text-[11px] font-medium text-[#52565E] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
                >
                  Cancel
                </button>
                <m.button
                  type="submit"
                  whileTap={TAP_FEEDBACK}
                  disabled={savingCommentEdit || !editCommentText.trim()}
                  className="rounded-md bg-[#141517] px-2.5 py-1 text-[11px] font-medium text-[#FAF9F6] hover:bg-[#2A2C30] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-white"
                >
                  {savingCommentEdit ? 'Saving...' : 'Save'}
                </m.button>
              </div>
            </form>
          ) : (
            <>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#6E7075] dark:text-[#B2B7C0]">
                {comment.content}
              </p>
              {comment.attachments && comment.attachments.length > 0 && (
                <AttachmentList
                  attachments={comment.attachments}
                  title={comment.authorName}
                  compact
                />
              )}
            </>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-3">
            <m.button
              type="button"
              whileTap={TAP_FEEDBACK}
              onClick={() => handleCommentUpvoteClick(comment.id)}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                comment.isUpvoted
                  ? 'bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'text-[#6E7075] hover:bg-[#F4F3EF] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]'
              }`}
            >
              <m.span
                animate={
                  comment.isUpvoted
                    ? { scale: [1, 1.32, 1], y: [0, -2, 0] }
                    : { scale: 1, y: 0 }
                }
                transition={APPLE_SPRING}
                className="inline-flex"
              >
                <ArrowBigUp
                  className={`h-3.5 w-3.5 ${
                    comment.isUpvoted ? 'fill-[#3B82F6] text-[#3B82F6]' : ''
                  }`}
                  strokeWidth={1.9}
                />
              </m.span>
              <span className="tabular-nums">{comment.upvotes ?? 0}</span>
            </m.button>

            {!post.isLocked && (
              <m.button
                type="button"
                whileTap={TAP_FEEDBACK}
                onClick={() => {
                  if (!requireAuth('reply to comments')) return;
                  setReplyError('');
                  setReplyingTo({
                    rootId,
                    targetId: comment.id,
                    targetName: comment.authorName,
                  });
                }}
                className="text-[11px] font-medium text-[#6E7075] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]"
              >
                Reply
              </m.button>
            )}

            {comment.isEdited && (
              <span className="text-[10px] italic text-[#52565E] dark:text-[#B2B7C0]">
                edited
              </span>
            )}

            {isOwnComment && !post.isLocked && onEditComment && !isEditingThis && (
              <m.button
                type="button"
                whileTap={TAP_FEEDBACK}
                onClick={() => {
                  setConfirmDeleteCommentId(null);
                  setEditCommentError('');
                  setEditCommentText(comment.content);
                  setEditingCommentId(comment.id);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52565E] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
              >
                <Edit3 className="h-3 w-3" />
                <span>Edit</span>
              </m.button>
            )}

            {(isOwnComment || isAdmin) && onDeleteComment && (
              isConfirmingDelete ? (
                <span className="inline-flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteCommentId(null);
                      void onDeleteComment(post.id, comment.id);
                    }}
                    className="font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCommentId(null)}
                    className="text-[#52565E] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <m.button
                  type="button"
                  whileTap={TAP_FEEDBACK}
                  onClick={() => setConfirmDeleteCommentId(comment.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400/90 transition-colors hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Delete</span>
                </m.button>
              )
            )}
          </div>
        </div>
      </m.div>
    );
  };

  const handleSavePostEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOwnPost || !onEditPost || savingEdit) return;
    const cleanTitle = editTitle.trim();
    const cleanContent = editContent.trim();
    if (!cleanTitle || !cleanContent) {
      setEditError('Title and details cannot be empty.');
      return;
    }
    const matchedWord = containsBannedWord(
      `${cleanTitle} ${cleanContent} ${editTagsInput}`,
      bannedWords
    );
    if (matchedWord) {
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
      setIsEditingPost(false);
    } catch (err) {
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
        return;
      }
      setReportedByMe(true);
      setReportModalOpen(false);
      setReportDetails('');
    } finally {
      setReporting(false);
    }
  };

  return (
    <>
      <article className="min-w-0 rounded-lg px-1 py-5 sm:px-2 transition-colors duration-150 hover:bg-black/[0.02] dark:hover:bg-white/[0.015]">
        {/* Author + Category Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {post.authorId ? (
              <Link
                href={`/profile?id=${post.authorId}`}
                title={`View ${post.authorName}'s profile`}
                aria-label={`View ${post.authorName}'s profile`}
                className="shrink-0 rounded-md transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              >
                {post.authorAvatarUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={post.authorAvatarUrl}
                    alt={post.authorName}
                    loading="lazy"
                    decoding="async"
                    className="h-9 w-9 rounded-md border border-[#222326] object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#141517] text-xs font-semibold text-[#FAF9F6] ring-1 ring-black/10 dark:bg-[#1C1E22] dark:ring-white/15">
                    {post.authorInitials}
                  </span>
                )}
              </Link>
            ) : post.authorAvatarUrl ? (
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
                {post.authorId ? (
                  <Link
                    href={`/profile?id=${post.authorId}`}
                    className="text-sm font-semibold text-[#141517] transition-colors hover:text-black hover:underline dark:text-[#F7F8F8] dark:hover:text-white"
                  >
                    {post.authorName}
                  </Link>
                ) : (
                  <span className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                    {post.authorName}
                  </span>
                )}
                {!isOwnPost && (
                  <button
                    type="button"
                    onClick={handleConnect}
                    className={`inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      isRequestSent
                        ? 'animate-pop text-emerald-400'
                        : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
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
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400">
                    <Ban className="h-3 w-3" />
                    <span>
                      {authorModeration.status === 'banned'
                        ? 'Banned'
                        : `Restricted · ${authorModeration.durationLabel}`}
                    </span>
                  </span>
                )}
                {post.isPinned && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52565E] dark:text-[#B2B7C0]">
                    <Pin className="h-3 w-3" />
                    Pinned
                  </span>
                )}
                {post.isLocked && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400">
                    <Lock className="h-3 w-3" />
                    Locked
                  </span>
                )}
              </div>
              <p className="text-xs text-[#52565E] dark:text-[#B2B7C0]">
                {post.authorRole} · {post.timestamp}
              </p>
            </div>
          </div>

          <div className="relative flex items-center gap-2.5">
            <span className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA]">
              {post.category}
            </span>

            {reportedByMe && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-400">
                <Flag className="h-2.5 w-2.5" />
                Reported
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                setMenuOpen((prev) => !prev);
              }}
              aria-label="Post options"
              aria-expanded={menuOpen}
              className="rounded-md p-1 text-[#6E7075] transition-colors hover:bg-[#F4F3EF] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <m.div
                  key="post-menu-popover"
                  variants={POPOVER_VARIANTS}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="absolute top-8 right-0 z-30 w-40 origin-top-right rounded-lg border border-[#E6E4DD] bg-[#FFFFFF]/95 p-1 shadow-xl backdrop-blur-md dark:border-white/[0.12] dark:bg-[#0B0B0E]/95"
                  onMouseLeave={() => setMenuOpen(false)}
                >
                {isOwnPost && !post.isLocked && onEditPost && (
                  <button
                    type="button"
                    onClick={() => {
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
                      setMenuOpen(false);
                      setDeleteConfirmOpen(true);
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
                    setReportModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-amber-700 transition-colors hover:bg-amber-500/10 cursor-pointer dark:text-amber-400"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>{reportedByMe ? 'Reported' : 'Report'}</span>
                </button>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Linked Event Pill */}
        {post.linkedEventTitle && (
          <div className="mt-3">
            <Link
              href="/events"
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
              <label className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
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
              <label className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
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
              <label className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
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
            <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-[#6E7075] dark:text-[#B2B7C0]">
              {post.content}
            </p>
          </div>
        )}

        {/* Post Attachments (Images + PDF/DOCX Documents) */}
        {attachments.length > 0 && (
          <AttachmentList
            attachments={attachments}
            title={post.title}
            onOpenLightbox={(idx) => setLightboxIndex(idx)}
          />
        )}

        {/* Technical Tags */}
        {post.tags.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-3">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="font-mono text-[11px] font-medium text-[#52565E] dark:text-[#B2B7C0]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Action Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E4DD] pt-3.5 dark:border-[#222326]">
          <div className="flex items-center gap-2">
            <m.button
              type="button"
              whileTap={TAP_FEEDBACK}
              onClick={handleUpvote}
              aria-pressed={Boolean(post.isUpvoted)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                post.isUpvoted
                  ? 'border-[#3B82F6]/50 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-[#E6E4DD] bg-[#FFFFFF] text-[#6E7075] hover:bg-[#F4F3EF] hover:text-[#141517] dark:border-[#222326] dark:bg-[#101113] dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]'
              }`}
            >
              <m.span
                key={upvoteAnimKey}
                animate={
                  post.isUpvoted
                    ? { scale: [1, 1.32, 1], y: [0, -2, 0] }
                    : { scale: 1, y: 0 }
                }
                transition={APPLE_SPRING}
                className="inline-flex"
              >
                <ArrowBigUp
                  className={`h-4 w-4 ${
                    post.isUpvoted ? 'fill-current' : ''
                  }`}
                />
              </m.span>
              <span className="font-mono tabular-nums">{post.upvotes}</span>
              <span>Upvote</span>
            </m.button>

            <m.button
              type="button"
              whileTap={TAP_FEEDBACK}
              onClick={() => {
                setCommentsOpen((prev) => !prev);
              }}
              aria-expanded={commentsOpen}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#6E7075] transition-colors hover:bg-[#F4F3EF] hover:text-[#141517] cursor-pointer dark:border-[#222326] dark:bg-[#101113] dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">{post.comments.length}</span>
              <span>{post.comments.length === 1 ? 'Comment' : 'Comments'}</span>
            </m.button>

            <SaveButton
              defaultSaved={isSaved}
              onToggle={(nextSaved) => {
                if (nextSaved) {
                } else {
                }
                onToggleSave?.(post.id, nextSaved);
              }}
            />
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
        <AnimatePresence initial={false}>
          {commentsOpen && (
            <m.div
              key="comments-drawer"
              initial={{ opacity: 0, y: -8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.99 }}
              transition={MODAL_ENTER_TRANSITION}
              className="mt-4 space-y-3 rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] p-4 dark:border-[#222326] dark:bg-[#08090A]"
            >
              {topLevelComments.length > 0 ? (
                <div className="space-y-3">
                  <AnimatePresence initial={false}>
                    {topLevelComments.map((comment) => {
                      const replies = repliesByRootId.get(comment.id) ?? [];
                      const isExpanded = Boolean(expandedThreads[comment.id]);
                      const isReplyingHere = replyingTo?.rootId === comment.id;

                      return (
                        <div key={comment.id} className="space-y-2">
                          {renderCommentNode(comment, comment.id, false)}

                          <AnimatePresence initial={false}>
                            {isReplyingHere && (
                              <m.form
                                key={`reply-form-${comment.id}`}
                                initial={{ opacity: 0, y: -6, scale: 0.985 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4, scale: 0.985 }}
                                transition={MODAL_ENTER_TRANSITION}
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
                                    className="min-w-0 flex-1 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#101113] dark:text-[#F7F8F8] dark:placeholder-[#B2B7C0]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingTo(null);
                                      setReplyText('');
                                      setReplyError('');
                                    }}
                                    className="rounded-md px-2 py-1.5 text-[11px] font-medium text-[#6E7075] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]"
                                  >
                                    Cancel
                                  </button>
                                  <m.button
                                    type="submit"
                                    whileTap={TAP_FEEDBACK}
                                    disabled={!replyText.trim() && replyFiles.length === 0}
                                    className="inline-flex items-center gap-1 overflow-hidden rounded-md bg-[#141517] px-2.5 py-1.5 text-[11px] font-medium text-[#FAF9F6] transition-colors hover:bg-[#2A2C30] disabled:opacity-45 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
                                  >
                                    <m.span
                                      key={replyRocketKey}
                                      initial={false}
                                      animate={
                                        replyRocketKey > 0
                                          ? {
                                              x: [0, 14, 18, -14, 0],
                                              y: [0, -14, -18, 14, 0],
                                              opacity: [1, 0.9, 0, 0, 1],
                                              scale: [1, 1.15, 0.7, 0.7, 1],
                                            }
                                          : { x: 0, y: 0, opacity: 1, scale: 1 }
                                      }
                                      transition={{
                                        duration: 0.55,
                                        times: [0, 0.3, 0.45, 0.5, 1],
                                        ease: 'easeInOut',
                                      }}
                                      className="inline-flex"
                                    >
                                      <Rocket className="h-3 w-3" />
                                    </m.span>
                                    <span>Reply</span>
                                  </m.button>
                                </div>
                                <AttachmentUploadField
                                  key={`reply-upload-${replyUploadKey}`}
                                  onFilesChange={setReplyFiles}
                                  compact
                                />
                              </m.form>
                            )}
                          </AnimatePresence>

                          {replies.length > 0 && (
                            <div className="ml-3.5 border-l-2 border-[#E6E4DD] pl-2.5 sm:ml-8 sm:pl-3 dark:border-[#222326]">
                              <button
                                type="button"
                                onClick={() => {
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

                              <AnimatePresence initial={false}>
                                {isExpanded && (
                                  <m.div
                                    key={`replies-${comment.id}`}
                                    initial={{ opacity: 0, y: -6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -4 }}
                                    transition={MODAL_ENTER_TRANSITION}
                                    className="space-y-2 pt-1"
                                  >
                                    {replies.map((reply) =>
                                      renderCommentNode(reply, comment.id, true)
                                    )}
                                  </m.div>
                                )}
                              </AnimatePresence>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              ) : (
                <p className="text-xs text-[#6E7075] dark:text-[#B2B7C0]">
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
                      className="min-w-0 flex-1 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#101113] dark:text-[#F7F8F8] dark:placeholder-[#B2B7C0]"
                    />
                    <m.button
                      type="submit"
                      whileTap={TAP_FEEDBACK}
                      disabled={!commentText.trim() && commentFiles.length === 0}
                      className="inline-flex items-center gap-1.5 overflow-hidden rounded-md bg-[#141517] px-3 py-2 text-xs font-medium text-[#FAF9F6] transition-colors hover:bg-[#2A2C30] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
                    >
                      <m.span
                        key={commentRocketKey}
                        initial={false}
                        animate={
                          commentRocketKey > 0
                            ? {
                                x: [0, 14, 18, -14, 0],
                                y: [0, -14, -18, 14, 0],
                                opacity: [1, 0.9, 0, 0, 1],
                                scale: [1, 1.15, 0.7, 0.7, 1],
                              }
                            : { x: 0, y: 0, opacity: 1, scale: 1 }
                        }
                        transition={{
                          duration: 0.55,
                          times: [0, 0.3, 0.45, 0.5, 1],
                          ease: 'easeInOut',
                        }}
                        className="inline-flex"
                      >
                        <Rocket className="h-3.5 w-3.5" />
                      </m.span>
                      <span>Reply</span>
                    </m.button>
                  </div>
                  <AttachmentUploadField
                    key={`comment-upload-${commentUploadKey}`}
                    onFilesChange={setCommentFiles}
                    compact
                  />
                </form>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </article>

      {/* Report Post Modal */}
      <AnimatePresence>
        {reportModalOpen && (
          <m.div
            key="report-modal-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            onClick={() => setReportModalOpen(false)}
          >
            <m.div
              variants={MODAL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="w-full max-w-sm rounded-2xl border border-[#E6E4DD] bg-[#FFFFFF]/95 p-5 shadow-2xl backdrop-blur-md dark:border-white/[0.12] dark:bg-[#0B0B0E]/95"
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
                className="rounded p-1 text-[#6E7075] hover:bg-[#F4F3EF] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="mt-4 space-y-3">
              <div className="space-y-1.5" data-arrow-nav="vertical">
                {REPORT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      setReportReason(reason);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                      reportReason === reason
                        ? 'border-amber-500/50 bg-amber-500/10 text-[#141517] dark:text-[#F7F8F8]'
                        : 'border-[#E6E4DD] bg-[#F4F3EF]/80 text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B]/80 dark:text-[#B2B7C0]'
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
                <label className="block text-[11px] font-medium text-[#6E7075] dark:text-[#B2B7C0]">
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
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* WhatsApp-Style Restrict / Ban User Modal */}
      <AnimatePresence>
        {restrictModalOpen && (
          <m.div
            key="restrict-modal-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label={`Moderate ${post.authorName}`}
            onClick={() => {
              setRestrictModalOpen(false);
            }}
          >
            <m.div
              variants={MODAL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="w-full max-w-sm rounded-2xl border border-[#E6E4DD]/80 bg-[#FFFFFF]/90 p-5 backdrop-blur-md shadow-[0_24px_60px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.65)] dark:border-[#222326] dark:bg-[#101113]/90 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]"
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
                  setRestrictModalOpen(false);
                }}
                aria-label="Close moderation dialog"
                className="rounded-md p-1 text-[#6E7075] hover:bg-[#F4F3EF] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B]"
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
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirmOpen && onDeletePost && (
          <m.div
            key="delete-modal-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm delete post"
            onClick={() => setDeleteConfirmOpen(false)}
          >
            <m.div
              variants={MODAL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="w-full max-w-sm rounded-2xl border border-[#E6E4DD] bg-[#FFFFFF]/95 p-5 shadow-2xl backdrop-blur-md dark:border-white/[0.12] dark:bg-[#0B0B0E]/95"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between border-b border-[#E6E4DD] pb-3 dark:border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-rose-400" />
                <h3 className="text-sm font-semibold text-[#141517] dark:text-[#FAF9F6]">
                  Are you sure?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOpen(false);
                }}
                aria-label="Close delete confirmation"
                className="rounded-md p-1 text-[#52565E] hover:bg-black/[0.05] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-white/[0.06] dark:hover:text-[#FAF9F6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3.5 text-xs leading-relaxed text-[#52565E] dark:text-[#B2B7C0]">
              This will permanently delete{' '}
              <span className="font-medium text-[#141517] dark:text-[#FAF9F6]">
                &ldquo;{post.title}&rdquo;
              </span>{' '}
              and all its comments. This action cannot be undone.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOpen(false);
                }}
                className="rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-3 py-1.5 text-xs font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] cursor-pointer dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#FAF9F6] dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOpen(false);
                  onDeletePost(post.id);
                }}
                className="rounded-md bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-500 cursor-pointer"
              >
                Delete Post
              </button>
            </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Lightbox Photo Viewer Modal */}
      <AnimatePresence>
        {lightboxIndex !== null && images[lightboxIndex] && (
          <ImageLightboxModal
            images={images}
            currentIndex={lightboxIndex}
            title={post.title}
            onChangeIndex={setLightboxIndex}
            onClose={() => setLightboxIndex(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

export default memo(PostCard);
