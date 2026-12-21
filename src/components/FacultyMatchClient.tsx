'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import {
  GraduationCap,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  APPLE_SPRING,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  TAP_FEEDBACK,
} from '@/lib/motion';
import type { CreateFacultyPayload } from '@/components/CreateFacultyModal';
import FacultyCard from '@/components/FacultyCard';

const CreateFacultyModal = dynamic(
  () => import('@/components/CreateFacultyModal'),
  { ssr: false }
);
import { useAuth } from '@/context/AuthContext';
import {
  PROJECT_STAGES,
  computeInitials,
  type FacultyMatchResult,
  type FacultyMember,
  type ProjectStage,
  type TechDomain,
} from '@/data/mockData';
import { matchFacultyProblemsFromList } from '@/lib/facultyMatcher';
import { createClient } from '@/lib/supabase/client';

interface RawFacultyRow {
  id: string;
  name: string;
  title: string;
  department: string;
  initials: string;
  avatar_color: string;
  primary_domains: string[] | null;
  expertise_tags: string[] | null;
  keywords: string[] | null;
  lab_location: string;
  office_hours: string;
  email: string;
  equipment_available: string[] | null;
  bio: string;
}

export interface FacultyMatchInitialData {
  facultyList: FacultyMember[];
  contactedIds: string[];
  results: FacultyMatchResult[];
  techDomains: string[];
  userId: string | null;
}

export default function FacultyMatchClient({
  initialData,
}: {
  initialData: FacultyMatchInitialData;
}) {
  const { user, isAdmin } = useAuth();
  const [facultyList, setFacultyList] = useState<FacultyMember[]>(
    initialData.facultyList
  );
  const [domains, setDomains] = useState<string[]>(initialData.techDomains);
  const [newDomainInput, setNewDomainInput] = useState('');
  const [loadingFaculty, setLoadingFaculty] = useState(false);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [addFacultyOpen, setAddFacultyOpen] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState<FacultyMember | null>(null);
  const [confirmDeleteFaculty, setConfirmDeleteFaculty] = useState<FacultyMember | null>(null);

  const [primaryDomain, setPrimaryDomain] = useState<TechDomain>(
    initialData.techDomains[0] ?? ''
  );
  const [secondaryDomains, setSecondaryDomains] = useState<TechDomain[]>([]);
  const [stage, setStage] = useState<ProjectStage>('Concept & Architecture');
  const [description, setDescription] = useState<string>('');

  const [results, setResults] = useState<FacultyMatchResult[]>(
    initialData.results
  );
  const [contactedIds, setContactedIds] = useState<string[]>(
    initialData.contactedIds
  );
  const prevUserIdRef = useRef<string | null>(initialData.userId);

  const loadFacultyAndInquiries = useCallback(async () => {
    const supabase = createClient();
    try {
      const [facRes, inqRes, domainsRes] = await Promise.all([
        supabase
          .from('faculty')
          .select(
            'id, name, title, department, initials, avatar_color, primary_domains, expertise_tags, keywords, lab_location, office_hours, email, equipment_available, bio'
          )
          .order('name', { ascending: true }),
        user?.id
          ? supabase
              .from('faculty_inquiries')
              .select('faculty_id')
              .eq('user_id', user.id)
          : Promise.resolve({
              data: [] as { faculty_id: string }[],
              error: null,
            }),
        supabase
          .from('tech_domains')
          .select('name')
          .order('name', { ascending: true }),
      ]);

      const nextDomains = ((domainsRes.data ?? []) as { name: string }[]).map(
        (d) => d.name
      );
      setDomains(nextDomains);

      const mapped: FacultyMember[] = (
        (facRes.data ?? []) as RawFacultyRow[]
      ).map((f) => ({
        id: f.id,
        name: f.name,
        title: f.title,
        department: f.department,
        initials: f.initials,
        avatarColor: f.avatar_color,
        primaryDomains: (f.primary_domains ?? []) as TechDomain[],
        expertiseTags: f.expertise_tags ?? [],
        keywords: f.keywords ?? [],
        labLocation: f.lab_location,
        officeHours: f.office_hours,
        email: f.email,
        equipmentAvailable: f.equipment_available ?? [],
        bio: f.bio,
      }));

      setFacultyList(mapped);
      setContactedIds((inqRes.data ?? []).map((r) => r.faculty_id));
      setResults(
        matchFacultyProblemsFromList(
          {
            primaryDomain: primaryDomain || nextDomains[0] || '',
            secondaryDomains: [],
            stage: 'Concept & Architecture',
            description: '',
          },
          mapped
        )
      );
    } finally {
      setLoadingFaculty(false);
    }
  }, [user?.id, primaryDomain]);

  useEffect(() => {
    const currentId = user?.id ?? null;
    if (prevUserIdRef.current === currentId) return;
    prevUserIdRef.current = currentId;
    void loadFacultyAndInquiries();
  }, [user?.id, loadFacultyAndInquiries]);

  useEffect(() => {
    if (!intakeOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIntakeOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [intakeOpen]);

  const handleSelectPrimaryDomain = (domain: TechDomain) => {
    const nextSecondary = secondaryDomains.filter((d) => d !== domain);
    setPrimaryDomain(domain);
    setSecondaryDomains(nextSecondary);
    setResults(
      matchFacultyProblemsFromList(
        {
          primaryDomain: domain,
          secondaryDomains: nextSecondary,
          stage,
          description,
        },
        facultyList
      )
    );
  };

  const toggleSecondaryDomain = (domain: TechDomain) => {
    if (domain === primaryDomain) return;
    const nextSecondary = secondaryDomains.includes(domain)
      ? secondaryDomains.filter((d) => d !== domain)
      : [...secondaryDomains, domain];
    setSecondaryDomains(nextSecondary);
    setResults(
      matchFacultyProblemsFromList(
        {
          primaryDomain,
          secondaryDomains: nextSecondary,
          stage,
          description,
        },
        facultyList
      )
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const matched = matchFacultyProblemsFromList(
      {
        primaryDomain,
        secondaryDomains,
        stage,
        description,
      },
      facultyList
    );
    setResults(matched);
    setIntakeOpen(false);
  };

  const handleReset = () => {
    const defaultDomain = domains[0] ?? '';
    setPrimaryDomain(defaultDomain);
    setSecondaryDomains([]);
    setStage('Concept & Architecture');
    setDescription('');
    setResults(
      matchFacultyProblemsFromList(
        {
          primaryDomain: defaultDomain,
          secondaryDomains: [],
          stage: 'Concept & Architecture',
          description: '',
        },
        facultyList
      )
    );
  };

  const handleAddDomain = async (rawName: string) => {
    const name = rawName.trim();
    if (!name || !user || !isAdmin) return;
    if (domains.some((d) => d.toLowerCase() === name.toLowerCase())) return;
    const supabase = createClient();
    const { error } = await supabase.from('tech_domains').insert({
      name,
      created_by: user.id,
    });
    if (error) {
      throw new Error(error.message || 'Could not add technical domain.');
    }
    const next = [...domains, name].sort((a, b) => a.localeCompare(b));
    setDomains(next);
    if (!primaryDomain) {
      setPrimaryDomain(name);
    }
  };

  const handleRemoveDomain = async (domainName: string) => {
    if (!user || !isAdmin) return;
    const next = domains.filter((d) => d !== domainName);
    setDomains(next);
    if (primaryDomain === domainName) {
      setPrimaryDomain(next[0] ?? '');
    }
    setSecondaryDomains((prev) => prev.filter((d) => d !== domainName));
    const supabase = createClient();
    await supabase.from('tech_domains').delete().eq('name', domainName);
  };

  const handleToggleContacted = async (facultyId: string) => {
    if (!user) return;
    const isContacted = contactedIds.includes(facultyId);
    const nextContacted = !isContacted;

    setContactedIds((prev) =>
      nextContacted
        ? [...prev, facultyId]
        : prev.filter((id) => id !== facultyId)
    );

    const supabase = createClient();
    const { error } = nextContacted
      ? await supabase
          .from('faculty_inquiries')
          .insert({ user_id: user.id, faculty_id: facultyId })
      : await supabase
          .from('faculty_inquiries')
          .delete()
          .eq('user_id', user.id)
          .eq('faculty_id', facultyId);

    if (error) {
      await loadFacultyAndInquiries();
    }
  };

  const handleUpdateFaculty = async (
    facultyId: string,
    payload: CreateFacultyPayload
  ) => {
    if (!user || !isAdmin) {
      throw new Error('Only admins can edit faculty members.');
    }
    const supabase = createClient();
    const { error } = await supabase
      .from('faculty')
      .update({
        name: payload.name,
        title: payload.title,
        department: payload.department,
        initials: computeInitials(payload.name),
        primary_domains: payload.primaryDomains,
        expertise_tags: payload.expertiseTags,
        keywords: payload.keywords,
        lab_location: payload.labLocation,
        office_hours: payload.officeHours,
        email: payload.email,
        equipment_available: payload.equipmentAvailable,
        bio: payload.bio,
      })
      .eq('id', facultyId);
    if (error) {
      throw new Error(error.message || 'Could not update faculty member.');
    }
    await loadFacultyAndInquiries();
  };

  const handleDeleteFaculty = async (facultyId: string) => {
    if (!user || !isAdmin) return;
    setFacultyList((prev) => prev.filter((f) => f.id !== facultyId));
    setResults((prev) => prev.filter((r) => r.faculty.id !== facultyId));
    setContactedIds((prev) => prev.filter((id) => id !== facultyId));
    const supabase = createClient();
    const { error } = await supabase.from('faculty').delete().eq('id', facultyId);
    if (error) {
      await loadFacultyAndInquiries();
    }
  };

  const handleCreateFaculty = async (payload: CreateFacultyPayload) => {
    if (!user || !isAdmin) {
      throw new Error('Only admins can add faculty members.');
    }
    const supabase = createClient();
    const { error } = await supabase.from('faculty').insert({
      name: payload.name,
      title: payload.title,
      department: payload.department,
      initials: computeInitials(payload.name),
      avatar_color: 'bg-[#2563EB] text-white',
      primary_domains: payload.primaryDomains,
      expertise_tags: payload.expertiseTags,
      keywords: payload.keywords,
      lab_location: payload.labLocation,
      office_hours: payload.officeHours,
      email: payload.email,
      equipment_available: payload.equipmentAvailable,
      bio: payload.bio,
    });
    if (error) {
      throw new Error(error.message || 'Could not add faculty member.');
    }
    await loadFacultyAndInquiries();
  };

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      {/* Centered Header */}
      <div className="border-b border-black/[0.06] pb-6 text-center dark:border-white/[0.08]">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]">
          Faculty Finder
        </h1>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIntakeOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-[#141517] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Problem Intake</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setAddFacultyOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-black/[0.06] bg-[#FFFFFF]/80 px-3.5 py-2 text-xs font-medium text-[#141517] transition-all hover:bg-[#F4F3EF] active:scale-[0.97] cursor-pointer dark:border-[#222326] dark:bg-[#101113]/80 dark:text-[#F7F8F8] dark:hover:bg-[#17181B]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Faculty</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Domain Switcher + Active Problem Summary */}
      <div className="mt-5 flex flex-wrap items-center justify-center sm:justify-between gap-3 border-b border-black/[0.06] pb-2.5 dark:border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-5">
          {domains.length > 0 ? (
            domains.map((domain) => {
              const active = primaryDomain === domain;
              return (
                <span key={domain} className="inline-flex items-center gap-1">
                  <m.button
                    type="button"
                    whileTap={TAP_FEEDBACK}
                    onClick={() => handleSelectPrimaryDomain(domain)}
                    className={`relative pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'text-[#141517] dark:text-[#FAF9F6]'
                        : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
                    }`}
                  >
                    {domain}
                    {active && (
                      <m.span
                        layoutId="faculty-domain-tab"
                        transition={APPLE_SPRING}
                        className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#141517] dark:bg-[#FAF9F6]"
                      />
                    )}
                  </m.button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveDomain(domain)}
                      aria-label={`Remove ${domain}`}
                      className="rounded p-0.5 text-[#6E7075] hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer dark:text-[#B2B7C0]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              );
            })
          ) : (
            <span className="text-xs text-[#6E7075] dark:text-[#B2B7C0]">
              No technical domains added yet.
            </span>
          )}

          {isAdmin && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newDomainInput.trim()) return;
                void handleAddDomain(newDomainInput).then(() =>
                  setNewDomainInput('')
                );
              }}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="text"
                value={newDomainInput}
                onChange={(e) => setNewDomainInput(e.target.value)}
                className="min-w-0 flex-1 sm:w-36 sm:flex-initial rounded-md border border-black/[0.06] bg-[#FFFFFF] px-2.5 py-1 text-xs text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
              />
              <button
                type="submit"
                disabled={!newDomainInput.trim()}
                className="inline-flex items-center gap-1 rounded-md border border-black/[0.06] bg-[#F4F3EF] px-2.5 py-1 text-xs font-medium text-[#141517] hover:bg-[#EAE8E1] disabled:opacity-45 cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
              >
                <Plus className="h-3 w-3" />
                <span>Add Domain</span>
              </button>
            </form>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setIntakeOpen(true);
          }}
          className="text-xs font-medium text-[#3B82F6] hover:underline cursor-pointer"
        >
          Edit problem details →
        </button>
      </div>

      {/* Recommended Professors Section */}
      <section aria-live="polite" className="mt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#3B82F6]" />
            <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
              Recommended Professors
            </h2>
          </div>
        </div>

        {loadingFaculty ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="h-56 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
            <div className="h-56 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
            <div className="h-56 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
          </div>
        ) : results.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {results.map((result, idx) => (
              <FacultyCard
                key={result.faculty.id}
                result={result}
                rank={idx}
                isContacted={contactedIds.includes(result.faculty.id)}
                onToggleContacted={handleToggleContacted}
                onEdit={
                  isAdmin
                    ? (fac) => {
                        setEditingFaculty(fac);
                        setAddFacultyOpen(true);
                      }
                    : undefined
                }
                onDelete={
                  isAdmin
                    ? (fac) => {
                        setConfirmDeleteFaculty(fac);
                      }
                    : undefined
                }
              />
            ))}
          </div>
        ) : (
          <div className="py-12 text-center">
            <GraduationCap className="mx-auto h-6 w-6 text-[#6E7075] dark:text-[#B2B7C0]" />
            <p className="mt-2 text-sm font-medium text-[#141517] dark:text-[#F7F8F8]">
              No faculty members added yet
            </p>
            <p className="mt-1 text-xs text-[#6E7075] dark:text-[#B2B7C0]">
              {isAdmin
                ? 'Add ECE faculty members with domains, lab details, and matching keywords.'
                : 'Check back soon once club admins add faculty mentors.'}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setAddFacultyOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#141517] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2C30] cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Faculty</span>
              </button>
            )}
          </div>
        )}
      </section>

      <CreateFacultyModal
        key={editingFaculty?.id ?? 'new'}
        isOpen={addFacultyOpen}
        availableDomains={domains}
        initialFaculty={editingFaculty}
        onAddDomain={handleAddDomain}
        onClose={() => {
          setAddFacultyOpen(false);
          setEditingFaculty(null);
        }}
        onSubmit={async (payload) => {
          if (editingFaculty) {
            await handleUpdateFaculty(editingFaculty.id, payload);
          } else {
            await handleCreateFaculty(payload);
          }
        }}
      />

      <AnimatePresence>
        {confirmDeleteFaculty && (
          <m.div
            key="delete-faculty-confirm-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm delete faculty"
            onClick={() => setConfirmDeleteFaculty(null)}
          >
            <m.div
              variants={MODAL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="w-full max-w-sm rounded-2xl border border-black/[0.06] bg-[#FFFFFF]/95 p-5 shadow-2xl backdrop-blur-md dark:border-white/[0.12] dark:bg-[#0B0B0E]/95"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-black/[0.06] pb-3 dark:border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <Trash2 className="h-4 w-4 text-rose-400" />
                  <h3 className="text-sm font-semibold text-[#141517] dark:text-[#FAF9F6]">
                    Are you sure?
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFaculty(null)}
                  aria-label="Close delete confirmation"
                  className="rounded-md p-1 text-[#52565E] hover:bg-black/[0.05] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-white/[0.06] dark:hover:text-[#FAF9F6]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-3.5 text-xs leading-relaxed text-[#52565E] dark:text-[#B2B7C0]">
                This will permanently remove{' '}
                <span className="font-medium text-[#141517] dark:text-[#FAF9F6]">
                  {confirmDeleteFaculty.name}
                </span>{' '}
                from Faculty Finder. This action cannot be undone.
              </p>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFaculty(null)}
                  className="rounded-md border border-black/[0.06] bg-[#F4F3EF] px-3 py-1.5 text-xs font-medium text-[#141517] transition-colors hover:bg-[#EAE8E1] cursor-pointer dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#FAF9F6] dark:hover:bg-white/[0.08]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = confirmDeleteFaculty.id;
                    setConfirmDeleteFaculty(null);
                    void handleDeleteFaculty(targetId);
                  }}
                  className="rounded-md bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-500 cursor-pointer"
                >
                  Delete Faculty
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Problem Intake Modal (styled like CreatePostModal) */}
      <AnimatePresence>
        {intakeOpen && (
          <m.div
            key="problem-intake-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="problem-intake-modal-title"
            onClick={() => setIntakeOpen(false)}
          >
            <m.div
              variants={MODAL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-black/[0.06]/80 bg-[#FFFFFF]/80 p-6 backdrop-blur-md shadow-[0_24px_60px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.65)] dark:border-[#222326]/90 dark:bg-[#101113]/80 dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.05)]"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-4 dark:border-[#222326]">
              <h2
                id="problem-intake-modal-title"
                className="text-lg font-semibold text-[#141517] dark:text-[#F7F8F8]"
              >
                Problem Intake
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#6E7075] transition-colors hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIntakeOpen(false);
                  }}
                  aria-label="Close modal"
                  className="rounded-md p-1.5 text-[#6E7075] transition-colors hover:bg-[#F4F3EF] hover:text-[#141517] cursor-pointer dark:text-[#B2B7C0] dark:hover:bg-[#17181B] dark:hover:text-[#F7F8F8]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Step 1: Primary Domain */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]">
                  1. Primary Technical Domain
                </label>
                {domains.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {domains.map((domain) => {
                      const active = primaryDomain === domain;
                      return (
                        <button
                          key={domain}
                          type="button"
                          onClick={() => handleSelectPrimaryDomain(domain)}
                          className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all active:scale-[0.97] cursor-pointer ${
                            active
                              ? 'border-[#141517] bg-[#141517] text-[#FAF9F6] dark:border-[#E2E4E9] dark:bg-[#E2E4E9] dark:text-[#08090A]'
                              : 'border-black/[0.06] bg-[#F4F3EF] text-[#6E7075] hover:text-[#141517] dark:border-[#222326] dark:bg-[#17181B] dark:text-[#B2B7C0] dark:hover:text-[#F7F8F8]'
                          }`}
                        >
                          {domain}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#6E7075] dark:text-[#B2B7C0]">
                    No technical domains added yet.
                  </p>
                )}
              </div>

              {/* Optional Secondary Domains */}
              {domains.length > 1 && (
                <div>
                  <label className="block text-xs font-medium text-[#6E7075] dark:text-[#B2B7C0]">
                    Secondary Overlap (optional)
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {domains
                      .filter((d) => d !== primaryDomain)
                      .map((domain) => {
                        const selected = secondaryDomains.includes(domain);
                        return (
                          <button
                            key={domain}
                            type="button"
                            onClick={() => toggleSecondaryDomain(domain)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                                : 'border-black/[0.06] bg-[#FFFFFF] text-[#6E7075] hover:bg-[#F4F3EF] dark:border-[#222326] dark:bg-[#08090A] dark:text-[#B2B7C0]'
                            }`}
                          >
                            + {domain}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Step 2: Project Stage */}
              <div>
                <label
                  htmlFor="project-stage"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]"
                >
                  2. Current Project Stage
                </label>
                <select
                  id="project-stage"
                  value={stage}
                  onChange={(e) => setStage(e.target.value as ProjectStage)}
                  className="mt-2 w-full rounded-md border border-black/[0.06] bg-[#F4F3EF] px-3 py-2 text-sm text-[#141517] focus:border-[#3B82F6] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8] dark:[color-scheme:dark]"
                >
                  {PROJECT_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 3: Problem Description */}
              <div>
                <label
                  htmlFor="problem-desc"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E7075] dark:text-[#B2B7C0]"
                >
                  3. Technical Problem or Need
                </label>
                <textarea
                  id="problem-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-2 w-full rounded-md border border-black/[0.06] bg-[#FFFFFF] px-3.5 py-2.5 text-sm leading-relaxed text-[#141517] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-black/[0.06] pt-4 dark:border-[#222326]">
                <button
                  type="button"
                  onClick={() => {
                    setIntakeOpen(false);
                  }}
                  className="rounded-md border border-black/[0.06] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141517] hover:bg-[#F4F3EF] cursor-pointer dark:border-[#222326] dark:bg-[#17181B] dark:text-[#F7F8F8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-md bg-[#141517] px-4 py-2 text-sm font-medium text-[#FAF9F6] transition-all hover:bg-[#2A2C30] active:scale-[0.97] cursor-pointer dark:bg-[#E2E4E9] dark:text-[#08090A] dark:hover:bg-[#FFFFFF]"
                >
                  <Search className="h-4 w-4" />
                  <span>Find Professors</span>
                </button>
              </div>
            </form>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
