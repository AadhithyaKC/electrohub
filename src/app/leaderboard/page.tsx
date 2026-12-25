'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  BarChart3,
  Search,
} from 'lucide-react';
import { APPLE_SPRING, POPOVER_VARIANTS, TAP_FEEDBACK } from '@/lib/motion';
import { SCORE_WEIGHTS } from '@/data/mockData';
import type { LeaderboardContributor } from '@/lib/supabase/feed';
import { createClient } from '@/lib/supabase/client';

type MetricKey = 'points' | 'postsCreated' | 'helpfulAnswers' | 'upvotesReceived' | 'eventsAttended';

const METRIC_OPTIONS: { key: MetricKey; label: string }[] = [
  { key: 'points', label: 'Total Score' },
  { key: 'postsCreated', label: 'Posts' },
  { key: 'helpfulAnswers', label: 'Replies' },
  { key: 'upvotesReceived', label: 'Upvotes' },
  { key: 'eventsAttended', label: 'Events' },
];

const TOP_COUNT_OPTIONS = [5, 10, 15, 20] as const;

export default function LeaderboardPage() {
  const [contributors, setContributors] = useState<LeaderboardContributor[]>([]);
  const [loading, setLoading] = useState(true);
  const [topCount, setTopCount] = useState<number>(15);
  const [metric, setMetric] = useState<MetricKey>('points');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchLeaderboard = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('contributor_leaderboard')
        .select(
          'id, name, role_label, initials, avatar_color, avatar_url, specialty, posts_created, helpful_answers, upvotes_received, events_attended, points'
        )
        .gt('points', 0)
        .order('points', { ascending: false });

      if (!active) return;

      const mapped: LeaderboardContributor[] = (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role_label,
        initials: row.initials,
        avatarColor: row.avatar_color,
        avatarUrl: row.avatar_url ?? undefined,
        postsCreated: row.posts_created,
        helpfulAnswers: row.helpful_answers,
        upvotesReceived: row.upvotes_received,
        eventsAttended: row.events_attended,
        points: row.points,
        specialty: row.specialty,
      }));
      setContributors(mapped);
      setLoading(false);
    };

    void fetchLeaderboard();
    return () => {
      active = false;
    };
  }, []);

  const sortedByMetric = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...contributors]
      .filter((m) =>
        q
          ? m.name.toLowerCase().includes(q) ||
            m.specialty.toLowerCase().includes(q)
          : true
      )
      .sort((a, b) => b[metric] - a[metric] || b.points - a.points);
  }, [contributors, metric, searchQuery]);

  const chartMembers = useMemo(
    () => sortedByMetric.slice(0, topCount),
    [sortedByMetric, topCount]
  );

  const maxChartScore = useMemo(() => {
    if (chartMembers.length === 0) return 100;
    const maxVal = Math.max(...chartMembers.map((m) => m.points), 20);
    return Math.ceil(maxVal / 20) * 20;
  }, [chartMembers]);

  const yTicks = useMemo(() => {
    const step = Math.max(10, Math.round(maxChartScore / 5));
    return [5, 4, 3, 2, 1, 0].map((i) => Math.min(maxChartScore, i * step));
  }, [maxChartScore]);

  return (
    <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
      {/* Centered Header */}
      <div className="border-b border-black/[0.06] pb-6 text-center dark:border-white/[0.08]">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#141517] dark:text-[#FAF9F6]">
          Leaderboard
        </h1>

        <div
          className="mt-4 flex flex-wrap items-center justify-center gap-4"
          role="tablist"
          aria-label="Graph top member count"
        >
          <span className="text-xs text-[#52565E] dark:text-[#B2B7C0]">
            Graph Top
          </span>
          {TOP_COUNT_OPTIONS.map((count) => {
            const active = topCount === count;
            return (
              <motion.button
                key={count}
                type="button"
                role="tab"
                aria-selected={active}
                whileTap={TAP_FEEDBACK}
                onClick={() => {
                  setTopCount(count);
                }}
                className={`relative pb-1 font-mono text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-[#141517] dark:text-[#FAF9F6]'
                    : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
                }`}
              >
                {count}
                {active && (
                  <motion.span
                    layoutId="leaderboard-top-count-tab"
                    transition={APPLE_SPRING}
                    className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#141517] dark:bg-[#FAF9F6]"
                  />
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Linear-style Stacked Bar Chart */}
      <section className="mt-6 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#3B82F6]" />
            <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
              Contributions per Member
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[#EAB308]" />
              Events
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[#5E6AD2]" />
              Replies &amp; Upvotes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[#D1D5DB] dark:bg-[#E2E4E9]" />
              Posts
            </span>
          </div>
        </div>

        {loading ? (
          <div className="mt-5 h-64 animate-pulse rounded-lg bg-[#F4F3EF] dark:bg-[#17181B]" />
        ) : chartMembers.length > 0 ? (
          <div className="mt-6 overflow-x-auto pb-2">
            <div className="relative min-w-[520px] pr-12">
              {/* Dashed Horizontal Gridlines + Right Y-Axis */}
              <div className="relative h-60">
                {yTicks.map((tick, idx) => {
                  const topPct = (idx / (yTicks.length - 1)) * 100;
                  return (
                    <div
                      key={`${tick}-${idx}`}
                      style={{ top: `${topPct}%` }}
                      className="pointer-events-none absolute right-0 left-0 flex items-center"
                    >
                      <div className="w-full border-t border-dashed border-black/[0.06] dark:border-[#222326]" />
                      <span className="ml-2 w-8 text-right font-mono text-[10px] tabular-nums text-[#6E7075] dark:text-[#B2B7C0]">
                        {tick}
                      </span>
                    </div>
                  );
                })}

                {/* Stacked Bars */}
                <div className="relative z-10 flex h-full items-end gap-2 pr-10 pl-2">
                  {chartMembers.map((member) => {
                    const eventsPts =
                      member.eventsAttended * SCORE_WEIGHTS.event;
                    const engagementPts =
                      member.helpfulAnswers * SCORE_WEIGHTS.reply +
                      member.upvotesReceived * SCORE_WEIGHTS.upvote;
                    const total = Math.max(1, member.points);
                    const totalPct = Math.min(
                      100,
                      Math.max(4, Math.round((total / maxChartScore) * 100))
                    );

                    const eventsPct = Math.round((eventsPts / total) * 100);
                    const engagementPct = Math.round(
                      (engagementPts / total) * 100
                    );
                    const postsPct = Math.max(
                      0,
                      100 - eventsPct - engagementPct
                    );

                    return (
                      <div
                        key={member.id}
                        className="group relative flex h-full flex-1 flex-col items-center justify-end"
                        onMouseEnter={() => setHoveredMemberId(member.id)}
                        onMouseLeave={() => setHoveredMemberId(null)}
                      >
                        <div
                          style={{ height: `${totalPct}%` }}
                          className="flex w-2.5 sm:w-3 flex-col-reverse overflow-hidden rounded-t-[3px] transition-opacity group-hover:opacity-90"
                        >
                          {eventsPct > 0 && (
                            <div
                              style={{ height: `${eventsPct}%` }}
                              className="w-full bg-[#EAB308]"
                            />
                          )}
                          {engagementPct > 0 && (
                            <div
                              style={{ height: `${engagementPct}%` }}
                              className="w-full bg-[#5E6AD2]"
                            />
                          )}
                          {postsPct > 0 && (
                            <div
                              style={{ height: `${postsPct}%` }}
                              className="w-full bg-[#D1D5DB] dark:bg-[#E2E4E9]"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* X-Axis Avatars with Hover Preview Card */}
              <div className="mt-3 flex items-center gap-2 pr-10 pl-2">
                {chartMembers.map((member) => {
                  const isHovered = hoveredMemberId === member.id;
                  return (
                    <div
                      key={member.id}
                      className="relative flex flex-1 justify-center"
                      onMouseEnter={() => setHoveredMemberId(member.id)}
                      onMouseLeave={() => setHoveredMemberId(null)}
                    >
                      <Link
                        href={`/profile?id=${member.id}`}
                        aria-label={`View ${member.name}'s profile`}
                        className="block rounded-full transition-transform hover:scale-115 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                      >
                        {member.avatarUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            className="h-6 w-6 rounded-full border border-black/[0.06] object-cover dark:border-[#222326]"
                          />
                        ) : (
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-semibold ring-1 ring-black/10 dark:ring-white/10 ${member.avatarColor}`}
                          >
                            {member.initials}
                          </span>
                        )}
                      </Link>

                      <AnimatePresence>
                        {isHovered && (
                          <motion.div
                            key={`hover-${member.id}`}
                            variants={POPOVER_VARIANTS}
                            initial="initial"
                            animate="animate"
                            exit="exit"
                            className="absolute bottom-9 left-1/2 z-30 w-56 origin-bottom -translate-x-1/2 rounded-xl border border-black/[0.06] bg-[#FFFFFF]/95 p-3 shadow-lg backdrop-blur-xl dark:border-[#222326] dark:bg-[#101113]/95"
                          >
                          <div className="flex items-center gap-2.5">
                            {member.avatarUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={member.avatarUrl}
                                alt={member.name}
                                className="h-8 w-8 shrink-0 rounded-md border border-black/[0.06] object-cover dark:border-[#222326]"
                              />
                            ) : (
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-semibold ${member.avatarColor}`}
                              >
                                {member.initials}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#141517] dark:text-[#F7F8F8]">
                                {member.name}
                              </p>
                              <p className="truncate text-[10px] text-[#6E7075] dark:text-[#B2B7C0]">
                                {member.role}
                              </p>
                            </div>
                          </div>

                          <div className="mt-2.5 grid grid-cols-2 gap-1.5 font-mono text-[10px] text-[#6E7075] dark:text-[#B2B7C0]">
                            <span>Posts: {member.postsCreated}</span>
                            <span>Replies: {member.helpfulAnswers}</span>
                            <span>Upvotes: {member.upvotesReceived}</span>
                            <span>Events: {member.eventsAttended}</span>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between border-t border-black/[0.06] pt-2 text-[11px] dark:border-[#222326]">
                            <span className="font-mono font-semibold text-[#141517] dark:text-[#F7F8F8]">
                              {member.points} pts
                            </span>
                            <Link
                              href={`/profile?id=${member.id}`}
                              className="inline-flex items-center gap-0.5 font-medium text-[#3B82F6] hover:underline"
                            >
                              <span>View Account</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <p className="py-10 text-center text-xs text-[#6E7075] dark:text-[#B2B7C0]">
            No members have recorded contributions yet.
          </p>
        )}
      </section>

      {/* Filterable Leaderboard Table */}
      <section className="mt-6 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-5"
            role="tablist"
            aria-label="Sort leaderboard by metric"
          >
            {METRIC_OPTIONS.map((opt) => {
              const active = metric === opt.key;
              return (
                <motion.button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  whileTap={TAP_FEEDBACK}
                  onClick={() => {
                    setMetric(opt.key);
                  }}
                  className={`relative pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-[#141517] dark:text-[#FAF9F6]'
                      : 'text-[#52565E] hover:text-[#141517] dark:text-[#B2B7C0] dark:hover:text-[#FAF9F6]'
                  }`}
                >
                  {opt.label}
                  {active && (
                    <motion.span
                      layoutId="leaderboard-metric-tab"
                      transition={APPLE_SPRING}
                      className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#141517] dark:bg-[#FAF9F6]"
                    />
                  )}
                </motion.button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6E7075] dark:text-[#B2B7C0]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by name or track..."
              className="w-full rounded-md border border-black/[0.06] bg-[#FFFFFF] py-1.5 pr-3 pl-8 text-xs text-[#141517] placeholder-[#6E7075] focus:border-[#3B82F6] focus:outline-none dark:border-[#222326] dark:bg-[#08090A] dark:text-[#F7F8F8]"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-black/[0.06] text-[11px] font-medium uppercase tracking-wider text-[#6E7075] dark:border-[#222326] dark:text-[#B2B7C0]">
                <th className="py-2.5 pr-3">Rank</th>
                <th className="py-2.5 pr-3">Member</th>
                <th className="py-2.5 px-3 text-right">Posts</th>
                <th className="py-2.5 px-3 text-right">Replies</th>
                <th className="py-2.5 px-3 text-right">Upvotes</th>
                <th className="py-2.5 px-3 text-right">Events</th>
                <th className="py-2.5 pl-3 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E4DD]/70 dark:divide-[#222326]/70">
              {sortedByMetric.length > 0 ? (
                sortedByMetric.map((member, idx) => (
                  <tr
                    key={member.id}
                    className="transition-colors hover:bg-[#F4F3EF]/60 dark:hover:bg-[#17181B]/60"
                  >
                    <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums text-[#6E7075] dark:text-[#B2B7C0]">
                      #{idx + 1}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Link
                        href={`/profile?id=${member.id}`}
                        className="group inline-flex items-center gap-2.5"
                      >
                        {member.avatarUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            className="h-7 w-7 shrink-0 rounded-md border border-black/[0.06] object-cover dark:border-[#222326]"
                          />
                        ) : (
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold ${member.avatarColor}`}
                          >
                            {member.initials}
                          </span>
                        )}
                        <div>
                          <p className="font-semibold text-[#141517] group-hover:text-[#3B82F6] dark:text-[#F7F8F8]">
                            {member.name}
                          </p>
                          <p className="text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
                            {member.specialty}
                          </p>
                        </div>
                      </Link>
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                        metric === 'postsCreated'
                          ? 'font-semibold text-[#3B82F6]'
                          : 'text-[#6E7075] dark:text-[#B2B7C0]'
                      }`}
                    >
                      {member.postsCreated}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                        metric === 'helpfulAnswers'
                          ? 'font-semibold text-[#3B82F6]'
                          : 'text-[#6E7075] dark:text-[#B2B7C0]'
                      }`}
                    >
                      {member.helpfulAnswers}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                        metric === 'upvotesReceived'
                          ? 'font-semibold text-[#3B82F6]'
                          : 'text-[#6E7075] dark:text-[#B2B7C0]'
                      }`}
                    >
                      {member.upvotesReceived}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                        metric === 'eventsAttended'
                          ? 'font-semibold text-[#3B82F6]'
                          : 'text-[#6E7075] dark:text-[#B2B7C0]'
                      }`}
                    >
                      {member.eventsAttended}
                    </td>
                    <td
                      className={`py-2.5 pl-3 text-right font-mono tabular-nums ${
                        metric === 'points'
                          ? 'font-semibold text-[#141517] dark:text-[#F7F8F8]'
                          : 'text-[#6E7075] dark:text-[#B2B7C0]'
                      }`}
                    >
                      {member.points}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-xs text-[#6E7075] dark:text-[#B2B7C0]"
                  >
                    No contributors match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
