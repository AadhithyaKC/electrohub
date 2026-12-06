# Electrohub — ECE & Engineering Club Community

An engineering student collective for hardware builds, hackathon team formation, workshops, and faculty mentorship matching.

## Features

- **Community Feed (`/`)**: Share builds, ask for circuit/code help, recruit hackathon teammates, and join project groups with client-side WebP/JPEG image compression (up to 3 photos per post), upvotes, comments, and moderation tools.
- **Events & Hackathons (`/events`)**: Browse and register for club-hosted and external college workshops and hackathons, with direct registration links and admin publishing.
- **Faculty Finder (`/faculty-match`)**: Describe a technical problem or project stage to match with ECE faculty mentors by domain, lab equipment, and office hours, plus save/contact faculty.
- **Leaderboard (`/leaderboard`)**: Track top contributors with a ranked chart and metric filters.
- **Profiles & Settings (`/profile`, `/settings`)**: Customizable student profiles (year, department, bio, GitHub/LinkedIn, avatar upload), activity heatmap, saved faculty, and theme/sound preferences.
- **Admin Dashboard (`/admin`)**: Role-based moderation (`admin` and `head_admin`) for posts, events, member roles, restricted users, banned words, and user-submitted bug/feedback reports (with screenshot attachments).

## Tech Stack

- **Framework**: Next.js 16 (App Router, Partial Prerendering, `next/dynamic`)
- **Styling**: Tailwind CSS
- **Backend & Auth**: Supabase (`@supabase/ssr`, Postgres with RLS, Storage)
- **Hosting & Analytics**: Vercel + `@vercel/speed-insights`

## Local Development

### Prerequisites
- [Node.js 18+](https://nodejs.org/) (includes `npm`)
- A free [Supabase](https://supabase.com/) account and project
- [Git](https://git-scm.com/)

### Setup

1. **Clone the repository and install dependencies:**

   ```bash
   git clone https://github.com/AadhithyaKC/electrohub.git
   cd electrohub
   npm install
   ```

2. **Create `.env.local` in the project root** and add your Supabase keys (found in **Supabase Dashboard → Project Settings → API**):

   ```env
   NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

3. **Set up Supabase:**
   - Run `supabase/schema.sql` in the **Supabase SQL Editor** to create tables, views, storage buckets, and RLS policies.
   - Optionally run `supabase/seed.sql` for sample data.
   - Promote your account to `head_admin` via SQL Editor:
     ```sql
     UPDATE public.profiles
     SET role = 'head_admin'
     WHERE email = 'your-email@example.com';
     ```

4. **Start the dev server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Deployment

Deployed on **Vercel** with automatic production deployments from `main`. Ensure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are configured in Vercel Environment Variables and your production URL is added to **Supabase → Authentication → URL Configuration**.
