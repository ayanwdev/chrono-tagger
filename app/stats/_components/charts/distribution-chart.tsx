"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatDuration } from "@/lib/format";
import type { DistributionSlice } from "../use-stats-data";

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

export function DistributionChart({
  data,
  label,
}: {
  data: DistributionSlice[];
  label: string;
}) {
  const totalSec = data.reduce((sum, item) => sum + item.durationSec, 0);

  if (data.length === 0 || totalSec === 0) {
    return (
      <div className="flex h-[250px] items-center justify-center border border-foreground/20 px-4 text-center text-xs text-foreground/60 uppercase">
        no counted time in this period.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={`${label} distribution for the last 30 days`}
        className="h-[250px] w-full min-w-0"
        style={{ fontFamily: "inherit" }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="durationSec"
              nameKey="name"
              innerRadius="60%"
              outerRadius="80%"
              paddingAngle={2}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map((item) => (
                <Cell key={item.name} fill={item.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle}
              itemStyle={{ color: "var(--foreground)" }}
              labelStyle={{ color: "var(--foreground)", marginBottom: 4 }}
              separator=""
              formatter={(value, name) => [
                `[${String(name).toUpperCase()}] ${formatDuration(Number(value))}`,
                "",
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
        {data.map((item) => {
          const percent = Math.round((item.durationSec / totalSec) * 100);

          return (
            <li
              key={item.name}
              className="flex min-w-0 items-center gap-2 text-xs uppercase"
              title={`${item.name} ${formatDuration(item.durationSec)}`}
            >
              <span
                aria-hidden="true"
                className="h-3 w-3 shrink-0 border border-foreground/40"
                style={{ backgroundColor: item.color }}
              />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <span className="shrink-0 text-foreground/60">{percent}%</span>
            </li>
          );
        })}
      </ul>

      <div className="sr-only">
        <table>
          <caption>{label} distribution over the last 30 days</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Duration</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item) => (
              <tr key={item.name}>
                <td>{item.name}</td>
                <td>{formatDuration(item.durationSec)}</td>
                <td>{Math.round((item.durationSec / totalSec) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
