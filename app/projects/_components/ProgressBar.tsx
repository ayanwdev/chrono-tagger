"use client";

import { ContentBadge } from "@/components/content/content-badge";
import { projectProgress, type Project } from "@/lib/managers/project";
import { formatDuration } from "@/lib/format";

type ProgressBarProps = {
  project: Project;
};

const ProgressBar = ({ project }: ProgressBarProps) => {
  const { percent, remainingSec, overBudget } = projectProgress(project);

  if (percent === null || project.estimateSec === undefined) {
    return (
      <p className="text-xs text-foreground/60 uppercase">
        {formatDuration(project.spentSec)} spent
      </p>
    );
  }

  const spent = formatDuration(project.spentSec);
  const estimate = formatDuration(project.estimateSec);
  const percentLabel = `${Math.round(percent)}%`;
  const overBy = formatDuration(Math.abs(remainingSec ?? 0));
  const progressLabel = overBudget
    ? `over by ${overBy}`
    : `${spent} / ${estimate}`;
  const ariaValue = Math.min(100, Math.max(0, Math.round(percent)));

  return (
    <div className="flex flex-col gap-1">
      <div
        role="progressbar"
        aria-label={`${spent} spent of ${estimate}${overBudget ? `, over by ${overBy}` : ""}`}
        aria-valuenow={ariaValue}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={`${percentLabel}, ${progressLabel}`}
        className="h-1.5 w-full border border-foreground/30 bg-transparent"
      >
        <div
          className="h-full bg-foreground"
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground/60 uppercase">
        <span className="whitespace-nowrap">{progressLabel}</span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          {overBudget ? (
            <ContentBadge variant="inverted">over</ContentBadge>
          ) : null}
          <span>{percentLabel}</span>
        </span>
      </div>
    </div>
  );
};

export default ProgressBar;
