'use client';

import { BarChart3 } from 'lucide-react';
import ActivityTerrain from '@/components/ActivityTerrain';
import type { ActivityHeatmapDay } from '@/data/mockData';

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
  heatmapDays,
  weeklyVelocity,
  maxWeeklyTotal,
}: ProfileInsightsChartsProps) {
  const terrainData = heatmapDays.map((day) => day.count);
  const terrainEndDate = heatmapDays.at(-1)?.date;

  return (
    <section className="grid grid-cols-1 items-stretch gap-6 border-t border-white/[0.08] pt-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      {/* Interactive 3D/2D Activity Terrain */}
      <ActivityTerrain
        title="Activity Graph"
        data={terrainData}
        endDate={terrainEndDate}
      />

      {/* Weekly Velocity */}
      <div className="flex flex-col justify-between border-t border-white/[0.08] pt-6 pb-2 xl:border-t-0 xl:border-l xl:pt-2 xl:pl-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#3B82F6]" />
            <h2 className="text-sm font-semibold text-[#141517] dark:text-[#F7F8F8]">
              Weekly Velocity
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#6E7075] dark:text-[#B2B7C0]">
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
                <span className="font-mono text-[10px] tabular-nums text-[#6E7075] dark:text-[#B2B7C0]">
                  {total}
                </span>
                <div className="flex h-20 w-full items-end rounded bg-[#F4F3EF] p-0.5 dark:bg-[#17181B]">
                  <div
                    style={{ height: `${heightPct}%` }}
                    className="w-full rounded-[3px] bg-[#141517] transition-all dark:bg-[#E2E4E9]"
                    title={`${pt.posts} posts, ${pt.replies} replies`}
                  />
                </div>
                <span className="font-mono text-[9px] text-[#6E7075] dark:text-[#B2B7C0]">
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
