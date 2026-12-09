'use client';

import { useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Clock,
  Copy,
  Mail,
  MapPin,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { FacultyMatchResult } from '@/data/mockData';
import { playClick, playSuccess } from '@/lib/sound';

interface FacultyCardProps {
  result: FacultyMatchResult;
  rank?: number;
  isContacted: boolean;
  onToggleContacted: (facultyId: string) => void;
}

export default function FacultyCard({
  result,
  isContacted,
  onToggleContacted,
}: FacultyCardProps) {
  const { requireAuth } = useAuth();
  const { faculty, matchedTags } = result;
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(faculty.email);
      playClick();
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleSaveFaculty = () => {
    if (!requireAuth(`save ${faculty.name} as faculty`, '/faculty-match')) return;
    if (isContacted) {
      playClick();
    } else {
      playSuccess();
    }
    onToggleContacted(faculty.id);
  };

  const handleEmailClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!requireAuth(`book a consultation with ${faculty.name}`, '/faculty-match')) {
      e.preventDefault();
      return;
    }
    playSuccess();
    if (!isContacted) onToggleContacted(faculty.id);
  };

  return (
    <article className="liquid-glass flex h-full flex-col justify-between rounded-xl border p-5 transition-colors duration-150 hover:border-[#D0CEC4] dark:hover:border-[#2E3035]">
      <div>
        {/* Faculty Identity */}
        <div className="flex items-start gap-3.5">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${faculty.avatarColor}`}
          >
            {faculty.initials}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-[#141517] dark:text-[#F7F8F8]">
              {faculty.name}
            </h3>
            <p className="text-xs font-medium text-[#6E7075] dark:text-[#8A8F98]">
              {faculty.title} · {faculty.department}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E7075] dark:text-[#8A8F98]">
              {faculty.bio}
            </p>
          </div>
        </div>

        {/* Expertise Tags */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {faculty.expertiseTags.map((tag) => {
            const isMatched = matchedTags.includes(tag);
            return (
              <span
                key={tag}
                className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                  isMatched
                    ? 'border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                    : 'border-[#E6E4DD] bg-[#FFFFFF] text-[#6E7075] dark:border-[#222326] dark:bg-[#08090A] dark:text-[#8A8F98]'
                }`}
              >
                {tag}
              </span>
            );
          })}
        </div>
      </div>

      {/* Bottom Aligned Logistics & Contact Actions */}
      <div className="mt-5">
        {/* Logistics Details */}
        <div className="grid grid-cols-1 gap-2.5 border-t border-[#E6E4DD] pt-3.5 text-xs sm:grid-cols-2 dark:border-[#222326]">
          <div className="flex items-start gap-2 text-[#6E7075] dark:text-[#8A8F98]">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium">Lab / Cabin Location</p>
              <p className="font-mono font-medium text-[#141517] dark:text-[#F7F8F8]">
                {faculty.labLocation}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[#6E7075] dark:text-[#8A8F98]">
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
            href={`mailto:${faculty.email}?subject=${encodeURIComponent(
              'Electrohub ECE Project Consultation'
            )}`}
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
              : 'border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#8A8F98]'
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
