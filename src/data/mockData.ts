import { useCallback, useSyncExternalStore } from 'react';

export type PostCategory =
  | 'Achievements'
  | 'Need Help'
  | 'Team / Hackathon'
  | 'Join Group';

export interface Comment {
  id: string;
  authorId?: string;
  parentId?: string | null;
  authorName: string;
  authorRole: string;
  authorInitials: string;
  avatarColor: string;
  authorAvatarUrl?: string;
  timestamp: string;
  content: string;
  attachments?: string[];
  isEdited?: boolean;
  upvotes?: number;
  isUpvoted?: boolean;
}

export interface Post {
  id: string;
  authorId?: string;
  title: string;
  content: string;
  category: PostCategory;
  authorName: string;
  authorRole: string;
  authorInitials: string;
  avatarColor: string;
  authorAvatarUrl?: string;
  timestamp: string;
  upvotes: number;
  isUpvoted?: boolean;
  tags: string[];
  images?: string[];
  linkedEventId?: string;
  linkedEventTitle?: string;
  isPinned?: boolean;
  isLocked?: boolean;
  isMine?: boolean;
  comments: Comment[];
}

export interface ClubStats {
  membersCount: number;
  activeProjects: number;
  upcomingEvents: number;
  facultyMentors: number;
}

export interface Contributor {
  id: string;
  name: string;
  role: string;
  initials: string;
  avatarColor: string;
  postsCreated: number;
  helpfulAnswers: number;
  upvotesReceived: number;
  eventsAttended: number;
  points: number;
  specialty: string;
}

export interface ContributionMetrics {
  postsCreated: number;
  helpfulReplies: number;
  upvotesReceived: number;
  eventsAttended: number;
}

export const SCORE_WEIGHTS = {
  post: 25,
  reply: 10,
  upvote: 5,
  event: 40,
} as const;

export function calculateContributionScore(metrics: ContributionMetrics): number {
  return (
    metrics.postsCreated * SCORE_WEIGHTS.post +
    metrics.helpfulReplies * SCORE_WEIGHTS.reply +
    metrics.upvotesReceived * SCORE_WEIGHTS.upvote +
    metrics.eventsAttended * SCORE_WEIGHTS.event
  );
}

export interface ActivityHeatmapDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface WeeklyVelocityPoint {
  week: string;
  posts: number;
  replies: number;
  benchHours: number;
}

export type EventType = 'Hackathon' | 'Workshop';
export type EventScope = 'club' | 'other_college';

export interface ClubEvent {
  id: string;
  title: string;
  type: EventType;
  scope?: EventScope;
  date: string;
  time: string;
  venue: string;
  registrationDeadline: string;
  daysLeft: number;
  teamSizeLimit: string;
  spotsLeft: number;
  totalSpots: number;
  description: string;
  tags: string[];
  registrationUrl?: string;
  status: 'Open' | 'Closing Soon' | 'Closed';
}

export type UserRole = 'member' | 'admin' | 'head_admin';

export type ModerationStatus = 'restricted' | 'banned';

export interface UserModerationRecord {
  userName: string;
  status: ModerationStatus;
  durationLabel: string;
  expiresAt: number | null;
  createdAt: number;
}

export const MODERATION_DURATIONS: {
  id: string;
  label: string;
  status: ModerationStatus;
  durationMs: number | null;
}[] = [
  { id: '1h', label: '1 Hour', status: 'restricted', durationMs: 60 * 60 * 1000 },
  { id: '24h', label: '24 Hours', status: 'restricted', durationMs: 24 * 60 * 60 * 1000 },
  { id: '7d', label: '7 Days', status: 'restricted', durationMs: 7 * 24 * 60 * 60 * 1000 },
  { id: 'indef', label: 'Indefinite Restriction', status: 'restricted', durationMs: null },
  { id: 'ban', label: 'Permanent Ban', status: 'banned', durationMs: null },
];

export interface ClubMember {
  id: string;
  name: string;
  email: string;
  rollNumber: string;
  year: string;
  initials: string;
  avatarColor: string;
  avatarUrl?: string;
  role: UserRole;
  track: TechDomain;
  isBanned?: boolean;
}

export function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export type TechDomain = string;

export type ProjectStage =
  | 'Concept & Architecture'
  | 'Schematic / Simulation'
  | 'Hardware Bring-up & Debug'
  | 'Optimization / Testing';

export interface FacultyMember {
  id: string;
  name: string;
  title: string;
  department: string;
  initials: string;
  avatarColor: string;
  primaryDomains: TechDomain[];
  expertiseTags: string[];
  keywords: string[];
  labLocation: string;
  officeHours: string;
  email: string;
  equipmentAvailable: string[];
  bio: string;
}

export interface FacultyMatchInput {
  primaryDomain: TechDomain;
  secondaryDomains: TechDomain[];
  stage: ProjectStage;
  description: string;
}

export interface FacultyMatchResult {
  faculty: FacultyMember;
  score: number;
  matchPercent: number;
  matchedTags: string[];
  rationale: string;
}

export interface StudentProfile {
  displayName: string;
  initials: string;
  avatarUrl?: string;
  rollNumber: string;
  year: string;
  tracks: TechDomain[];
  bio: string;
  githubUrl: string;
  linkedinUrl: string;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  hackathonAlerts: boolean;
  weeklyDigest: boolean;
}

export const POST_CATEGORIES: PostCategory[] = [
  'Achievements',
  'Need Help',
  'Team / Hackathon',
  'Join Group',
];

export const TECH_DOMAINS: TechDomain[] = [
  'PCB Design',
  'Embedded Systems',
  'Signal Processing',
  'RF / VLSI',
  'AI / ML',
];

export const PROJECT_STAGES: ProjectStage[] = [
  'Concept & Architecture',
  'Schematic / Simulation',
  'Hardware Bring-up & Debug',
  'Optimization / Testing',
];

export const CLUB_STATS: ClubStats = {
  membersCount: 412,
  activeProjects: 28,
  upcomingEvents: 5,
  facultyMentors: 14,
};

// Deterministic 16-week (112-day) activity heatmap ending 2026-12-06
export function getActivityHeatmap(extraTodayCount = 0): ActivityHeatmapDay[] {
  const days: ActivityHeatmapDay[] = [];
  const endUtc = Date.UTC(2026, 11, 6);
  const dayMs = 24 * 60 * 60 * 1000;

  for (let i = 111; i >= 0; i--) {
    const dt = new Date(endUtc - i * dayMs);
    const iso = dt.toISOString().slice(0, 10);
    // Deterministic pseudo-pattern simulating lab/hackathon bursts + weekly cadence
    const seed = (i * 17 + 23) % 29;
    const isWeekend = dt.getUTCDay() === 0 || dt.getUTCDay() === 6;
    let count = 0;
    if (seed > 23) count = 5;
    else if (seed > 17) count = 3;
    else if (seed > 10) count = 2;
    else if (seed > 6 && !isWeekend) count = 1;

    if (i === 0) count += extraTodayCount;

    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
    days.push({ date: iso, count, level });
  }
  return days;
}

export const WEEKLY_VELOCITY: WeeklyVelocityPoint[] = [
  { week: 'Oct 19', posts: 2, replies: 5, benchHours: 6 },
  { week: 'Oct 26', posts: 3, replies: 7, benchHours: 9 },
  { week: 'Nov 02', posts: 1, replies: 6, benchHours: 5 },
  { week: 'Nov 09', posts: 4, replies: 9, benchHours: 12 },
  { week: 'Nov 16', posts: 2, replies: 8, benchHours: 8 },
  { week: 'Nov 23', posts: 5, replies: 11, benchHours: 14 },
  { week: 'Nov 30', posts: 3, replies: 9, benchHours: 10 },
  { week: 'Dec 06', posts: 4, replies: 12, benchHours: 13 },
];

export const DEFAULT_STUDENT_PROFILE: StudentProfile = {
  displayName: 'Aarav Kapoor',
  initials: 'AK',
  rollNumber: '23ECE042',
  year: '3rd Year B.Tech Â· ECE',
  tracks: ['Embedded Systems', 'PCB Design', 'AI / ML'],
  bio: 'Building low-power STM32/ESP32 sensor nodes, 4-layer mixed-signal KiCad boards, and quantized TinyML DSP pipelines.',
  githubUrl: 'https://github.com/aarav-ece',
  linkedinUrl: 'https://linkedin.com/in/aarav-kapoor-ece',
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  hackathonAlerts: true,
  weeklyDigest: true,
};

export const DEFAULT_BANNED_WORDS = ['spam', 'scam', 'homework-for-hire'];

export function containsBannedWord(
  text: string,
  bannedWords: string[]
): string | null {
  const lower = text.toLowerCase();
  for (const word of bannedWords) {
    const clean = word.trim().toLowerCase();
    if (clean && lower.includes(clean)) {
      return word;
    }
  }
  return null;
}

export const STORAGE_KEYS = {
  posts: 'electrohub-posts-v1',
  events: 'electrohub-events-v1',
  members: 'electrohub-members-v1',
  bannedWords: 'electrohub-banned-words-v1',
  bannedUsers: 'electrohub-banned-users-v1',
  userModerations: 'electrohub-user-moderations-v1',
  friendRequests: 'electrohub-friend-requests-v1',
  authUser: 'electrohub-auth-user-v1',
  registeredEvents: 'electrohub-registered-events-v1',
  contactedFaculty: 'electrohub-contacted-faculty-v1',
  profile: 'electrohub-profile-v1',
  preferences: 'electrohub-preferences-v1',
  theme: 'electrohub-theme',
} as const;

export const STATE_SYNC_EVENT = 'electrohub-state-updated';

export function readStoredJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStoredJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event(STATE_SYNC_EVENT));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function applyThemePreference(theme: 'light' | 'dark'): void {
  if (typeof window === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    window.localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // Ignore storage error
  }
}

export function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const MAX_ROLL_NUMBER_LENGTH = 10;

export function formatRollNumber(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase().slice(0, MAX_ROLL_NUMBER_LENGTH);
}

const snapshotCache = new Map<string, { raw: string | null; value: unknown }>();

function getStoredSnapshot<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const cached = snapshotCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.value as T;
    }
    const parsed = raw ? (JSON.parse(raw) as T) : fallback;
    snapshotCache.set(key, { raw, value: parsed });
    return parsed;
  } catch {
    return fallback;
  }
}

export function useStoredState<T>(
  key: string,
  fallback: T
): [T, (updater: T | ((prev: T) => T)) => void] {
  const subscribe = useCallback((onStoreChange: () => void) => {
    const handleChange = () => onStoreChange();
    window.addEventListener(STATE_SYNC_EVENT, handleChange);
    window.addEventListener('storage', handleChange);
    return () => {
      window.removeEventListener(STATE_SYNC_EVENT, handleChange);
      window.removeEventListener('storage', handleChange);
    };
  }, []);

  const value = useSyncExternalStore(
    subscribe,
    () => getStoredSnapshot<T>(key, fallback),
    () => fallback
  );

  const setValue = useCallback(
    (updater: T | ((prev: T) => T)) => {
      const current = getStoredSnapshot<T>(key, fallback);
      const next =
        typeof updater === 'function'
          ? (updater as (prev: T) => T)(current)
          : updater;
      writeStoredJson(key, next);
    },
    [key, fallback]
  );

  return [value, setValue];
}
