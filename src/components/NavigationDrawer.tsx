'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import {
  Bug,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Cpu,
  GraduationCap,
  MessageSquare,
  Settings,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import AttachmentUploadField from '@/components/AttachmentUploadField';
import { useAuth } from '@/context/AuthContext';
import { FEATURE_FLAGS } from '@/lib/features';
import {
  DEFAULT_STUDENT_PROFILE,
  STORAGE_KEYS,
  type StudentProfile,
  useStoredState,
} from '@/data/mockData';
import { uploadAttachmentsToStorage } from '@/lib/attachments';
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
  ...(FEATURE_FLAGS.facultyMatch
    ? [{ href: '/faculty-match', label: 'Faculty Finder', icon: GraduationCap }]
    : []),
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
  const [feedbackFiles, setFeedbackFiles] = useState<File[]>([]);
  const [feedbackUploadKey, setFeedbackUploadKey] = useState(0);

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
    setFeedbackSuccess(false);
    setIsFeedbackOpen(true);
    onClose();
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
      let imageUrls: string[] = [];

      if (feedbackFiles.length > 0 && user?.id) {
        const draftId = crypto.randomUUID();
        imageUrls = await uploadAttachmentsToStorage(
          supabase,
          `feedback/${user.id}/${draftId}`,
          feedbackFiles
        );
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
      setFeedbackFiles([]);
      setFeedbackUploadKey((prev) => prev + 1);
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
          <m.div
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
            <m.aside
              variants={DRAWER_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="flex h-full w-[264px] max-w-[85vw] flex-col border-r border-black/[0.06] bg-[#FAF9F6]/90 p-4 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#08090B]/65"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Drawer Header */}
            <div className="mb-4 flex items-center justify-between border-b border-black/[0.06] pb-3 dark:border-white/[0.08]">
              <Link
                href="/"
                onClick={() => {
                  closeDrawer();
                }}
                className="flex items-center gap-2 focus:outline-none"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#141517] text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                  <Cpu className="h-4 w-4" strokeWidth={2} />
                </div>
                <span className="text-sm font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]">
                  Electrohub
                </span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  onClose();
                }}
                aria-label="Close navigation menu"
                className="rounded-md p-1.5 text-[#52565E] transition-colors hover:bg-black/[0.05] hover:text-[#141517] active:scale-[0.97] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-white/[0.06] dark:hover:text-[#FAF9F6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

      {/* 1. Profile Pinned at Top (when signed in) */}
      {isAuthenticated && (
        <div className="mb-5 border-b border-black/[0.06] pb-4 dark:border-white/[0.08]">
          <Link
            href="/profile"
            onClick={() => {
              closeDrawer();
            }}
            className={`flex items-center justify-between gap-2.5 border-l-2 py-1.5 pl-2.5 pr-1 transition-colors ${
              pathname.startsWith('/profile')
                ? 'border-[#141517] text-[#141517] dark:border-[#FAF9F6] dark:text-[#FAF9F6]'
                : 'border-transparent text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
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
                  className="h-7 w-7 shrink-0 rounded-md border border-black/[0.08] object-cover dark:border-white/[0.1]"
                />
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#141517] text-[11px] font-semibold text-[#FAF9F6] dark:bg-[#E2E4E9] dark:text-[#08090A]">
                  {initials}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#141517] dark:text-[#FAF9F6]">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-[#52565E] dark:text-[#B2B7C0]">
                  {trackLabel}
                </p>
              </div>
            </div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#52565E] dark:text-[#B2B7C0]" />
          </Link>
        </div>
      )}

      {/* 2. Workspace Routes */}
      <nav className="space-y-1" aria-label="Workspace navigation">
        <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#52565E] dark:text-[#B2B7C0]">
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
                  ? 'text-[#141517] dark:text-[#FAF9F6]'
                  : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
              }`}
            >
              {isActive && (
                <m.span
                  layoutId="drawer-active-route"
                  transition={APPLE_SPRING}
                  className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-[#141517] dark:bg-[#FAF9F6]"
                />
              )}
              <Icon
                className={`h-4 w-4 ${
                  isActive ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'text-[#52565E] dark:text-[#B2B7C0]'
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
                ? 'border-amber-600 text-amber-700 dark:border-amber-400 dark:text-amber-300'
                : 'border-transparent text-amber-700/90 hover:text-amber-800 dark:text-amber-400/85 dark:hover:text-amber-300'
            }`}
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={1.8} />
            <span>Admin</span>
          </Link>
        )}
      </nav>

      {/* 3. Report Bug / Feedback & Settings Pinned at Very Bottom */}
      <div className="mt-auto space-y-1 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={handleOpenFeedback}
          className="flex w-full items-center gap-2.5 border-l-2 border-transparent py-2 pl-2.5 pr-2 text-[13px] font-medium text-[#52565E] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]"
        >
          <Bug className="h-4 w-4 text-[#52565E] dark:text-[#B2B7C0]" strokeWidth={1.8} />
          <span>Report Bug / Feedback</span>
        </button>

        <Link
          href="/settings"
          onClick={() => {
            closeDrawer();
          }}
          className={`flex items-center gap-2.5 border-l-2 py-2 pl-2.5 pr-2 text-[13px] font-medium transition-colors ${
            pathname.startsWith('/settings')
              ? 'border-[#141517] text-[#141517] dark:border-[#FAF9F6] dark:text-[#FAF9F6]'
              : 'border-transparent text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
          }`}
        >
          <Settings
            className={`h-4 w-4 ${
              pathname.startsWith('/settings')
                ? 'text-[#2563EB] dark:text-[#60A5FA]'
                : 'text-[#52565E] dark:text-[#B2B7C0]'
            }`}
            strokeWidth={1.8}
          />
          <span>Settings</span>
        </Link>
      </div>
          </m.aside>
        </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isFeedbackOpen && (
          <m.div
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
            <m.div
              variants={MODAL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-black/[0.06]/80 bg-[#FFFFFF]/95 p-5 sm:p-6 backdrop-blur-sm shadow-[0_24px_60px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.65)] dark:border-[#222326] dark:bg-[#101113]/95 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="mb-4 flex items-center justify-between border-b border-black/[0.06]/80 pb-3 dark:border-[#222326]/90">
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
                <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Report type">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={feedbackType === 'bug'}
                    onClick={() => setFeedbackType('bug')}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                      feedbackType === 'bug'
                        ? 'border-[#EF4444]/60 bg-[#EF4444]/10 text-[#EF4444]'
                        : 'border-black/[0.06] text-[#6E7075] hover:border-[#3B82F6]/40 dark:border-[#222326] dark:text-[#B2B7C0]'
                    }`}
                  >
                    Bug Report
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={feedbackType === 'feedback'}
                    onClick={() => setFeedbackType('feedback')}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                      feedbackType === 'feedback'
                        ? 'border-[#3B82F6]/60 bg-[#3B82F6]/10 text-[#3B82F6]'
                        : 'border-black/[0.06] text-[#6E7075] hover:border-[#3B82F6]/40 dark:border-[#222326] dark:text-[#B2B7C0]'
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
                    className="w-full rounded-md border border-black/[0.06] bg-[#FAF9F6]/80 px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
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
                    className="w-full resize-none rounded-md border border-black/[0.06] bg-[#FAF9F6]/80 px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A]/80 dark:text-[#F7F8F8]"
                  />
                </div>

                {/* File Attachments (.docx, .pdf, .jpg, .png) */}
                <div>
                  {user ? (
                    <AttachmentUploadField
                      key={`feedback-upload-${feedbackUploadKey}`}
                      onFilesChange={setFeedbackFiles}
                      disabled={feedbackSubmitting}
                    />
                  ) : (
                    <span className="text-[11px] text-[#52565E] dark:text-[#B2B7C0]">
                      Sign in to attach files (.docx, .pdf, .jpg, .png)
                    </span>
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
                    className="rounded-md border border-black/[0.06] px-3 py-1.5 text-xs font-medium text-[#6E7075] hover:text-[#141517] cursor-pointer dark:border-[#222326] dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]"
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
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
