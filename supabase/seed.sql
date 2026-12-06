-- ============================================================================
-- Electrohub Seed Script (supabase/seed.sql)
-- Safe for hosted Supabase Dashboard SQL Editor:
--   - Seeds banned_words, faculty, and events unconditionally.
--   - Wraps starter posts/comments in WHERE EXISTS (SELECT 1 FROM public.profiles ...)
--     so running on Supabase Cloud never errors on auth.users permissions.
-- ============================================================================

-- 1. Banned Words
INSERT INTO public.banned_words (word) VALUES
  ('spam'),
  ('scam'),
  ('homework-for-hire')
ON CONFLICT (word) DO NOTHING;

-- 2. Starter Posts & Comments (only inserted when at least one profile exists)
WITH seed_author AS (
  SELECT id FROM public.profiles ORDER BY (role = 'admin') DESC, created_at ASC LIMIT 1
),
inserted_post AS (
  INSERT INTO public.posts (
    author_id, title, content, category, tags, linked_event_id, is_pinned
  )
  SELECT
    seed_author.id,
    'First rev of our 4-layer STM32H7 flight controller passed smoke test & IMU DMA!',
    'Verified 3.3V and 5V rails under 1.5A bench load with clean SPI DMA transfers from the ICM-42688-P at 8 kHz. Happy to share the KiCad stackup and snubber notes for teams prepping for ElectroHack.',
    'Achievements',
    ARRAY['STM32H7', 'KiCad', '4-Layer PCB', 'SPI DMA'],
    (SELECT id FROM public.events WHERE slug = 'evt-electrohack-2026' LIMIT 1),
    true
  FROM seed_author
  WHERE EXISTS (SELECT 1 FROM public.profiles)
    AND NOT EXISTS (
      SELECT 1 FROM public.posts
      WHERE title = 'First rev of our 4-layer STM32H7 flight controller passed smoke test & IMU DMA!'
    )
  RETURNING id
)
INSERT INTO public.comments (post_id, author_id, content)
SELECT
  inserted_post.id,
  coalesce(
    (SELECT id FROM public.profiles WHERE id <> (SELECT id FROM seed_author) LIMIT 1),
    (SELECT id FROM seed_author)
  ),
  'Clean bring-up! Did you place stitching vias along the SPI clock return path?'
FROM inserted_post
WHERE EXISTS (SELECT 1 FROM public.profiles);
