"use client";

import { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDuration } from "@/lib/format";
import type { DailyActivity } from "../use-stats-data";

const MOBILE_QUERY = "(max-width: 767px)";

const subscribe = (callback: () => void) => {
  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener("change", callback);

  return () => {
    media.removeEventListener("change", callback);
  };
};

const getSnapshot = () => window.matchMedia(MOBILE_QUERY).matches;
const getServerSnapshot = () => false;

const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const tooltipStyle = {
  backgroundColor: "var(--background)",
  borderColor: "var(--foreground)",
  borderRadius: 0,
  padding: "8px",
  color: "var(--foreground)",
  textTransform: "uppercase" as const,
  fontFamily: "inherit",
  fontSize: 12,
};

function formatShortDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);

  return Number.isNaN(date.getTime())
    ? value
    : shortDate.format(date).toUpperCase();
}

function formatDurationTick(value: number): string {
  if (value === 0) {
    return "0";
  }

  if (value < 60) {
    return `${Math.round(value)}S`;
  }

  if (value < 3_600) {
    const minutes = value / 60;

    return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)}M`;
  }

  const hours = value / 3_600;

  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}H`;
}

export function ActivityChart({ data }: { data: DailyActivity[] }) {
  const isMobile = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const totalSec = data.reduce((sum, day) => sum + day.durationSec, 0);

  return (
    <div className="flex flex-col gap-2">
      <div
        role="img"
        aria-label="Daily counted activity over the last 30 days"
        className="h-[300px] w-full min-w-0"
        style={{ fontFamily: "inherit" }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
          >
            <CartesianGrid
              stroke="var(--foreground)"
              strokeOpacity={0.15}
              vertical={false}
            />
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tickMargin={8}
              interval={isMobile ? 6 : 2}
              tickFormatter={formatShortDate}
              tick={{
                fill: "var(--foreground)",
                fontSize: 11,
                fontFamily: "inherit",
              }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={40}
              tickFormatter={formatDurationTick}
              tick={{
                fill: "var(--foreground)",
                fontSize: 11,
                fontFamily: "inherit",
              }}
            />
            <Tooltip
              cursor={{ fill: "var(--foreground)", fillOpacity: 0.08 }}
              contentStyle={tooltipStyle}
              itemStyle={{ color: "var(--foreground)" }}
              labelStyle={{ color: "var(--foreground)", marginBottom: 4 }}
              separator=" "
              formatter={(value) => [formatDuration(Number(value)), "TIME"]}
              labelFormatter={(label) => formatShortDate(String(label))}
            />
            <Bar
              dataKey="durationSec"
              name="TIME"
              fill="var(--foreground)"
              radius={0}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="sr-only">
        <p>Daily activity total: {formatDuration(totalSec)}.</p>
        <table>
          <caption>Daily counted activity over the last 30 days</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Duration</th>
            </tr>
          </thead>
          <tbody>
            {data.map((day) => (
              <tr key={day.date}>
                <td>{day.date}</td>
                <td>{formatDuration(day.durationSec)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
