"use client";

import {
  ContentSelect,
  type ContentSelectProps,
} from "@/components/content/content-filter";

export type ContentSortProps = ContentSelectProps;

export const ContentSort = ({ label = "sort", ...props }: ContentSortProps) => (
  <ContentSelect label={label} {...props} />
);
