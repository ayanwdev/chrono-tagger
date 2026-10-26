"use client";

import { useLayoutEffect, useRef, useState } from "react";

export type SelectionLineItem = {
  id: string;
  name: string;
  color?: string;
};

type Measurement = {
  available: number;
  itemWidths: number[];
  moreWidths: number[];
};

const ITEM_GAP = 6;

function ColorBox({ color }: { color?: string }) {
  return (
    <span
      aria-hidden="true"
      className="h-3 w-3 shrink-0 border border-foreground/40"
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}

function SelectionItem({
  item,
  trailingComma,
}: {
  item: SelectionLineItem;
  trailingComma: boolean;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1 text-foreground/90">
      <ColorBox color={item.color} />
      <span className="min-w-0 truncate">{item.name}</span>
      {trailingComma ? <span className="shrink-0">,</span> : null}
    </span>
  );
}

function TruncatedItems({
  items,
  count,
}: {
  items: SelectionLineItem[];
  count: number;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-foreground/60">
      {items.slice(items.length - count).map((item) => (
        <ColorBox key={item.id} color={item.color} />
      ))}
      <span className="shrink-0">{`+${count}`}</span>
    </span>
  );
}

function getVisibleCount({
  itemCount,
  available,
  itemWidths,
  moreWidths,
}: Measurement & { itemCount: number }): number {
  const fullWidth =
    itemWidths.reduce((total, width) => total + width, 0) +
    ITEM_GAP * Math.max(0, itemCount - 1);

  if (fullWidth <= available) {
    return itemCount;
  }

  for (let visible = itemCount - 1; visible >= 1; visible -= 1) {
    const hidden = itemCount - visible;
    const width =
      itemWidths.slice(0, visible).reduce((total, item) => total + item, 0) +
      ITEM_GAP * (visible - 1) +
      ITEM_GAP +
      (moreWidths[hidden - 1] ?? 0);

    if (width <= available) {
      return visible;
    }
  }

  return 1;
}

export function SelectionLine({
  label,
  items,
}: {
  label: string;
  items: SelectionLineItem[];
}) {
  const lineRef = useRef<HTMLSpanElement>(null);
  const prefixRef = useRef<HTMLSpanElement>(null);
  const suffixRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const moreRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const [visibleCount, setVisibleCount] = useState(items.length);
  const [measureVersion, setMeasureVersion] = useState(0);

  useLayoutEffect(() => {
    const line = lineRef.current;

    if (!line) {
      return;
    }

    const observer = new ResizeObserver(() => {
      setMeasureVersion((version) => version + 1);
    });

    observer.observe(line);

    if (typeof document !== "undefined" && document.fonts) {
      void document.fonts.ready.then(() => {
        setMeasureVersion((version) => version + 1);
      });
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    const line = lineRef.current;

    if (!line) {
      return;
    }

    const available = Math.max(
      0,
      line.clientWidth -
        (prefixRef.current?.offsetWidth ?? 0) -
        (suffixRef.current?.offsetWidth ?? 0),
    );

    const nextVisible = getVisibleCount({
      itemCount: items.length,
      available,
      itemWidths: items.map(
        (_, index) => itemRefs.current[index]?.offsetWidth ?? 0,
      ),
      moreWidths: items.map(
        (_, index) => moreRefs.current[index]?.offsetWidth ?? 0,
      ),
    });

    setVisibleCount((current) =>
      current === nextVisible ? current : nextVisible,
    );
  }, [items, measureVersion]);

  const hiddenCount = items.length - visibleCount;
  const title = `[${label}: ${items.map((item) => item.name).join(", ")}]`;

  return (
    <span
      ref={lineRef}
      className="relative flex w-full min-w-0 items-center justify-center overflow-hidden whitespace-nowrap"
      title={title}
    >
      <span ref={prefixRef} className="mr-2 shrink-0 text-foreground/60">
        {`[${label}`}
      </span>
      <span className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        {items.slice(0, visibleCount).map((item, index) => (
          <SelectionItem
            key={item.id}
            item={item}
            trailingComma={index < items.length - 1}
          />
        ))}
        {hiddenCount > 0 ? (
          <TruncatedItems items={items} count={hiddenCount} />
        ) : null}
      </span>
      <span ref={suffixRef} className="shrink-0 text-foreground/60">
        {"]"}
      </span>

      <span
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-0 left-0 flex w-max items-center gap-1.5 whitespace-nowrap"
      >
        {items.map((item, index) => (
          <span
            key={item.id}
            ref={(node) => {
              itemRefs.current[index] = node;
            }}
            className="flex shrink-0 items-center gap-1"
          >
            <ColorBox color={item.color} />
            <span>{item.name}</span>
            {index < items.length - 1 ? <span>,</span> : null}
          </span>
        ))}
        {items.map((item, index) => {
          const count = index + 1;

          return (
            <span
              key={`more-${count}`}
              ref={(node) => {
                moreRefs.current[index] = node;
              }}
              className="flex shrink-0 items-center gap-1"
            >
              {items.slice(items.length - count).map((hiddenItem) => (
                <ColorBox key={hiddenItem.id} color={hiddenItem.color} />
              ))}
              <span>{`+${count}`}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
