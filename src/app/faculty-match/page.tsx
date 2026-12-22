import { Suspense } from 'react';
import { io } from 'next/cache';
import { redirect } from 'next/navigation';
import FacultyMatchClient from '@/components/FacultyMatchClient';
import { FEATURE_FLAGS } from '@/lib/features';
import type { FacultyMember, TechDomain } from '@/data/mockData';
import { matchFacultyProblemsFromList } from '@/lib/facultyMatcher';
import { createClient } from '@/lib/supabase/server';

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

async function FacultyMatchServer() {
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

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

  const techDomains = ((domainsRes.data ?? []) as { name: string }[]).map(
    (d) => d.name
  );

  const mapped: FacultyMember[] = ((facRes.data ?? []) as RawFacultyRow[]).map(
    (f) => ({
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
    })
  );

  const initialResults = matchFacultyProblemsFromList(
    {
      primaryDomain: techDomains[0] ?? '',
      secondaryDomains: [],
      stage: 'Concept & Architecture',
      description: '',
    },
    mapped
  );

  return (
    <FacultyMatchClient
      initialData={{
        facultyList: mapped,
        contactedIds: (inqRes.data ?? []).map((r) => r.faculty_id),
        results: initialResults,
        techDomains,
        userId: user?.id ?? null,
      }}
    />
  );
}

export default function FacultyMatchPage() {
  if (!FEATURE_FLAGS.facultyMatch) {
    redirect('/');
  }
  return (
    <Suspense
      fallback={
        <div className="w-full px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-8 w-56 animate-pulse rounded bg-[#E6E4DD] dark:bg-[#222326]" />
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="h-56 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
            <div className="h-56 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
            <div className="h-56 animate-pulse rounded-xl bg-[#FFFFFF] dark:bg-[#101113]" />
          </div>
        </div>
      }
    >
      <FacultyMatchServer />
    </Suspense>
  );
}
