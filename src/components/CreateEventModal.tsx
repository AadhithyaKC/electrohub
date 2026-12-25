'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { CalendarPlus, ExternalLink, X } from 'lucide-react';
import { normalizeExternalUrl, type EventScope, type EventType } from '@/data/mockData';
import { BACKDROP_VARIANTS, MODAL_VARIANTS } from '@/lib/motion';

export interface CreateEventPayload {
  title: string;
  type: EventType;
  scope: EventScope;
  dateLabel: string;
  timeLabel: string;
  venue: string;
  registrationDeadlineLabel: string;
  teamSizeLimit: string;
  registrationUrl: string;
  description: string;
  tags: string[];
}

interface CreateEventModalProps {
  isOpen: boolean;
  initialScope?: EventScope;
  onClose: () => void;
  onSubmit: (payload: CreateEventPayload) => Promise<void>;
}

const EVENT_TYPES: EventType[] = ['Hackathon', 'Workshop'];

function formatDateValue(isoDate: string): string {
  const trimmed = isoDate.trim();
  if (!trimmed) return 'TBA';
  const parsed = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTeamSizeLimit(minVal: string, maxVal: string): string {
  const min = minVal ? Number(minVal) : null;
  const max = maxVal ? Number(maxVal) : null;
  if (min !== null && max !== null) {
    const low = Math.min(min, max);
    const high = Math.max(min, max);
    if (low === high) {
      return `${low} ${low === 1 ? 'member' : 'members'}`;
    }
    return `${low}–${high} members`;
  }
  if (min !== null) {
    return `Min ${min} ${min === 1 ? 'member' : 'members'}`;
  }
  if (max !== null) {
    return `Up to ${max} ${max === 1 ? 'member' : 'members'}`;
  }
  return 'TBA';
}

const TEAM_SIZE_OPTIONS = ['1', '2', '3', '4', '5', '6', '8', '10'];

export default function CreateEventModal({
  isOpen,
  initialScope = 'club',
  onClose,
  onSubmit,
}: CreateEventModalProps) {
  const [scope, setScope] = useState<EventScope>(initialScope);
  const [type, setType] = useState<EventType>('Hackathon');
  const [title, setTitle] = useState('');
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [timeLabel, setTimeLabel] = useState('');
  const [venue, setVenue] = useState('');
  const [deadlineLabel, setDeadlineLabel] = useState('');
  const [minTeamSize, setMinTeamSize] = useState('');
  const [maxTeamSize, setMaxTeamSize] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!title.trim() || !description.trim()) {
      setErrorMsg('Title and description are required.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean)
        .slice(0, 5);

      await onSubmit({
        title: title.trim(),
        type,
        scope,
        dateLabel: formatDateValue(dateLabel),
        timeLabel: timeLabel.trim() || 'TBA',
        venue: venue.trim() || 'ECE Block',
        registrationDeadlineLabel: formatDateValue(deadlineLabel),
        teamSizeLimit: formatTeamSizeLimit(minTeamSize, maxTeamSize),
        registrationUrl: normalizeExternalUrl(registrationUrl),
        description: description.trim(),
        tags,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to create event.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <m.div
          key="create-event-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-event-modal-title"
          onClick={onClose}
        >
      <m.div
        variants={MODAL_VARIANTS}
        initial="initial"
        animate="animate"
        exit="exit"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E6E4DD]/80 bg-[#FFFFFF]/85 p-6 backdrop-blur-md shadow-[0_24px_60px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.65)] dark:border-[#222326] dark:bg-[#101113]/85 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E6E4DD] pb-4 dark:border-[#222326]">
          <div className="flex items-center gap-2">
            <CalendarPlus className="h-4 w-4 text-[#3B82F6]" />
            <h2
              id="create-event-modal-title"
              className="text-lg font-semibold text-[#141517] dark:text-[#F7F8F8]"
            >
              Add Event / Hackathon
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-[#6E7075] transition-colors hover:bg-[#F4F3EF] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Scope Pills */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]">
              Host
            </label>
            <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Event options">
              {(
                [
                  { value: 'club', label: 'Electrohub (Our College)' },
                  { value: 'other_college', label: 'Other College' },
                ] as const
              ).map((opt) => {
                const active = scope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setScope(opt.value);
                    }}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                      active
                        ? 'border-[#141517] bg-[#141517] text-[#FAF9F6] dark:border-[#E2E4E9] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                        : 'border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#B2B7C0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Type Pills */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]">
              Event Type
            </label>
            <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Event options">
              {EVENT_TYPES.map((item) => {
                const active = type === item;
                return (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setType(item);
                    }}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                      active
                        ? 'border-[#141517] bg-[#141517] text-[#FAF9F6] dark:border-[#E2E4E9] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                        : 'border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#B2B7C0]'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="ev-modal-title"
              className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
            >
              Title
            </label>
            <input
              id="ev-modal-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
          </div>

          <div>
            <label
              htmlFor="ev-modal-url"
              className="flex items-center gap-1.5 text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>Hackathon / Registration Site URL</span>
            </label>
            <input
              id="ev-modal-url"
              type="text"
              inputMode="url"
              value={registrationUrl}
              onChange={(e) => setRegistrationUrl(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3.5 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Date
              </label>
              <input
                type="date"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] [color-scheme:light] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Time / Duration
              </label>
              <input
                type="text"
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Venue
              </label>
              <input
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Registration Deadline
              </label>
              <input
                type="date"
                value={deadlineLabel}
                onChange={(e) => setDeadlineLabel(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] [color-scheme:light] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Team Size
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <select
                  aria-label="Minimum team size"
                  value={minTeamSize}
                  onChange={(e) => {
                    const nextMin = e.target.value;
                    setMinTeamSize(nextMin);
                    if (nextMin && maxTeamSize && Number(nextMin) > Number(maxTeamSize)) {
                      setMaxTeamSize(nextMin);
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                >
                  <option value="">Min</option>
                  {TEAM_SIZE_OPTIONS.map((num) => (
                    <option key={num} value={num}>
                      {num}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Maximum team size"
                  value={maxTeamSize}
                  onChange={(e) => {
                    const nextMax = e.target.value;
                    setMaxTeamSize(nextMax);
                    if (nextMax && minTeamSize && Number(nextMax) < Number(minTeamSize)) {
                      setMinTeamSize(nextMax);
                    }
                  }}
                  className="w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                >
                  <option value="">Max</option>
                  {TEAM_SIZE_OPTIONS.map((num) => (
                    <option key={num} value={num}>
                      {num}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ev-modal-desc"
              className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]"
            >
              Description
            </label>
            <textarea
              id="ev-modal-desc"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hardware tracks, provided kits, judging criteria..."
              className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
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
              className="rounded-md border border-[#E6E4DD] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141517] hover:bg-[#F4F3EF] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || !description.trim() || submitting}
              className="rounded-md bg-[#141517] px-4 py-2 text-sm font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
            >
              {submitting ? 'Creating...' : 'Create Event'}
            </button>
          </div>
        </form>
        </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
