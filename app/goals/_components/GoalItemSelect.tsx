"use client";

import { MultiSelect, type MultiSelectOption } from "@/components/dropdown";
import { GOAL_LIMITS } from "@/lib/goal-utils";
import type {
  ItemLookupMap,
  ItemLookupStatus,
} from "@/lib/hooks/use-item-lookups";
import { lookupName } from "./utils";

type GoalItemSelectProps = {
  label: string;
  items: ItemLookupMap;
  status: ItemLookupStatus;
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
};

export const GoalItemSelect = ({
  label,
  items,
  status,
  value,
  onChange,
  disabled,
}: GoalItemSelectProps) => {
  const options: MultiSelectOption[] = Array.from(items, ([id, item]) => ({
    value: id,
    label: item.name,
  }));
  const known = new Set(options.map((option) => option.value));

  for (const id of value) {
    if (!known.has(id)) {
      options.push({ value: id, label: lookupName(items, status, id) });
    }
  }

  const atLimit = value.length >= GOAL_LIMITS.filterMax;

  return (
    <MultiSelect
      label={label}
      value={value}
      onChange={onChange}
      disabled={disabled}
      options={options.map((option) => ({
        ...option,
        disabled: !value.includes(option.value) && atLimit,
      }))}
    />
  );
};
