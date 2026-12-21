'use client';

import ActivityTerrain from '@/components/ActivityTerrain';
import WeeklyVelocityChart, {
  type WeeklyVelocityPoint,
} from '@/components/WeeklyVelocityChart';
import type { ActivityHeatmapDay } from '@/data/mockData';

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
    <section className="grid grid-cols-1 items-stretch gap-6 border-t border-[#E6E4DD] pt-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] dark:border-white/[0.08]">
      {/* Interactive 3D/2D Activity Terrain */}
      <ActivityTerrain
        title="Activity Graph"
        data={terrainData}
        endDate={terrainEndDate}
      />

      {/* Interactive 3D/2D Weekly Velocity */}
      <WeeklyVelocityChart
        data={weeklyVelocity}
        maxWeeklyTotal={maxWeeklyTotal}
      />
    </section>
  );
}
