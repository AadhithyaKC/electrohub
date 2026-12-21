'use client';

import { useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Clock,
  Copy,
  Edit3,
  Mail,
  MapPin,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { toSafeMailtoHref } from '@/lib/urlValidation';
import type { FacultyMatchResult, FacultyMember } from '@/data/mockData';

interface FacultyCardProps {
  result: FacultyMatchResult;
  rank?: number;
  isContacted: boolean;
  onToggleContacted: (facultyId: string) => void;
  onEdit?: (faculty: FacultyMember) => void;
  onDelete?: (faculty: FacultyMember) => void;
}

export default function FacultyCard({
  result,
  isContacted,
  onToggleContacted,
  onEdit,
  onDelete,
}: FacultyCardProps) {
  const { isAdmin, requireAuth } = useAuth();
  const { faculty, matchedTags } = result;
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(faculty.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleSaveFaculty = () => {
    if (!requireAuth(`save ${faculty.name} as faculty`, '/faculty-match')) return;
    if (isContacted) {
    } else {
    }
    onToggleContacted(faculty.id);
  };

  const handleEmailClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!requireAuth(`book a consultation with ${faculty.name}`, '/faculty-match')) {
      e.preventDefault();
      return;
    }
    if (!isContacted) onToggleContacted(faculty.id);
  };

  return (
    <article className="flex h-full flex-col justify-between rounded-lg border-t border-[#E6E4DD] px-1 pt-5 pb-2 transition-colors duration-150 hover:bg-black/[0.02] dark:border-white/[0.08] dark:hover:bg-white/[0.015]">
      <div>
        {/* Faculty Identity */}
        <div className="flex items-start gap-3.5">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${faculty.avatarColor}`}
          >
            {faculty.initials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-[#141517] dark:text-[#F7F8F8]">
                  {faculty.name}
                </h3>
                <p className="text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                  {faculty.title} · {faculty.department}
                </p>
              </div>
              {isAdmin && (onEdit || onDelete) && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(faculty)}
                      aria-label={`Edit ${faculty.name}`}
                      title="Edit faculty"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] transition-colors hover:text-[#141517] active:scale-[0.95] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(faculty)}
                      aria-label={`Delete ${faculty.name}`}
                      title="Delete faculty"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-700 transition-colors hover:bg-rose-500/20 active:scale-[0.95] cursor-pointer dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E7075] dark:text-[#B2B7C0]">
              {faculty.bio}
            </p>
          </div>
        </div>

        {/* Expertise Tags */}
        <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1">
          {faculty.expertiseTags.map((tag) => {
            const isMatched = matchedTags.includes(tag);
            return (
              <span
                key={tag}
                className={`text-[11px] font-medium ${
                  isMatched ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'text-[#52565E] dark:text-[#B2B7C0]'
                }`}
              >
                #{tag}
              </span>
            );
          })}
        </div>
      </div>

      {/* Bottom Aligned Logistics & Contact Actions */}
      <div className="mt-5">
        {/* Logistics Details */}
        <div className="grid grid-cols-1 gap-2.5 border-t border-[#E6E4DD] pt-3.5 text-xs sm:grid-cols-2 dark:border-[#222326]">
          <div className="flex items-start gap-2 text-[#6E7075] dark:text-[#B2B7C0]">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium">Lab / Cabin Location</p>
              <p className="font-mono font-medium text-[#141517] dark:text-[#F7F8F8]">
                {faculty.labLocation}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[#6E7075] dark:text-[#B2B7C0]">
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium">Office Hours</p>
              <p className="font-medium text-[#141517] dark:text-[#F7F8F8]">
                {faculty.officeHours}
              </p>
            </div>
          </div>
        </div>

        {/* Contact Actions */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E4DD] pt-3.5 dark:border-[#222326]">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <a
            href={toSafeMailtoHref(
              faculty.email,
              'Electrohub ECE Project Consultation'
            )}
            onClick={handleEmailClick}
            className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md bg-[#141517] px-3 py-1.5 text-xs font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
          >
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono">{faculty.email}</span>
          </a>

          <button
            type="button"
            onClick={handleCopyEmail}
            className="inline-flex items-center gap-1 rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#141517] transition-all hover:bg-[#F4F3EF] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:hover:bg-[#222326]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={handleSaveFaculty}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
            isContacted
              ? 'animate-pop border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
              : 'border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#B2B7C0]'
          }`}
        >
          {isContacted ? (
            <>
              <BookmarkCheck className="h-3.5 w-3.5" />
              <span>Saved Faculty</span>
            </>
          ) : (
            <>
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save Faculty</span>
            </>
          )}
        </button>
        </div>
      </div>
    </article>
  );
}
