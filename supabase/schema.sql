-- ============================================================================
-- Electrohub Supabase PostgreSQL Schema, RLS Policies, Triggers & Storage
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  display_name text NOT NULL,
  initials text NOT NULL,
  avatar_color text NOT NULL DEFAULT 'bg-[#2563EB] text-white',
  avatar_url text,
  roll_number text,
  year_label text NOT NULL DEFAULT '',
  primary_track text NOT NULL DEFAULT '',
  tracks text[] NOT NULL DEFAULT '{}'::text[],
  bio text NOT NULL DEFAULT '',
  github_url text NOT NULL DEFAULT '',
  linkedin_url text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin', 'head_admin')),
  preferences jsonb NOT NULL DEFAULT '{"theme":"light","soundEnabled":true,"hackathonAlerts":true,"weeklyDigest":true}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Events
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE,
  title text NOT NULL,
  type text NOT NULL CHECK (type IN ('Hackathon', 'Workshop')),
  scope text NOT NULL DEFAULT 'club' CHECK (scope IN ('club', 'other_college')),
  date_label text NOT NULL,
  starts_at timestamptz,
  time_label text NOT NULL,
  venue text NOT NULL,
  registration_deadline_label text NOT NULL,
  registration_deadline timestamptz,
  team_size_limit text NOT NULL DEFAULT '2–4 members',
  total_spots integer NOT NULL CHECK (total_spots > 0),
  description text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  registration_url text,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Closing Soon', 'Closed')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Posts (max 3 WebP/JPEG image URLs)
CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 180),
  content text NOT NULL CHECK (char_length(trim(content)) >= 1),
  category text NOT NULL CHECK (category IN ('Achievements', 'Need Help', 'Team / Hackathon', 'Join Group')),
  tags text[] NOT NULL DEFAULT '{}'::text[],
  images text[] NOT NULL DEFAULT '{}'::text[] CHECK (coalesce(array_length(images, 1), 0) <= 3),
  linked_event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  is_locked boolean NOT NULL DEFAULT false,
  upvotes_count integer NOT NULL DEFAULT 0,
  comments_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Comments
CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.comments(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) >= 1),
  attachments text[] NOT NULL DEFAULT '{}'::text[] CHECK (coalesce(array_length(attachments, 1), 0) <= 3),
  upvotes_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Post Upvotes
CREATE TABLE IF NOT EXISTS public.post_upvotes (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

-- 5b. Comment Upvotes
CREATE TABLE IF NOT EXISTS public.comment_upvotes (
  comment_id uuid NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

-- 6. Event Registrations
CREATE TABLE IF NOT EXISTS public.event_registrations (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);

-- 7. Friend Requests
CREATE TABLE IF NOT EXISTS public.friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sender_id <> receiver_id),
  UNIQUE (sender_id, receiver_id)
);

-- 8. Faculty Directory
CREATE TABLE IF NOT EXISTS public.faculty (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE,
  name text NOT NULL,
  title text NOT NULL,
  department text NOT NULL,
  initials text NOT NULL,
  avatar_color text NOT NULL DEFAULT 'bg-[#2563EB] text-white',
  primary_domains text[] NOT NULL DEFAULT '{}'::text[],
  expertise_tags text[] NOT NULL DEFAULT '{}'::text[],
  keywords text[] NOT NULL DEFAULT '{}'::text[],
  lab_location text NOT NULL,
  office_hours text NOT NULL,
  email text NOT NULL UNIQUE,
  equipment_available text[] NOT NULL DEFAULT '{}'::text[],
  bio text NOT NULL
);

-- 9. Moderation, Banned Words & Faculty Inquiries
CREATE TABLE IF NOT EXISTS public.user_moderations (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('restricted', 'banned')),
  duration_label text NOT NULL,
  expires_at timestamptz,
  reason text,
  issued_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.banned_words (
  word text PRIMARY KEY,
  added_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.faculty_inquiries (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  faculty_id uuid NOT NULL REFERENCES public.faculty(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, faculty_id)
);

CREATE TABLE IF NOT EXISTS public.post_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL,
  details text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, reporter_id)
);

CREATE TABLE IF NOT EXISTS public.feedback_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('bug', 'feedback')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 160),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 5 AND 2000),
  image_urls text[] NOT NULL DEFAULT '{}' CHECK (cardinality(image_urls) <= 3),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tech_domains (
  name text PRIMARY KEY CHECK (char_length(trim(name)) BETWEEN 2 AND 60),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- Indexes
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_posts_feed_order ON public.posts (is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_category_created ON public.posts (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author ON public.posts (author_id);
CREATE INDEX IF NOT EXISTS idx_comments_post_created ON public.comments (post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON public.comments (parent_id);
CREATE INDEX IF NOT EXISTS idx_post_upvotes_user ON public.post_upvotes (user_id);
CREATE INDEX IF NOT EXISTS idx_comment_upvotes_user ON public.comment_upvotes (user_id);
CREATE INDEX IF NOT EXISTS idx_event_registrations_user ON public.event_registrations (user_id);
CREATE INDEX IF NOT EXISTS idx_friend_requests_receiver ON public.friend_requests (receiver_id, status);
CREATE INDEX IF NOT EXISTS idx_faculty_domains_gin ON public.faculty USING GIN (primary_domains);
CREATE INDEX IF NOT EXISTS idx_faculty_keywords_gin ON public.faculty USING GIN (keywords);

-- ============================================================================
-- Security & Utility Functions
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = check_user_id AND role IN ('admin', 'head_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_head_admin(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = check_user_id AND role = 'head_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_user_moderated(check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_moderations
    WHERE user_id = check_user_id
      AND (expires_at IS NULL OR expires_at > now())
  );
$$;

CREATE OR REPLACE FUNCTION public.compute_initials(full_name text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  parts text[];
BEGIN
  parts := regexp_split_to_array(trim(coalesce(full_name, '')), '\s+');
  IF array_length(parts, 1) IS NULL OR parts[1] = '' THEN
    RETURN 'EH';
  ELSIF array_length(parts, 1) = 1 THEN
    RETURN upper(left(parts[1], 2));
  ELSE
    RETURN upper(left(parts[1], 1) || left(parts[array_length(parts, 1)], 1));
  END IF;
END;
$$;

-- ============================================================================
-- Triggers
-- ============================================================================

-- Auto-create profile row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_name text;
  roll text;
BEGIN
  IF lower(trim(coalesce(new.email, ''))) NOT LIKE '%@skcet.ac.in' THEN
    RAISE EXCEPTION 'Only @skcet.ac.in email addresses are permitted';
  END IF;

  raw_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, 'member@electrohub.edu'), '@', 1)
  );
  roll := upper(left(nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'roll_number', ''), '\s+', '', 'g'), ''), 10));

  INSERT INTO public.profiles (
    id,
    email,
    display_name,
    initials,
    roll_number,
    role
  )
  VALUES (
    new.id,
    new.email,
    raw_name,
    public.compute_initials(raw_name),
    roll,
    'member'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_moderations (
    user_id,
    status,
    duration_label,
    expires_at,
    reason
  )
  VALUES (
    new.id,
    'restricted',
    'Pending Admin Approval',
    NULL,
    'New member restricted by default until approved by an admin'
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Maintain updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Server-side enforcement: 5-minute member post cooldown, restricted words, and safe attachment URLs
CREATE OR REPLACE FUNCTION public.enforce_post_security()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  combined_text text;
  matched_word text;
  last_post_at timestamptz;
  img_url text;
BEGIN
  IF TG_OP = 'INSERT' AND NOT public.is_admin(NEW.author_id) THEN
    SELECT created_at INTO last_post_at
    FROM public.posts
    WHERE author_id = NEW.author_id
    ORDER BY created_at DESC
    LIMIT 1;

    IF last_post_at IS NOT NULL AND last_post_at > now() - interval '5 minutes' THEN
      RAISE EXCEPTION 'Members can only create one post every 5 minutes';
    END IF;
  END IF;

  combined_text := lower(
    coalesce(NEW.title, '') || ' ' ||
    coalesce(NEW.content, '') || ' ' ||
    array_to_string(coalesce(NEW.tags, '{}'::text[]), ' ')
  );
  SELECT bw.word INTO matched_word
  FROM public.banned_words bw
  WHERE trim(bw.word) <> ''
    AND strpos(combined_text, lower(trim(bw.word))) > 0
  LIMIT 1;

  IF matched_word IS NOT NULL THEN
    RAISE EXCEPTION 'Post contains a restricted word: %', matched_word;
  END IF;

  FOREACH img_url IN ARRAY coalesce(NEW.images, '{}'::text[]) LOOP
    IF img_url !~* '^https://' THEN
      RAISE EXCEPTION 'Invalid attachment URL scheme';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_posts_security ON public.posts;
CREATE TRIGGER trg_posts_security
  BEFORE INSERT OR UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_post_security();

CREATE OR REPLACE FUNCTION public.enforce_comment_security()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  matched_word text;
  att_url text;
BEGIN
  SELECT bw.word INTO matched_word
  FROM public.banned_words bw
  WHERE trim(bw.word) <> ''
    AND strpos(lower(coalesce(NEW.content, '')), lower(trim(bw.word))) > 0
  LIMIT 1;

  IF matched_word IS NOT NULL THEN
    RAISE EXCEPTION 'Comment contains a restricted word: %', matched_word;
  END IF;

  FOREACH att_url IN ARRAY coalesce(NEW.attachments, '{}'::text[]) LOOP
    IF att_url !~* '^https://' THEN
      RAISE EXCEPTION 'Invalid attachment URL scheme';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_comments_security ON public.comments;
CREATE TRIGGER trg_comments_security
  BEFORE INSERT OR UPDATE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_comment_security();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_posts_updated_at ON public.posts;
CREATE TRIGGER trg_posts_updated_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_friend_requests_updated_at ON public.friend_requests;
CREATE TRIGGER trg_friend_requests_updated_at
  BEFORE UPDATE ON public.friend_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Maintain upvotes_count and comments_count atomically
CREATE OR REPLACE FUNCTION public.sync_post_upvotes_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET upvotes_count = upvotes_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET upvotes_count = GREATEST(0, upvotes_count - 1) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_post_upvotes_count ON public.post_upvotes;
CREATE TRIGGER trg_post_upvotes_count
  AFTER INSERT OR DELETE ON public.post_upvotes
  FOR EACH ROW EXECUTE FUNCTION public.sync_post_upvotes_count();

CREATE OR REPLACE FUNCTION public.sync_post_comments_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET comments_count = GREATEST(0, comments_count - 1) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_post_comments_count ON public.comments;
CREATE TRIGGER trg_post_comments_count
  AFTER INSERT OR DELETE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.sync_post_comments_count();

CREATE OR REPLACE FUNCTION public.sync_comment_upvotes_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.comments SET upvotes_count = upvotes_count + 1 WHERE id = NEW.comment_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.comments SET upvotes_count = GREATEST(0, upvotes_count - 1) WHERE id = OLD.comment_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_comment_upvotes_count ON public.comment_upvotes;
CREATE TRIGGER trg_comment_upvotes_count
  AFTER INSERT OR DELETE ON public.comment_upvotes
  FOR EACH ROW EXECUTE FUNCTION public.sync_comment_upvotes_count();

-- ============================================================================
-- Views (Public Read Aggregates)
-- ============================================================================

-- Scoped count helpers so security_invoker views don't leak private event_registrations rows
CREATE OR REPLACE FUNCTION public.count_event_registrations(p_event_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer
  FROM public.event_registrations
  WHERE event_id = p_event_id;
$$;

CREATE OR REPLACE FUNCTION public.count_user_events(p_user_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer
  FROM public.event_registrations
  WHERE user_id = p_user_id;
$$;

REVOKE ALL ON FUNCTION public.count_event_registrations(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_event_registrations(uuid) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.count_user_events(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_user_events(uuid) TO anon, authenticated;

-- Exposes live registration counts and spots_left without leaking attendee user_ids
DROP VIEW IF EXISTS public.events_with_counts;
CREATE VIEW public.events_with_counts
WITH (security_invoker = true) AS
SELECT
  e.id,
  e.slug,
  e.title,
  e.type,
  e.scope,
  e.date_label,
  e.starts_at,
  e.time_label,
  e.venue,
  e.registration_deadline_label,
  e.registration_deadline,
  e.team_size_limit,
  e.total_spots,
  GREATEST(0, e.total_spots - public.count_event_registrations(e.id))::int AS spots_left,
  public.count_event_registrations(e.id)::int AS registered_count,
  e.description,
  e.tags,
  e.registration_url,
  e.status,
  e.created_by,
  e.created_at
FROM public.events e;

-- Dynamic Contributor Leaderboard matching SCORE_WEIGHTS (25*posts + 10*replies + 5*upvotes + 40*events)
CREATE OR REPLACE VIEW public.contributor_leaderboard
WITH (security_invoker = true) AS
SELECT
  p.id,
  p.display_name AS name,
  p.year_label AS role_label,
  p.initials,
  p.avatar_color,
  p.avatar_url,
  p.primary_track AS specialty,
  coalesce(pc.cnt, 0)::int AS posts_created,
  coalesce(cc.cnt, 0)::int AS helpful_answers,
  coalesce(uc.cnt, 0)::int AS upvotes_received,
  public.count_user_events(p.id)::int AS events_attended,
  (
    coalesce(pc.cnt, 0) * 25 +
    coalesce(cc.cnt, 0) * 10 +
    coalesce(uc.cnt, 0) * 5 +
    public.count_user_events(p.id) * 40
  )::int AS points
FROM public.profiles p
LEFT JOIN (SELECT author_id, count(*) AS cnt FROM public.posts GROUP BY author_id) pc ON pc.author_id = p.id
LEFT JOIN (SELECT author_id, count(*) AS cnt FROM public.comments GROUP BY author_id) cc ON cc.author_id = p.id
LEFT JOIN (
  SELECT po.author_id, count(*) AS cnt
  FROM public.post_upvotes pu
  JOIN public.posts po ON po.id = pu.post_id
  GROUP BY po.author_id
) uc ON uc.author_id = p.id
ORDER BY points DESC, p.created_at ASC;

-- Private profile RPC exposing email & preferences only to owner or admins
DROP VIEW IF EXISTS public.profile_private;
CREATE OR REPLACE FUNCTION public.get_profile_private()
RETURNS TABLE (id uuid, email text, preferences jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.email, p.preferences
  FROM public.profiles p
  WHERE p.id = auth.uid() OR public.is_admin();
$$;

REVOKE ALL ON FUNCTION public.get_profile_private() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_profile_private() TO authenticated;
GRANT SELECT ON public.events_with_counts TO anon, authenticated;
GRANT SELECT ON public.contributor_leaderboard TO anon, authenticated;

-- ============================================================================
-- Row-Level Security (RLS) Policies
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_upvotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_upvotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_moderations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banned_words ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tech_domains ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Table & View Grants for Supabase PostgREST (anon / authenticated)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;

REVOKE SELECT ON public.profiles FROM anon, authenticated;
GRANT SELECT (
  id,
  display_name,
  initials,
  avatar_color,
  avatar_url,
  roll_number,
  year_label,
  primary_track,
  tracks,
  bio,
  github_url,
  linkedin_url,
  role,
  created_at,
  updated_at
) ON public.profiles TO anon, authenticated;

GRANT SELECT ON
  public.posts,
  public.comments,
  public.post_upvotes,
  public.comment_upvotes,
  public.events,
  public.faculty,
  public.banned_words,
  public.tech_domains,
  public.events_with_counts,
  public.contributor_leaderboard
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.posts,
  public.comments,
  public.post_upvotes,
  public.comment_upvotes,
  public.events,
  public.event_registrations,
  public.friend_requests,
  public.faculty,
  public.user_moderations,
  public.banned_words,
  public.faculty_inquiries,
  public.post_reports,
  public.feedback_reports,
  public.tech_domains
TO authenticated;

GRANT INSERT ON public.feedback_reports TO anon, authenticated;

-- PROFILES
CREATE POLICY "profiles_public_select"
  ON public.profiles FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "profiles_self_insert"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id AND role = 'member');

CREATE POLICY "profiles_self_update_no_role_change"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY "profiles_admin_promote_member"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin() AND role = 'member')
  WITH CHECK (public.is_admin() AND role IN ('member', 'admin'));

CREATE POLICY "profiles_head_admin_update_all"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_head_admin())
  WITH CHECK (public.is_head_admin());

-- POSTS
CREATE POLICY "posts_public_select"
  ON public.posts FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "posts_member_insert"
  ON public.posts FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = author_id
    AND NOT public.is_user_moderated(auth.uid())
    AND ((is_pinned = false AND is_locked = false) OR public.is_admin())
  );

CREATE POLICY "posts_author_update_own"
  ON public.posts FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id AND NOT is_locked)
  WITH CHECK (
    auth.uid() = author_id
    AND NOT is_locked
    AND is_pinned = (SELECT p.is_pinned FROM public.posts p WHERE p.id = posts.id)
    AND is_locked = (SELECT p.is_locked FROM public.posts p WHERE p.id = posts.id)
  );

CREATE POLICY "posts_admin_update_any"
  ON public.posts FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "posts_author_or_admin_delete"
  ON public.posts FOR DELETE
  TO authenticated
  USING (auth.uid() = author_id OR public.is_admin());

-- COMMENTS
CREATE POLICY "comments_public_select"
  ON public.comments FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "comments_member_insert"
  ON public.comments FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = author_id
    AND NOT public.is_user_moderated(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.is_locked = false
    )
  );

CREATE POLICY "comments_author_update_own"
  ON public.comments FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id)
  WITH CHECK (auth.uid() = author_id);

CREATE POLICY "comments_author_or_admin_delete"
  ON public.comments FOR DELETE
  TO authenticated
  USING (auth.uid() = author_id OR public.is_admin());

-- POST UPVOTES
CREATE POLICY "post_upvotes_public_select"
  ON public.post_upvotes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "post_upvotes_member_insert"
  ON public.post_upvotes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND NOT public.is_user_moderated(auth.uid()));

CREATE POLICY "post_upvotes_member_delete"
  ON public.post_upvotes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- COMMENT UPVOTES
CREATE POLICY "comment_upvotes_public_select"
  ON public.comment_upvotes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "comment_upvotes_member_insert"
  ON public.comment_upvotes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND NOT public.is_user_moderated(auth.uid()));

CREATE POLICY "comment_upvotes_member_delete"
  ON public.comment_upvotes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- EVENTS
CREATE POLICY "events_public_select"
  ON public.events FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "events_admin_insert"
  ON public.events FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "events_admin_update"
  ON public.events FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "events_admin_delete"
  ON public.events FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- EVENT REGISTRATIONS
CREATE POLICY "event_registrations_select_own_or_admin"
  ON public.event_registrations FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "event_registrations_member_insert"
  ON public.event_registrations FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND NOT public.is_user_moderated(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id = event_id AND e.status <> 'Closed'
    )
  );

CREATE POLICY "event_registrations_member_or_admin_delete"
  ON public.event_registrations FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

-- FRIEND REQUESTS
CREATE POLICY "friend_requests_select_participants"
  ON public.friend_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

CREATE POLICY "friend_requests_member_insert"
  ON public.friend_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND status = 'pending'
    AND NOT public.is_user_moderated(auth.uid())
  );

CREATE POLICY "friend_requests_receiver_respond"
  ON public.friend_requests FOR UPDATE
  TO authenticated
  USING (auth.uid() = receiver_id)
  WITH CHECK (auth.uid() = receiver_id AND status IN ('accepted', 'declined'));

CREATE POLICY "friend_requests_participants_delete"
  ON public.friend_requests FOR DELETE
  TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

-- FACULTY
CREATE POLICY "faculty_public_select"
  ON public.faculty FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "faculty_admin_manage"
  ON public.faculty FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- USER MODERATIONS
CREATE POLICY "user_moderations_select_self_or_admin"
  ON public.user_moderations FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "user_moderations_admin_manage"
  ON public.user_moderations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- BANNED WORDS
CREATE POLICY "banned_words_public_select"
  ON public.banned_words FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "banned_words_admin_manage"
  ON public.banned_words FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- FACULTY INQUIRIES
CREATE POLICY "faculty_inquiries_own"
  ON public.faculty_inquiries FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND NOT public.is_user_moderated(auth.uid()));

-- POST REPORTS
CREATE POLICY "post_reports_select_own_or_admin"
  ON public.post_reports FOR SELECT
  TO authenticated
  USING (auth.uid() = reporter_id OR public.is_admin());

CREATE POLICY "post_reports_member_insert"
  ON public.post_reports FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = reporter_id
    AND NOT public.is_user_moderated(auth.uid())
  );

CREATE POLICY "post_reports_admin_delete"
  ON public.post_reports FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- Storage Bucket: post-images (post photos + avatars/ prefix, 500 KB WebP/JPEG)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'post-images',
  'post-images',
  true,
  5242880,
  ARRAY[
    'image/webp',
    'image/jpeg',
    'image/png',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read for feed, LightboxModal, and profile avatars
CREATE POLICY "post_images_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'post-images');

-- Authenticated upload:
--   1) Post photos: <uid>/<post_draft_uuid>/<filename> (max 3 per draft folder, non-moderated)
--   2) Profile avatars: avatars/<uid>/<filename>
CREATE POLICY "post_images_member_upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'post-images'
    AND (
      (
        (storage.foldername(name))[1] = 'avatars'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
      OR (
        (storage.foldername(name))[1] = 'feedback'
        AND (storage.foldername(name))[2] = auth.uid()::text
        AND (
          SELECT count(*)
          FROM storage.objects existing
          WHERE existing.bucket_id = 'post-images'
            AND (storage.foldername(existing.name))[1] = 'feedback'
            AND (storage.foldername(existing.name))[2] = auth.uid()::text
            AND (storage.foldername(existing.name))[3] = (storage.foldername(name))[3]
        ) < 3
        AND (
          SELECT coalesce(sum((existing.metadata->>'size')::bigint), 0)
          FROM storage.objects existing
          WHERE existing.bucket_id = 'post-images'
            AND (storage.foldername(existing.name))[1] = 'feedback'
            AND (storage.foldername(existing.name))[2] = auth.uid()::text
            AND (storage.foldername(existing.name))[3] = (storage.foldername(name))[3]
        ) <= 5242880
      )
      OR (
        (storage.foldername(name))[1] = auth.uid()::text
        AND NOT public.is_user_moderated(auth.uid())
        AND (
          SELECT count(*)
          FROM storage.objects existing
          WHERE existing.bucket_id = 'post-images'
            AND (storage.foldername(existing.name))[1] = auth.uid()::text
            AND (storage.foldername(existing.name))[2] = (storage.foldername(name))[2]
        ) < 3
        AND (
          SELECT coalesce(sum((existing.metadata->>'size')::bigint), 0)
          FROM storage.objects existing
          WHERE existing.bucket_id = 'post-images'
            AND (storage.foldername(existing.name))[1] = auth.uid()::text
            AND (storage.foldername(existing.name))[2] = (storage.foldername(name))[2]
        ) <= 5242880
      )
    )
  );

-- Allow authenticated users to upsert/overwrite their own avatar
CREATE POLICY "post_images_avatar_owner_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'post-images'
    AND (storage.foldername(name))[1] = 'avatars'
    AND (storage.foldername(name))[2] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'post-images'
    AND (storage.foldername(name))[1] = 'avatars'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

-- Owner or admin can delete uploaded post photos or avatars
CREATE POLICY "post_images_owner_or_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'post-images'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR (
        (storage.foldername(name))[1] = 'avatars'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
      OR (
        (storage.foldername(name))[1] = 'feedback'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
      OR public.is_admin()
    )
  );

-- FEEDBACK REPORTS (Bugs & User Feedback)
CREATE POLICY "feedback_reports_insert"
  ON public.feedback_reports FOR INSERT
  TO anon, authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

CREATE POLICY "feedback_reports_admin_select"
  ON public.feedback_reports FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "feedback_reports_admin_update"
  ON public.feedback_reports FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "feedback_reports_admin_delete"
  ON public.feedback_reports FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- TECH DOMAINS (Admin-managed Primary Technical Domains)
CREATE POLICY "tech_domains_public_select"
  ON public.tech_domains FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "tech_domains_admin_insert"
  ON public.tech_domains FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "tech_domains_admin_delete"
  ON public.tech_domains FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ADMIN AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.admin_audit_logs TO authenticated;

CREATE POLICY "admin_audit_logs_admin_select"
  ON public.admin_audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- HEAD ADMIN USER DELETION (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.head_admin_delete_user(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_head_admin() THEN
    RAISE EXCEPTION 'Only head admins can delete users';
  END IF;
  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Head admin cannot delete their own account';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = target_user_id AND role = 'head_admin'
  ) THEN
    RAISE EXCEPTION 'Cannot delete another head admin';
  END IF;
  INSERT INTO public.admin_audit_logs (actor_id, action, target_id)
  VALUES (auth.uid(), 'head_admin_delete_user', target_user_id::text);
  DELETE FROM auth.users WHERE id = target_user_id;
END;
$$;
