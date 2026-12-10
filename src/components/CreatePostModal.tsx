'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarDays,
  HelpCircle,
  ImagePlus,
  Layers,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { BACKDROP_VARIANTS, MODAL_VARIANTS } from '@/lib/motion';
import {
  DEFAULT_BANNED_WORDS,
  type ClubEvent,
  type PostCategory,
  containsBannedWord,
} from '@/data/mockData';
import type { ActiveModeration } from '@/lib/supabase/feed';
import {
  compressImageFile,
  type CompressedImageResult,
} from '@/lib/imageCompress';

const CATEGORY_OPTIONS: {
  value: PostCategory;
  label: string;
  icon: typeof Trophy;
  activeClass: string;
  idleClass: string;
}[] = [
  {
    value: 'Achievements',
    label: 'Achievement',
    icon: Trophy,
    activeClass:
      'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300',
    idleClass:
      'border-[#E6E4DD] bg-[#F4F3EF] text-amber-700/80 hover:bg-amber-500/10 dark:border-[#222326] dark:bg-[#17181B] dark:text-amber-400/80',
  },
  {
    value: 'Need Help',
    label: 'Need Help',
    icon: HelpCircle,
    activeClass:
      'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300',
    idleClass:
      'border-[#E6E4DD] bg-[#F4F3EF] text-rose-700/80 hover:bg-rose-500/10 dark:border-[#222326] dark:bg-[#17181B] dark:text-rose-400/80',
  },
  {
    value: 'Team / Hackathon',
    label: 'Find Teammates',
    icon: UserPlus,
    activeClass:
      'border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]',
    idleClass:
      'border-[#E6E4DD] bg-[#F4F3EF] text-[#2563EB]/80 hover:bg-[#3B82F6]/10 dark:border-[#222326] dark:bg-[#17181B] dark:text-[#60A5FA]/80',
  },
  {
    value: 'Join Group',
    label: 'Join Group',
    icon: Layers,
    activeClass:
      'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    idleClass:
      'border-[#E6E4DD] bg-[#F4F3EF] text-emerald-700/80 hover:bg-emerald-500/10 dark:border-[#222326] dark:bg-[#17181B] dark:text-emerald-400/80',
  },
];

export interface CreatePostPayload {
  category: PostCategory;
  title: string;
  content: string;
  tags: string[];
  images?: string[];
  photos?: CompressedImageResult[];
  linkedEventId?: string;
  linkedEventTitle?: string;
}

interface CreatePostModalProps {
  isOpen: boolean;
  initialCategory?: PostCategory;
  initialEventId?: string;
  events?: ClubEvent[];
  bannedWords?: string[];
  currentUserModeration?: ActiveModeration | null;
  onClose: () => void;
  onSubmit: (payload: CreatePostPayload) => Promise<void> | void;
}

export default function CreatePostModal({
  isOpen,
  initialCategory = 'Need Help',
  initialEventId = '',
  events = [],
  bannedWords = DEFAULT_BANNED_WORDS,
  currentUserModeration = null,
  onClose,
  onSubmit,
}: CreatePostModalProps) {
  const { user } = useAuth();
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const availableEvents = events;
  const prefilledEvent = initialEventId
    ? availableEvents.find((item) => item.id === initialEventId)
    : undefined;

  const [category, setCategory] = useState<PostCategory>(initialCategory);
  const [linkedEventId, setLinkedEventId] = useState<string>(initialEventId);
  const [title, setTitle] = useState(() =>
    prefilledEvent ? `Looking for teammates for ${prefilledEvent.title}` : ''
  );
  const [content, setContent] = useState('');
  const [tagsInput, setTagsInput] = useState(() =>
    prefilledEvent ? prefilledEvent.tags.slice(0, 3).join(', ') : ''
  );
  const [attachedPhotos, setAttachedPhotos] = useState<CompressedImageResult[]>(
    []
  );
  const [compressing, setCompressing] = useState(false);
  const [photoNotice, setPhotoNotice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const remaining = 3 - attachedPhotos.length;
    if (remaining <= 0) {
      setPhotoNotice('Maximum 3 photos per post.');
      e.target.value = '';
      return;
    }

    const selected = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/')
    );
    if (selected.length > remaining) {
      setPhotoNotice('Maximum 3 photos per post.');
    } else {
      setPhotoNotice('');
    }

    const toProcess = selected.slice(0, remaining);
    if (toProcess.length === 0) {
      e.target.value = '';
      return;
    }

    setCompressing(true);
    try {
      const compressed = await Promise.all(
        toProcess.map((file) => compressImageFile(file))
      );
      setAttachedPhotos((prev) => [...prev, ...compressed].slice(0, 3));
    } catch {
      setPhotoNotice('Could not process one or more selected images.');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleRemovePhoto = (index: number) => {
    setPhotoNotice('');
    setAttachedPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || submitting) return;

    if (user && currentUserModeration) {
      setErrorMsg(
        currentUserModeration.status === 'banned'
          ? 'Your account is permanently banned from posting.'
          : `Your account is restricted (${currentUserModeration.durationLabel}).`
      );
      return;
    }

    const matchedWord = containsBannedWord(
      `${title} ${content} ${tagsInput}`,
      bannedWords
    );
    if (matchedWord) {
      setErrorMsg(`Post contains a restricted word: "${matchedWord}"`);
      return;
    }

    setErrorMsg('');

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean)
      .slice(0, 5);

    const linkedEvent =
      category === 'Team / Hackathon' && linkedEventId
        ? availableEvents.find((ev) => ev.id === linkedEventId)
        : undefined;

    setSubmitting(true);
    try {
      await onSubmit({
        category,
        title: title.trim(),
        content: content.trim(),
        tags,
        photos: attachedPhotos.length > 0 ? attachedPhotos : undefined,
        images:
          attachedPhotos.length > 0
            ? attachedPhotos.map((p) => p.previewUrl)
            : undefined,
        linkedEventId: linkedEvent?.id,
        linkedEventTitle: linkedEvent?.title,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not publish post.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="create-post-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-post-modal-title"
          onClick={onClose}
        >
      <motion.div
        variants={MODAL_VARIANTS}
        initial="initial"
        animate="animate"
        exit="exit"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E6E4DD]/80 bg-[#FFFFFF]/85 p-5 sm:p-6 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_24px_60px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.65)] dark:border-[#222326] dark:bg-[#101113]/85 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E6E4DD] pb-4 dark:border-[#222326]">
          <h2
            id="create-post-modal-title"
            className="text-lg font-semibold text-[#141517] dark:text-[#F7F8F8]"
          >
            Create Community Post
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-[#6E7075] transition-colors hover:bg-[#F4F3EF] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Category Selector */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#B8BDC7]">
              Category
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map(
                ({ value, label, icon: Icon, activeClass, idleClass }) => {
                  const active = category === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setCategory(value);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                        active ? activeClass : idleClass
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Optional Event Link for Team / Hackathon */}
          {category === 'Team / Hackathon' && (
            <div>
              <label
                htmlFor="linked-event"
                className="flex items-center gap-1.5 text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
              >
                <CalendarDays className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400" />
                <span>Link to Event / Hackathon (optional)</span>
              </label>
              <select
                id="linked-event"
                value={linkedEventId}
                onChange={(e) => setLinkedEventId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
              >
                <option value="">External / Any Hackathon</option>
                {availableEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.teamSizeLimit})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Title */}
          <div>
            <label
              htmlFor="post-title"
              className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
            >
              Title
            </label>
            <input
              id="post-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#2563EB] focus:outline-none dark:border-[#1F2937] dark:bg-[#0B0F17] dark:text-[#F9FAFB] dark:focus:border-blue-500"
            />
          </div>

          {/* Content */}
          <div>
            <label
              htmlFor="post-content"
              className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
            >
              Details
            </label>
            <textarea
              id="post-content"
              required
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#111827] focus:border-[#2563EB] focus:outline-none dark:border-[#1F2937] dark:bg-[#0B0F17] dark:text-[#F9FAFB] dark:focus:border-blue-500"
            />
          </div>

          {/* Tags */}
          <div>
            <label
              htmlFor="post-tags"
              className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
            >
              Technical Tags (comma-separated)
            </label>
            <input
              id="post-tags"
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3.5 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
          </div>

          {/* Photo Attachments (Max 3) */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                Photos ({attachedPhotos.length}/3)
              </span>
              {attachedPhotos.length < 3 && (
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => {
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-2.5 py-1.5 text-xs font-medium text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] disabled:opacity-50 cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>
                    {compressing
                      ? 'Compressing...'
                      : `Attach Photos (${attachedPhotos.length}/3)`}
                  </span>
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
            </div>

            {photoNotice && (
              <p className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                {photoNotice}
              </p>
            )}

            {attachedPhotos.length > 0 && (
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {attachedPhotos.map((item, idx) => (
                  <div
                    key={item.previewUrl}
                    className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] dark:border-[#222326] dark:bg-[#17181B]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={`Attachment ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[10px] text-white">
                      {Math.round(item.sizeBytes / 1024)} KB
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E6E4DD] pt-4 dark:border-[#222326]">
            <button
              type="button"
              onClick={() => {
                onClose();
              }}
              className="rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141517] transition-all hover:bg-[#F4F3EF] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || !content.trim() || submitting}
              className="rounded-md bg-[#141517] px-4 py-2 text-sm font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
            >
              {submitting ? 'Publishing...' : 'Publish Post'}
            </button>
          </div>
        </form>
        </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
