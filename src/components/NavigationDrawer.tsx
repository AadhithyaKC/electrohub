'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bug,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Cpu,
  GraduationCap,
  ImagePlus,
  MessageSquare,
  Settings,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_STUDENT_PROFILE,
  STORAGE_KEYS,
  type StudentProfile,
  useStoredState,
} from '@/data/mockData';
import {
  compressImageFile,
  type CompressedImageResult,
} from '@/lib/imageCompress';
import {
  APPLE_SPRING,
  BACKDROP_VARIANTS,
  DRAWER_VARIANTS,
  MODAL_VARIANTS,
} from '@/lib/motion';
import { createClient } from '@/lib/supabase/client';

interface NavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const MAIN_ROUTES = [
  { href: '/', label: 'Community Feed', icon: MessageSquare },
  { href: '/events', label: 'Events & Hackathons', icon: CalendarDays },
  { href: '/faculty-match', label: 'Faculty Finder', icon: GraduationCap },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
];

export default function NavigationDrawer({
  isOpen,
  onClose,
}: NavigationDrawerProps) {
  const pathname = usePathname();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const [profile] = useStoredState<StudentProfile>(
    STORAGE_KEYS.profile,
    DEFAULT_STUDENT_PROFILE
  );
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<'bug' | 'feedback'>('bug');
  const [feedbackTitle, setFeedbackTitle] = useState('');
  const [feedbackDescription, setFeedbackDescription] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);
  const [feedbackPhotos, setFeedbackPhotos] = useState<CompressedImageResult[]>([]);
  const [feedbackCompressing, setFeedbackCompressing] = useState(false);
  const [feedbackPhotoNotice, setFeedbackPhotoNotice] = useState('');
  const feedbackFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen && !isFeedbackOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFeedbackOpen) {
          setIsFeedbackOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isFeedbackOpen, onClose]);

  const displayName = user?.name || profile.displayName;
  const initials = user?.initials || profile.initials;
  const trackLabel = user?.year || profile.year;
  const avatarUrl = user?.avatarUrl;
  const showAvatarImg = Boolean(avatarUrl && failedAvatarUrl !== avatarUrl);

  const handleOpenFeedback = () => {
    setFeedbackError('');
    setFeedbackPhotoNotice('');
    setFeedbackSuccess(false);
    setIsFeedbackOpen(true);
    onClose();
  };

  const handleFeedbackFilesSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;

    const remaining = Math.max(0, 3 - feedbackPhotos.length);
    if (selected.length > remaining) {
      setFeedbackPhotoNotice('Maximum 3 photos per report.');
    } else {
      setFeedbackPhotoNotice('');
    }

    const toProcess = selected.slice(0, remaining);
    if (toProcess.length === 0) {
      e.target.value = '';
      return;
    }

    setFeedbackCompressing(true);
    try {
      const compressed = await Promise.all(
        toProcess.map((file) => compressImageFile(file))
      );
      setFeedbackPhotos((prev) => [...prev, ...compressed].slice(0, 3));
    } catch {
      setFeedbackPhotoNotice('Could not process one or more selected images.');
    } finally {
      setFeedbackCompressing(false);
      e.target.value = '';
    }
  };

  const handleRemoveFeedbackPhoto = (index: number) => {
    setFeedbackPhotoNotice('');
    setFeedbackPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = feedbackTitle.trim();
    const description = feedbackDescription.trim();
    if (title.length < 3) {
      setFeedbackError('Please enter a short title (at least 3 characters).');
      return;
    }
    if (description.length < 5) {
      setFeedbackError('Please describe the bug or feedback (at least 5 characters).');
      return;
    }

    setFeedbackSubmitting(true);
    setFeedbackError('');
    try {
      const supabase = createClient();
      const imageUrls: string[] = [];

      if (feedbackPhotos.length > 0 && user?.id) {
        const draftId = crypto.randomUUID();
        const limited = feedbackPhotos.slice(0, 3);
        for (let i = 0; i < limited.length; i += 1) {
          const item = limited[i];
          const ext = item.blob.type === 'image/jpeg' ? 'jpg' : 'webp';
          const path = `feedback/${user.id}/${draftId}/${i}-${Date.now()}.${ext}`;
          const { error: uploadErr } = await supabase.storage
            .from('post-images')
            .upload(path, item.blob, {
              contentType: item.blob.type || 'image/webp',
              upsert: false,
            });
          if (uploadErr) {
            setFeedbackError(uploadErr.message || 'Failed to upload screenshot.');
            return;
          }
          const { data: pub } = supabase.storage
            .from('post-images')
            .getPublicUrl(path);
          imageUrls.push(pub.publicUrl);
        }
      }

      const { error } = await supabase.from('feedback_reports').insert({
        user_id: user?.id ?? null,
        type: feedbackType,
        title,
        description,
        image_urls: imageUrls,
      });

      if (error) {
        setFeedbackError(error.message);
        return;
      }

      setFeedbackSuccess(true);
      setFeedbackTitle('');
      setFeedbackDescription('');
      setFeedbackPhotos([]);
      setFeedbackPhotoNotice('');
    } catch {
      setFeedbackError('Unable to submit right now. Please try again.');
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const closeDrawer = () => {
    onClose();
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="nav-drawer-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex bg-black/40 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation drawer"
            onClick={() => {
              onClose();
            }}
          >
            <motion.aside
              variants={DRAWER_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="flex h-full w-[264px] max-w-[85vw] flex-col border-r border-white/[0.08] bg-[#08090B]/65 p-4 backdrop-blur-md"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Drawer Header */}
            <div className="mb-4 flex items-center justify-between border-b border-white/[0.08] pb-3">
              <Link
                href="/"
                onClick={() => {
                  closeDrawer();
                }}
                className="flex items-center gap-2 focus:outline-none"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#E2E4E9] text-[#08090A]">
                  <Cpu className="h-4 w-4" strokeWidth={2} />
                </div>
                <span className="text-sm font-semibold tracking-tight text-[#FAF9F6]">
                  Electrohub
                </span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  onClose();
                }}
                aria-label="Close navigation menu"
                className="rounded-md p-1.5 text-[#B2B7C0] transition-colors hover:bg-white/[0.06] hover:text-[#FAF9F6] active:scale-[0.97] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

      {/* 1. Profile Pinned at Top (when signed in) */}
      {isAuthenticated && (
        <div className="mb-5 border-b border-white/[0.08] pb-4">
          <Link
            href="/profile"
            onClick={() => {
              closeDrawer();
            }}
            className={`flex items-center justify-between gap-2.5 border-l-2 py-1.5 pl-2.5 pr-1 transition-colors ${
              pathname.startsWith('/profile')
                ? 'border-[#FAF9F6] text-[#FAF9F6]'
                : 'border-transparent text-[#B2B7C0] hover:text-[#FAF9F6]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {showAvatarImg ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={avatarUrl}
                  alt={displayName}
                  loading="lazy"
                  decoding="async"
                  onError={() => setFailedAvatarUrl(avatarUrl ?? null)}
                  className="h-7 w-7 shrink-0 rounded-md border border-white/[0.1] object-cover"
                />
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#E2E4E9] text-[11px] font-semibold text-[#08090A]">
                  {initials}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#FAF9F6]">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-[#B2B7C0]">
                  {trackLabel}
                </p>
              </div>
            </div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#B2B7C0]" />
          </Link>
        </div>
      )}

      {/* 2. Workspace Routes */}
      <nav className="space-y-1" aria-label="Workspace navigation">
        <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#B2B7C0]">
          Workspace
        </p>
        {MAIN_ROUTES.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === '/' ? pathname === '/' : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={() => {
                closeDrawer();
              }}
              className={`relative flex items-center gap-2.5 py-2 pl-2.5 pr-2 text-[13px] font-medium transition-colors ${
                isActive
                  ? 'text-[#FAF9F6]'
                  : 'text-[#B2B7C0] hover:text-[#FAF9F6]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="drawer-active-route"
                  transition={APPLE_SPRING}
                  className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-[#FAF9F6]"
                />
              )}
              <Icon
                className={`h-4 w-4 ${
                  isActive ? 'text-[#60A5FA]' : 'text-[#B2B7C0]'
                }`}
                strokeWidth={1.8}
              />
              <span>{label}</span>
            </Link>
          );
        })}

        {isAdmin && (
          <Link
            href="/admin"
            onClick={() => {
              closeDrawer();
            }}
            className={`flex items-center gap-2.5 border-l-2 py-2 pl-2.5 pr-2 text-[13px] font-medium transition-colors ${
              pathname.startsWith('/admin')
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-amber-400/85 hover:text-amber-300'
            }`}
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={1.8} />
            <span>Admin</span>
          </Link>
        )}
      </nav>

      {/* 3. Report Bug / Feedback & Settings Pinned at Very Bottom */}
      <div className="mt-auto space-y-1 border-t border-white/[0.08] pt-3">
        <button
          type="button"
          onClick={handleOpenFeedback}
          className="flex w-full items-center gap-2.5 border-l-2 border-transparent py-2 pl-2.5 pr-2 text-[13px] font-medium text-[#B2B7C0] transition-colors hover:text-[#FAF9F6] cursor-pointer"
        >
          <Bug className="h-4 w-4 text-[#B2B7C0]" strokeWidth={1.8} />
          <span>Report Bug / Feedback</span>
        </button>

        <Link
          href="/settings"
          onClick={() => {
            closeDrawer();
          }}
          className={`flex items-center gap-2.5 border-l-2 py-2 pl-2.5 pr-2 text-[13px] font-medium transition-colors ${
            pathname.startsWith('/settings')
              ? 'border-[#FAF9F6] text-[#FAF9F6]'
              : 'border-transparent text-[#B2B7C0] hover:text-[#FAF9F6]'
          }`}
        >
          <Settings
            className={`h-4 w-4 ${
              pathname.startsWith('/settings')
                ? 'text-[#60A5FA]'
                : 'text-[#B2B7C0]'
            }`}
            strokeWidth={1.8}
          />
          <span>Settings</span>
        </Link>
      </div>
          </motion.aside>
        </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isFeedbackOpen && (
          <motion.div
            key="feedback-modal-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Report bug or feedback"
            onClick={() => setIsFeedbackOpen(false)}
          >
            <motion.div
              variants={MODAL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E6E4DD]/80 bg-[#FFFFFF]/95 p-5 sm:p-6 backdrop-blur-sm shadow-[0_24px_60px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.65)] dark:border-[#222326] dark:bg-[#101113]/95 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="mb-4 flex items-center justify-between border-b border-[#E6E4DD]/80 pb-3 dark:border-[#222326]/90">
              <div className="flex items-center gap-2">
                <Bug className="h-4 w-4 text-[#3B82F6]" />
                <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                  Report Bug / Feedback
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFeedbackOpen(false)}
                aria-label="Close modal"
                className="rounded-md p-1 text-[#6E7075] hover:bg-[#FAF9F6] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedbackSuccess ? (
              <div className="space-y-4 py-3 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-[#10B981]" />
                <div>
                  <p className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
                    Submitted to Admins
                  </p>
                  <p className="mt-1 text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                    Thank you! Admins can review your report in the Admin Dashboard.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFeedbackOpen(false)}
                  className="w-full rounded-md bg-[#141517] py-2 text-xs font-semibold text-[#FAF9F6] transition-opacity hover:opacity-90 cursor-pointer dark:bg-[#F7F8F8] dark:text-[#08090A]"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitFeedback} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFeedbackType('bug')}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                      feedbackType === 'bug'
                        ? 'border-[#EF4444]/60 bg-[#EF4444]/10 text-[#EF4444]'
                        : 'border-[#E6E4DD] text-[#6E7075] hover:border-[#3B82F6]/40 dark:border-[#222326] dark:text-[#B2B7C0]'
                    }`}
                  >
                    Bug Report
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedbackType('feedback')}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                      feedbackType === 'feedback'
                        ? 'border-[#3B82F6]/60 bg-[#3B82F6]/10 text-[#3B82F6]'
                        : 'border-[#E6E4DD] text-[#6E7075] hover:border-[#3B82F6]/40 dark:border-[#222326] dark:text-[#B2B7C0]'
                    }`}
                  >
                    Feedback
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#141517] dark:text-[#F7F8F8]">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    value={feedbackTitle}
                    onChange={(e) => setFeedbackTitle(e.target.value)}
                    className="w-full rounded-md border border-[#E6E4DD] bg-[#FAF9F6]/80 px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#141517] dark:text-[#F7F8F8]">
                    Details
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={feedbackDescription}
                    onChange={(e) => setFeedbackDescription(e.target.value)}
                    className="w-full resize-none rounded-md border border-[#E6E4DD] bg-[#FAF9F6]/80 px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
                  />
                </div>

                {/* Photo Attachments (Max 3, client-side compressed) */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                      Screenshots ({feedbackPhotos.length}/3)
                    </span>
                    {user ? (
                      feedbackPhotos.length < 3 && (
                        <button
                          type="button"
                          disabled={feedbackCompressing}
                          onClick={() => {
                            feedbackFileInputRef.current?.click();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E4DD] bg-[#F4F3EF] px-2.5 py-1.5 text-xs font-medium text-[#141517] transition-all hover:bg-[#EAE8E1] active:scale-[0.97] disabled:opacity-50 cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
                        >
                          <ImagePlus className="h-3.5 w-3.5 text-[#3B82F6]" />
                          <span>
                            {feedbackCompressing
                              ? 'Compressing...'
                              : `Attach Photos (${feedbackPhotos.length}/3)`}
                          </span>
                        </button>
                      )
                    ) : (
                      <span className="text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                        Sign in to attach photos
                      </span>
                    )}
                    <input
                      ref={feedbackFileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFeedbackFilesSelected}
                      className="hidden"
                    />
                  </div>

                  {feedbackPhotoNotice && (
                    <p className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                      {feedbackPhotoNotice}
                    </p>
                  )}

                  {feedbackPhotos.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-3 gap-2">
                      {feedbackPhotos.map((item, idx) => (
                        <div
                          key={item.previewUrl}
                          className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] dark:border-[#222326] dark:bg-[#17181B]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.previewUrl}
                            alt={`Screenshot ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveFeedbackPhoto(idx)}
                            aria-label={`Remove screenshot ${idx + 1}`}
                            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition-opacity hover:bg-black cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {feedbackError && (
                  <p className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]">
                    {feedbackError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsFeedbackOpen(false)}
                    className="rounded-md border border-[#E6E4DD] px-3 py-1.5 text-xs font-medium text-[#6E7075] hover:text-[#141517] cursor-pointer dark:border-[#222326] dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={feedbackSubmitting}
                    className="rounded-md bg-[#141517] px-4 py-1.5 text-xs font-semibold text-[#FAF9F6] transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer dark:bg-[#F7F8F8] dark:text-[#08090A]"
                  >
                    {feedbackSubmitting ? 'Submitting...' : 'Submit'}
                  </button>
                </div>
              </form>
            )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
