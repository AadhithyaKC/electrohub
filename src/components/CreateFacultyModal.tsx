'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { GraduationCap, Plus, X } from 'lucide-react';
import type { FacultyMember, TechDomain } from '@/data/mockData';
import { BACKDROP_VARIANTS, MODAL_VARIANTS } from '@/lib/motion';

export interface CreateFacultyPayload {
  name: string;
  title: string;
  department: string;
  email: string;
  primaryDomains: TechDomain[];
  expertiseTags: string[];
  keywords: string[];
  labLocation: string;
  officeHours: string;
  equipmentAvailable: string[];
  bio: string;
}

interface CreateFacultyModalProps {
  isOpen: boolean;
  availableDomains: TechDomain[];
  initialFaculty?: FacultyMember | null;
  onAddDomain?: (domain: string) => Promise<void>;
  onClose: () => void;
  onSubmit: (payload: CreateFacultyPayload) => Promise<void>;
}

const TITLES = [
  'Professor',
  'Associate Professor',
  'Assistant Professor',
] as const;

function parseTimeTo24Hour(raw: string): string {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return '';
  let hour = Number(match[1]);
  const minute = match[2];
  const period = match[3].toUpperCase();
  if (period === 'PM' && hour < 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${minute}`;
}

function parseOfficeHoursRange(raw: string): { start: string; end: string } {
  const parts = raw.split(/[–-]/).map((s) => s.trim());
  if (parts.length !== 2) return { start: '', end: '' };
  return {
    start: parseTimeTo24Hour(parts[0]),
    end: parseTimeTo24Hour(parts[1]),
  };
}

export default function CreateFacultyModal({
  isOpen,
  availableDomains,
  initialFaculty = null,
  onAddDomain,


  onClose,
  onSubmit,
}: CreateFacultyModalProps) {
  const initialHours = initialFaculty
    ? parseOfficeHoursRange(initialFaculty.officeHours)
    : { start: '', end: '' };
  const [name, setName] = useState(initialFaculty?.name ?? '');
  const [title, setTitle] = useState<string>(initialFaculty?.title || TITLES[0]);
  const [department, setDepartment] = useState(initialFaculty?.department || 'ECE');
  const [email, setEmail] = useState(initialFaculty?.email ?? '');
  const [primaryDomains, setPrimaryDomains] = useState<TechDomain[]>(
    initialFaculty?.primaryDomains ?? []
  );
  const [newDomainInput, setNewDomainInput] = useState('');
  const [addingDomain, setAddingDomain] = useState(false);
  const [expertiseInput, setExpertiseInput] = useState(
    initialFaculty ? initialFaculty.expertiseTags.join(', ') : ''
  );
  const [keywordsInput, setKeywordsInput] = useState(
    initialFaculty ? initialFaculty.keywords.join(', ') : ''
  );
  const [labLocation, setLabLocation] = useState(initialFaculty?.labLocation ?? '');
  const [officeStart, setOfficeStart] = useState(initialHours.start);
  const [officeEnd, setOfficeEnd] = useState(initialHours.end);
  const [equipmentInput, setEquipmentInput] = useState(
    initialFaculty ? initialFaculty.equipmentAvailable.join(', ') : ''
  );
  const [bio, setBio] = useState(initialFaculty?.bio ?? '');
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

  const toggleDomain = (domain: TechDomain) => {
    setPrimaryDomains((prev) =>
      prev.includes(domain)
        ? prev.filter((d) => d !== domain)
        : [...prev, domain]
    );
  };

  const handleCreateDomain = async () => {
    const trimmed = newDomainInput.trim();
    if (!trimmed || !onAddDomain || addingDomain) return;
    setAddingDomain(true);
    try {
      await onAddDomain(trimmed);
      setPrimaryDomains((prev) =>
        prev.includes(trimmed) ? prev : [...prev, trimmed]
      );
      setNewDomainInput('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to add technical domain.'
      );
    } finally {
      setAddingDomain(false);
    }
  };

  const splitCsv = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const formatClockTime = (hhmm: string) => {
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
    const period = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!name.trim() || !email.trim() || !labLocation.trim() || !officeStart || !officeEnd) {
      setErrorMsg('Name, email, lab location, and office hours (start & end) are required.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        title: title.trim() || 'Professor',
        department: department.trim() || 'ECE',
        email: email.trim().toLowerCase(),
        primaryDomains,
        expertiseTags: splitCsv(expertiseInput),
        keywords: splitCsv(keywordsInput).map((k) => k.toLowerCase()),
        labLocation: labLocation.trim(),
        officeHours: `${formatClockTime(officeStart)} – ${formatClockTime(officeEnd)}`,
        equipmentAvailable: splitCsv(equipmentInput),
        bio: bio.trim(),
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to add faculty member.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <m.div
          key="create-faculty-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-faculty-modal-title"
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
            <GraduationCap className="h-4 w-4 text-[#3B82F6]" />
            <h2
              id="create-faculty-modal-title"
              className="text-lg font-semibold text-[#141517] dark:text-[#F7F8F8]"
            >
              {initialFaculty ? 'Edit Faculty Member' : 'Add Faculty Member'}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Title
              </label>
              <select
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
              >
                {TITLES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Department / Research Group
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
          </div>

          {/* Primary Domains (matching metric) */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]">
              Primary Technical Domains
            </label>
            {availableDomains.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {availableDomains.map((domain) => {
                  const active = primaryDomains.includes(domain);
                  return (
                    <button
                      key={domain}
                      type="button"
                      onClick={() => toggleDomain(domain)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                        active
                          ? 'border-[#141517] bg-[#141517] text-[#FAF9F6] dark:border-[#E2E4E9] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                          : 'border-[#E6E4DD] bg-[#F4F3EF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#B2B7C0]'
                      }`}
                    >
                      {domain}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                No technical domains added yet. Add one below.
              </p>
            )}
            {onAddDomain && (
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  value={newDomainInput}
                  onChange={(e) => setNewDomainInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCreateDomain();
                    }
                  }}
                  className="flex-1 rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                />
                <button
                  type="button"
                  disabled={!newDomainInput.trim() || addingDomain}
                  onClick={() => void handleCreateDomain()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E4DD] bg-[#F4F3EF] px-2.5 py-1.5 text-xs font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] disabled:opacity-45 cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Domain</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Lab / Cabin Location
              </label>
              <input
                type="text"
                required
                value={labLocation}
                onChange={(e) => setLabLocation(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Office Hours
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <input
                  type="time"
                  required
                  aria-label="Office hours start time"
                  value={officeStart}
                  onChange={(e) => setOfficeStart(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#141517] [color-scheme:light] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
                />
                <input
                  type="time"
                  required
                  aria-label="Office hours end time"
                  value={officeEnd}
                  onChange={(e) => setOfficeEnd(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#141517] [color-scheme:light] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
              Expertise Tags (comma-separated)
            </label>
            <input
              type="text"
              value={expertiseInput}
              onChange={(e) => setExpertiseInput(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Matching Keywords (comma-separated)
              </label>
              <input
                type="text"
                value={keywordsInput}
                onChange={(e) => setKeywordsInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
                Lab Equipment (comma-separated)
              </label>
              <input
                type="text"
                value={equipmentInput}
                onChange={(e) => setEquipmentInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] dark:text-[#D1D5DB]">
              Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E6E4DD] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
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
              disabled={submitting}
              className="rounded-md bg-[#141517] px-4 py-2 text-sm font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] disabled:opacity-50 cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
            >
              {submitting
                ? initialFaculty
                  ? 'Saving...'
                  : 'Adding...'
                : initialFaculty
                ? 'Save Changes'
                : 'Add Faculty'}
            </button>
          </div>
        </form>
        </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
