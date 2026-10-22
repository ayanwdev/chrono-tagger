"use client";

import { ContentBadge } from "@/components/content/content-badge";
import {
  isOverdue,
  wasCompletedLate,
  type Project,
} from "@/lib/managers/project";
import { formatDateInTimezone, relativeDays } from "@/lib/format";

type DeadlineLabelProps = {
  project: Project;
  timezone: string;
};

const DeadlineLabel = ({ project, timezone }: DeadlineLabelProps) => {
  const days = relativeDays(project.deadline, timezone);
  const overdue = isOverdue(project, timezone);
  const late = wasCompletedLate(project, timezone);

  let label = project.deadline;

  if (project.complete) {
    label = project.completedAt
      ? `DONE ${formatDateInTimezone(project.completedAt, timezone)}`
      : "DONE";
  } else if (days === 0) {
    label = "DUE TODAY";
  } else if (days !== null && days > 0) {
    label = `DUE IN ${days}D`;
  } else if (days !== null && days < 0) {
    label = `OVERDUE ${Math.abs(days)}D`;
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs uppercase">
      {overdue ? (
        <ContentBadge variant="inverted">{label}</ContentBadge>
      ) : (
        <span className="whitespace-nowrap">{label}</span>
      )}
      {late ? <ContentBadge variant="inverted">late</ContentBadge> : null}
      <span className="whitespace-nowrap text-foreground/50 normal-case">
        {project.deadline}
      </span>
    </div>
  );
};

export default DeadlineLabel;
