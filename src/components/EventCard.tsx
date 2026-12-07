'use client';

import {
  Calendar,
  Check,
  Clock,
  ExternalLink,
  MapPin,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { normalizeExternalUrl, type ClubEvent } from '@/data/mockData';
import { playClick, playSuccess } from '@/lib/sound';

interface EventCardProps {
  event: ClubEvent;
  isRegistered: boolean;
  onToggleRegister: (eventId: string) => void;
  onDelete?: (eventId: string) => void;
}

export default function EventCard({
  event,
  isRegistered,
  onToggleRegister,
  onDelete,
}: EventCardProps) {
  const { isAdmin, requireAuth } = useAuth();
  const isHackathon = event.type === 'Hackathon';
  const isClosed = event.status === 'Closed';

  const handleRegisterClick = () => {
    if (isClosed) return;
    if (event.registrationUrl) {
      playSuccess();
      window.open(
        normalizeExternalUrl(event.registrationUrl),
        '_blank',
        'noopener,noreferrer'
      );
      return;
    }
    if (!requireAuth(`register for ${event.title}`, '/events')) return;
    playClick();
  };

  const handleTickClick = () => {
    if (!requireAuth(`save ${event.title} to My Registered`, '/events')) return;
    if (isRegistered) {
      playClick();
    } else {
      playSuccess();
    }
    onToggleRegister(event.id);
  };

  return (
    <article className="liquid-glass flex flex-col justify-between rounded-xl border p-5 transition-colors duration-150 hover:border-[#D0CEC4] dark:hover:border-[#2E3035]">
      <div>
        {/* Badges Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                isHackathon
                  ? 'border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {event.type}
            </span>
            {event.scope === 'other_college' && (
              <span className="inline-flex items-center rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[11px] font-medium text-purple-700 dark:text-purple-300">
                Other College
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                event.status === 'Closing Soon'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                  : event.status === 'Closed'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400'
                  : 'border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#8A8F98]'
              }`}
            >
              {event.status}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#6E7075] dark:text-[#8A8F98]">
              {event.date}
            </span>
            <button
              type="button"
              onClick={handleTickClick}
              aria-label={
                isRegistered ? 'Remove from My Registered' : 'Save to My Registered'
              }
              title={
                isRegistered ? 'Remove from My Registered' : 'Save to My Registered'
              }
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-all active:scale-[0.95] cursor-pointer ${
                isRegistered
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400'
                  : 'border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] hover:border-[#3B82F6]/40 hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#8A8F98] dark:hover:text-[#F7F8F8]'
              }`}
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
            </button>
            {isAdmin && onDelete && (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  onDelete(event.id);
                }}
                aria-label="Take down event"
                title="Take down event"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-700 transition-all hover:bg-rose-500/20 active:scale-[0.95] cursor-pointer dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Title & Description */}
        <h3 className="mt-3.5 text-lg font-semibold leading-snug text-[#141517] dark:text-[#F7F8F8]">
          {event.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#6E7075] dark:text-[#8A8F98]">
          {event.description}
        </p>

        {/* Venue & Time */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#6E7075] dark:text-[#8A8F98]">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            {event.venue}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            {event.time}
          </span>
        </div>

        {/* Tags */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {event.tags.map((tag) => (
            <span
              key={tag}
              className="rounded border border-[#E6E4DD] bg-[#F4F3EF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#6E7075] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#8A8F98]"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Spec Strip & Registration Action */}
      <div className="mt-5 space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] p-3 dark:border-[#222326] dark:bg-[#17181B]">
          <div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-[#6E7075] dark:text-[#8A8F98]">
              <Calendar className="h-3 w-3" />
              Deadline
            </p>
            <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
              {event.registrationDeadline}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-[#6E7075] dark:text-[#8A8F98]">
              <Users className="h-3 w-3" />
              Team Size
            </p>
            <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#141517] dark:text-[#F7F8F8]">
              {event.teamSizeLimit}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isClosed}
          onClick={handleRegisterClick}
          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium transition-all active:scale-[0.97] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
            isClosed
              ? 'border border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#8A8F98]'
              : 'bg-[#141517] text-[#FAF9F6] hover:bg-[#2A2C30] dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]'
          }`}
        >
          {isClosed ? (
            <span>Registration Closed</span>
          ) : (
            <>
              <span>Register Now</span>
              {event.registrationUrl && <ExternalLink className="h-3.5 w-3.5" />}
            </>
          )}
        </button>
      </div>
    </article>
  );
}
