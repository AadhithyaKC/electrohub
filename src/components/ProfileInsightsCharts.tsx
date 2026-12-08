'use client';

import { BarChart3, CalendarDays } from 'lucide-react';
import type { ActivityHeatmapDay } from '@/data/mockData';

const HEATMAP_LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[#F4F3EF] border-[#E6E4DD] dark:bg-[#17181B] dark:border-[#222326]',
  1: 'bg-[#DBEAFE] border-[#BFDBFE] dark:bg-[#1E3A8A]/45 dark:border-[#1E40AF]/60',
  2: 'bg-[#93C5FD] border-[#60A5FA] dark:bg-[#2563EB]/60 dark:border-[#3B82F6]/70',
  3: 'bg-[#3B82F6] border-[#2563EB] dark:bg-[#3B82F6]/85 dark:border-[#60A5FA]/80',
  4: 'bg-[#1D4ED8] border-[#1E40AF] dark:bg-[#60A5FA] dark:border-[#93C5FD]',
};

interface WeeklyVelocityPoint {
  label: string;
  posts: number;
  replies: number;
}

interface ProfileInsightsChartsProps {
  totalHeatmapActions: number;
  heatmapDays: ActivityHeatmapDay[];
  weeklyVelocity: WeeklyVelocityPoint[];
  maxWeeklyTotal: number;
}

export default function ProfileInsightsCharts({
  totalHeatmapActions,
  heatmapDays,
  weeklyVelocity,
  maxWeeklyTotal,
}: ProfileInsightsChartsProps) {
  return (
    <section className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[auto_minmax(0,1fr)]">
      {/* Compact Activity Graph */}
      <div className="liquid-glass-legacy flex flex-col justify-between rounded-xl border p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#3B82F6]" />
            <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
              Activity Graph
            </h2>
          </div>
          <span className="rounded bg-[#F4F3EF] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#6E7075] dark:bg-[#17181B] dark:text-[#8A8F98]">
            {totalHeatmapActions} / 16w
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <div className="inline-flex items-start gap-2">
            <div className="grid grid-rows-7 gap-1 pt-0.5 font-mono text-[10px] leading-[14px] text-[#6E7075] dark:text-[#8A8F98]">
              <span className="h-3.5" />
              <span className="h-3.5">Mon</span>
              <span className="h-3.5" />
              <span className="h-3.5">Wed</span>
              <span className="h-3.5" />
              <span className="h-3.5">Fri</span>
              <span className="h-3.5" />
            </div>

            <div className="grid grid-flow-col grid-rows-7 gap-1">
              {heatmapDays.map((day) => (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.count} actions`}
                  className={`h-3.5 w-3.5 rounded-[3px] border transition-transform hover:scale-125 ${HEATMAP_LEVEL_CLASSES[day.level]}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-end gap-3 font-mono text-[10px] text-[#6E7075] dark:text-[#8A8F98]">
          <div className="flex items-center gap-1">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={`h-2.5 w-2.5 rounded-[2px] border ${HEATMAP_LEVEL_CLASSES[lvl]}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>

      {/* Weekly Velocity */}
      <div className="liquid-glass-legacy flex flex-col justify-between rounded-xl border p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#3B82F6]" />
            <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
              Weekly Velocity
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#6E7075] dark:text-[#8A8F98]">
            posts + replies
          </span>
        </div>

        <div className="mt-4 flex h-32 items-end gap-2">
          {weeklyVelocity.map((pt, idx) => {
            const total = pt.posts + pt.replies;
            const heightPct =
              total === 0
                ? 4
                : Math.max(12, Math.round((total / maxWeeklyTotal) * 100));
            return (
              <div
                key={`${pt.label}-${idx}`}
                className="flex flex-1 flex-col items-center gap-1.5"
              >
                <span className="font-mono text-[10px] tabular-nums text-[#6E7075] dark:text-[#8A8F98]">
                  {total}
                </span>
                <div className="flex h-20 w-full items-end rounded bg-[#F4F3EF] p-0.5 dark:bg-[#17181B]">
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="w-full rounded-[3px] bg-[#141517] transition-all dark:bg-[#E2E4E9]"
                    title={`${pt.posts} posts, ${pt.replies} replies`}
                  />
                </div>
                <span className="font-mono text-[9px] text-[#6E7075] dark:text-[#8A8F98]">
                  W{idx + 1}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
