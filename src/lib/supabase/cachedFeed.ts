import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { cacheLife, cacheTag } from 'next/cache';
import type { EventType, PostCategory } from '@/data/mockData';

export interface CachedProfileSummary {
  id: string;
  display_name: string;
  year_label: string;
  initials: string;
  avatar_color: string;
  avatar_url: string | null;
}

export interface CachedCommentRow {
  id: string;
  author_id: string;
  parent_id: string | null;
  content: string;
  attachments?: string[] | null;
  upvotes_count: number;
  created_at: string;
  author: CachedProfileSummary | CachedProfileSummary[] | null;
}

export interface CachedPostRow {
  id: string;
  author_id: string;
  title: string;
  content: string;
  category: PostCategory;
  tags: string[] | null;
  images: string[] | null;
  linked_event_id: string | null;
  is_pinned: boolean;
  is_locked: boolean;
  upvotes_count: number;
  created_at: string;
  author: CachedProfileSummary | CachedProfileSummary[] | null;
  linked_event: { title: string } | { title: string }[] | null;
  comments: CachedCommentRow[] | null;
}

export interface CachedEventRow {
  id: string;
  title: string;
  type: EventType;
  date_label: string;
  time_label: string;
  venue: string;
  registration_deadline_label: string;
  team_size_limit: string;
  total_spots: number;
  spots_left?: number;
  description: string;
  tags: string[] | null;
  status: 'Open' | 'Closing Soon' | 'Closed';
}

export interface CachedPublicFeedData {
  rawPosts: CachedPostRow[];
  rawEvents: CachedEventRow[];
  bannedWords: string[];
}

export async function fetchCachedPublicFeed(): Promise<CachedPublicFeedData> {
  'use cache';
  cacheLife({ revalidate: 30 });
  cacheTag('public-feed');

  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [postsRes, eventsRes, wordsRes] = await Promise.all([
    supabase
      .from('posts')
      .select(
        `
          id,
          author_id,
          title,
          content,
          category,
          tags,
          images,
          linked_event_id,
          is_pinned,
          is_locked,
          upvotes_count,
          created_at,
          author:profiles!posts_author_id_fkey(id, display_name, year_label, initials, avatar_color, avatar_url),
          linked_event:events(title),
          comments(
            id,
            author_id,
            parent_id,
            content,
            attachments,
            upvotes_count,
            created_at,
            author:profiles!comments_author_id_fkey(id, display_name, year_label, initials, avatar_color, avatar_url)
          )
        `
      )
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('events_with_counts')
      .select(
        'id, title, type, date_label, time_label, venue, registration_deadline_label, team_size_limit, total_spots, spots_left, description, tags, status'
      )
      .order('created_at', { ascending: true }),
    supabase.from('banned_words').select('word'),
  ]);

  return {
    rawPosts: (postsRes.data ?? []) as CachedPostRow[],
    rawEvents: (eventsRes.data ?? []) as CachedEventRow[],
    bannedWords: (wordsRes.data ?? []).map((w) => w.word),
  };
}
