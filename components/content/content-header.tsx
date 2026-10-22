"use client";

import {
  ContentCount,
  type ContentCountProps,
} from "@/components/content/content-count";
import {
  ContentFilter,
  type ContentFilterProps,
} from "@/components/content/content-filter";
import { ContentNewButton } from "@/components/content/content-new-button";
import {
  ContentSearch,
  type ContentSearchProps,
} from "@/components/content/content-search";
import {
  ContentSort,
  type ContentSortProps,
} from "@/components/content/content-sort";

type ContentHeaderProps = {
  onNew: () => void;
  newLabel?: string;
  count: ContentCountProps;
  search: ContentSearchProps;
  filter?: ContentFilterProps;
  sort?: ContentSortProps;
};

export const ContentHeader = ({
  onNew,
  newLabel,
  count,
  search,
  filter,
  sort,
}: ContentHeaderProps) => {
  return (
    <div className="flex flex-col gap-2 border border-foreground/20 p-2 md:flex-row md:items-center md:gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <ContentNewButton label={newLabel} onClick={onNew} />
        <ContentCount {...count} />
      </div>

      <div className="min-w-0 md:flex-1">
        <ContentSearch {...search} />
      </div>

      {filter || sort ? (
        <div
          className={
            filter && sort
              ? "grid grid-cols-2 gap-2 md:flex md:items-center"
              : "grid grid-cols-1 gap-2 md:flex md:items-center"
          }
        >
          {filter ? <ContentFilter {...filter} /> : null}
          {sort ? <ContentSort {...sort} /> : null}
        </div>
      ) : null}
    </div>
  );
};
