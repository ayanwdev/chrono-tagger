"use client";

import {
  Dialog,
  DialogPanel,
  DialogTitle,
  Tab,
  TabGroup,
  TabList,
  TabPanel,
  TabPanels,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import { cn } from "cn";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useAuth } from "@/components/auth-provider";
import { KeybindScope } from "@/components/keybinds/scope";
import { useKeybind } from "@/components/keybinds/use-keybind";
import Shortcut from "@/components/shortcut";
import {
  EmptyText,
  ErrorBanner,
  LoadingText,
  focusRing,
} from "@/components/ui";
import { TIMER_LIMITS, type TimerSelection } from "@/lib/managers/timer";
import { usePanelData, useProfileTimezone } from "./panel-data";
import { PanelRow } from "./panel-row";

export const PANEL_LIMITS = TIMER_LIMITS;

export type PanelSelection = TimerSelection;

export type PanelProps = {
  open: boolean;
  onClose: () => void;
  value: PanelSelection;
  onChange: (next: PanelSelection) => void;
};

const TABS = [
  { key: "tags", label: "TAGS", keybind: "panel.tab-tags" },
  { key: "books", label: "BOOKS", keybind: "panel.tab-books" },
  { key: "projects", label: "PROJECTS", keybind: "panel.tab-projects" },
] as const;

type PanelKeybindsProps = {
  selectTab: (index: number) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
};

const PanelKeybinds = ({ selectTab, searchInputRef }: PanelKeybindsProps) => {
  useKeybind("panel.tab-tags", () => selectTab(0));
  useKeybind("panel.tab-books", () => selectTab(1));
  useKeybind("panel.tab-projects", () => selectTab(2));
  useKeybind("panel.search", () => searchInputRef.current?.focus());

  return null;
};

type PanelListProps<T> = {
  items: T[];
  total: number;
  loading: boolean;
  error: string | null;
  query: string;
  emptyMessage: string;
  onRetry: () => void;
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
};

function orderWithSelectedFirst<T extends { id: string }>(
  items: T[],
  selectedIds: string[],
): T[] {
  if (selectedIds.length === 0) {
    return items;
  }

  const selected = new Set(selectedIds);
  const selectedItems: T[] = [];
  const rest: T[] = [];

  for (const item of items) {
    if (selected.has(item.id)) {
      selectedItems.push(item);
    } else {
      rest.push(item);
    }
  }

  return [...selectedItems, ...rest];
}

function PanelList<T>({
  items,
  total,
  loading,
  error,
  query,
  emptyMessage,
  onRetry,
  getKey,
  renderItem,
}: PanelListProps<T>) {
  if (error) {
    return (
      <div className="p-2">
        <ErrorBanner message={error} onRetry={onRetry} />
      </div>
    );
  }

  if (loading) {
    return <LoadingText />;
  }

  if (total === 0) {
    return <EmptyText>{emptyMessage}</EmptyText>;
  }

  if (items.length === 0) {
    return (
      <p className="p-4 text-sm text-foreground/60 uppercase">
        NO MATCHES FOR &quot;{query}&quot;
      </p>
    );
  }

  return (
    <ul className="divide-y divide-foreground/20">
      {items.map((item) => (
        <li key={getKey(item)}>{renderItem(item)}</li>
      ))}
    </ul>
  );
}

export function Panel({ open, onClose, value, onChange }: PanelProps) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const {
    timezone,
    loading: profileLoading,
    error: profileError,
    reload: reloadProfile,
  } = useProfileTimezone(uid, open);

  const data = usePanelData(uid, timezone, open);
  const { markLoading } = data;

  const closePanel = useCallback(() => {
    markLoading();
    onClose();
  }, [markLoading, onClose]);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabRefs = useRef<Array<HTMLElement | null>>([]);
  const pendingFocusRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const target = pendingFocusRef.current;
    pendingFocusRef.current = null;

    if (!target) {
      return;
    }

    const active = document.activeElement;

    if (target.isConnected && (active === null || active === document.body)) {
      target.focus({ preventScroll: true });
    }
  });

  const selectTab = useCallback((index: number) => {
    setSelectedIndex(index);
    setSearch("");
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    const timer = window.setTimeout(() => {
      tabRefs.current[selectedIndex]?.focus();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open, selectedIndex]);

  const categoryById = useMemo(
    () =>
      new Map(
        (data.categories ?? []).map((category) => [category.id, category]),
      ),
    [data.categories],
  );

  const query = search.trim().toLocaleLowerCase();

  const visibleTags = useMemo(() => {
    const tags = data.tags ?? [];

    if (!query) {
      return tags;
    }

    return tags.filter((tag) => {
      const category = tag.categoryId
        ? categoryById.get(tag.categoryId)
        : undefined;

      return (
        tag.name.toLocaleLowerCase().includes(query) ||
        (category?.name.toLocaleLowerCase().includes(query) ?? false)
      );
    });
  }, [data.tags, categoryById, query]);

  const visibleBooks = useMemo(() => {
    const books = data.books ?? [];

    if (!query) {
      return books;
    }

    return books.filter(
      (book) =>
        book.name.toLocaleLowerCase().includes(query) ||
        book.authors.some((author) =>
          author.toLocaleLowerCase().includes(query),
        ),
    );
  }, [data.books, query]);

  const visibleProjects = useMemo(() => {
    const projects = data.projects ?? [];

    if (!query) {
      return projects;
    }

    return projects.filter((project) =>
      project.name.toLocaleLowerCase().includes(query),
    );
  }, [data.projects, query]);

  const orderedTags = useMemo(
    () => orderWithSelectedFirst(visibleTags, value.tagIds),
    [visibleTags, value.tagIds],
  );

  const orderedBooks = useMemo(
    () => orderWithSelectedFirst(visibleBooks, value.bookIds),
    [visibleBooks, value.bookIds],
  );

  const orderedProjects = useMemo(
    () => orderWithSelectedFirst(visibleProjects, value.projectIds),
    [visibleProjects, value.projectIds],
  );

  const tagIdSet = useMemo(
    () => new Set((data.tags ?? []).map((tag) => tag.id)),
    [data.tags],
  );
  const bookIdSet = useMemo(
    () => new Set((data.books ?? []).map((book) => book.id)),
    [data.books],
  );
  const projectIdSet = useMemo(
    () => new Set((data.projects ?? []).map((project) => project.id)),
    [data.projects],
  );

  const tagCount = value.tagIds.filter((id) => tagIdSet.has(id)).length;
  const bookCount = value.bookIds.filter((id) => bookIdSet.has(id)).length;
  const projectCount = value.projectIds.filter((id) =>
    projectIdSet.has(id),
  ).length;

  const tagsAtLimit = tagCount >= PANEL_LIMITS.tags;
  const booksAtLimit = bookCount >= PANEL_LIMITS.books;
  const projectsAtLimit = projectCount >= PANEL_LIMITS.projects;

  const activeAtLimit =
    selectedIndex === 0
      ? tagsAtLimit
      : selectedIndex === 1
        ? booksAtLimit
        : projectsAtLimit;

  const rememberToggleFocus = () => {
    const active = document.activeElement;

    pendingFocusRef.current =
      active instanceof HTMLElement &&
      active.getAttribute("role") === "checkbox"
        ? active
        : null;
  };

  const toggleId = <K extends keyof PanelSelection>(
    field: K,
    id: string,
    limit: number,
    availableIds: Set<string>,
  ) => {
    const current = value[field];

    if (current.includes(id)) {
      rememberToggleFocus();
      onChange({ ...value, [field]: current.filter((item) => item !== id) });
      return;
    }

    const count = current.filter((item) => availableIds.has(item)).length;

    if (count >= limit) {
      return;
    }

    rememberToggleFocus();
    onChange({ ...value, [field]: [...current, id] });
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape") {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (search.length > 0) {
      setSearch("");
    } else {
      closePanel();
    }
  };

  const projectsError =
    timezone === null ? profileError : (data.errors.projects ?? null);
  const projectsLoading =
    data.loading ||
    data.projects === null ||
    (timezone === null && profileLoading);

  return (
    <Transition show={open} as={Fragment}>
      <Dialog onClose={closePanel} className="relative z-50">
        <TransitionChild
          as={Fragment}
          enter="duration-150 ease-out"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="duration-100 ease-in"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black/70" aria-hidden="true" />
        </TransitionChild>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-start justify-center px-3 pt-[8dvh] pb-4 md:px-4">
            <TransitionChild
              as={Fragment}
              enter="duration-150 ease-out"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="duration-100 ease-in"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <DialogPanel className="flex h-[min(36rem,85dvh)] w-full max-w-xl flex-col border border-foreground/30 bg-background text-foreground">
                <KeybindScope name="dialog">
                  <PanelKeybinds
                    selectTab={selectTab}
                    searchInputRef={searchInputRef}
                  />
                  <DialogTitle className="sr-only">Add to timer</DialogTitle>

                  <p aria-live="polite" className="sr-only">
                    {activeAtLimit ? "LIMIT REACHED" : ""}
                  </p>

                  <TabGroup
                    selectedIndex={selectedIndex}
                    onChange={selectTab}
                    className="flex min-h-0 flex-1 flex-col"
                  >
                    <div className="flex flex-wrap items-stretch border-b border-foreground/20 md:h-[35px] md:flex-nowrap">
                      <TabList className="flex h-[35px] w-full md:h-auto md:min-w-0 md:flex-1">
                        {TABS.map((tab, index) => (
                          <Tab
                            key={tab.key}
                            ref={(node) => {
                              tabRefs.current[index] = node;
                            }}
                            className={({ selected }) =>
                              cn(
                                "flex h-full min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 px-2 text-xs whitespace-nowrap uppercase",
                                selected
                                  ? "bg-foreground text-background"
                                  : "text-foreground hover:bg-foreground/10",
                                focusRing,
                              )
                            }
                          >
                            {tab.label}
                            <Shortcut id={tab.keybind} />
                          </Tab>
                        ))}
                      </TabList>

                      <div className="relative w-full border-t border-foreground/20 md:w-56 md:border-t-0 md:border-l">
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          onKeyDown={handleSearchKeyDown}
                          placeholder="SEARCH"
                          aria-label="Search"
                          className="h-full min-h-11 w-full bg-transparent px-2 pr-10 text-base placeholder:text-foreground/40 focus-visible:outline focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-foreground md:min-h-0"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-1 -translate-y-1/2">
                          <Shortcut id="panel.search" />
                        </span>
                      </div>
                    </div>

                    <TabPanels className="flex min-h-0 flex-1 flex-col">
                      <TabPanel className="flex min-h-0 flex-1 flex-col focus:outline-none">
                        <div className="min-h-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto">
                          <PanelList
                            items={orderedTags}
                            total={data.tags?.length ?? 0}
                            loading={data.loading || data.tags === null}
                            error={data.errors.tags ?? null}
                            query={search.trim()}
                            emptyMessage="NO TAGS YET."
                            onRetry={data.reload}
                            getKey={(tag) => tag.id}
                            renderItem={(tag) => {
                              const category = tag.categoryId
                                ? categoryById.get(tag.categoryId)
                                : undefined;
                              const selected = value.tagIds.includes(tag.id);

                              return (
                                <PanelRow
                                  name={tag.name}
                                  secondary={
                                    category ? `[${category.name}]` : undefined
                                  }
                                  color={tag.color}
                                  lastUsedAt={tag.lastUsedAt}
                                  timezone={timezone}
                                  selected={selected}
                                  disabled={tagsAtLimit && !selected}
                                  onToggle={() =>
                                    toggleId(
                                      "tagIds",
                                      tag.id,
                                      PANEL_LIMITS.tags,
                                      tagIdSet,
                                    )
                                  }
                                />
                              );
                            }}
                          />
                        </div>
                      </TabPanel>

                      <TabPanel className="flex min-h-0 flex-1 flex-col focus:outline-none">
                        <div className="min-h-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto">
                          <PanelList
                            items={orderedBooks}
                            total={data.books?.length ?? 0}
                            loading={data.loading || data.books === null}
                            error={data.errors.books ?? null}
                            query={search.trim()}
                            emptyMessage="NO BOOKS YET."
                            onRetry={data.reload}
                            getKey={(book) => book.id}
                            renderItem={(book) => {
                              const selected = value.bookIds.includes(book.id);
                              const authors = book.authors.join(", ");

                              return (
                                <PanelRow
                                  name={book.name}
                                  secondary={authors || undefined}
                                  color={book.color}
                                  lastUsedAt={book.lastUsedAt}
                                  timezone={timezone}
                                  selected={selected}
                                  disabled={booksAtLimit && !selected}
                                  onToggle={() =>
                                    toggleId(
                                      "bookIds",
                                      book.id,
                                      PANEL_LIMITS.books,
                                      bookIdSet,
                                    )
                                  }
                                />
                              );
                            }}
                          />
                        </div>
                      </TabPanel>

                      <TabPanel className="flex min-h-0 flex-1 flex-col focus:outline-none">
                        <div className="min-h-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto">
                          <PanelList
                            items={orderedProjects}
                            total={data.projects?.length ?? 0}
                            loading={projectsLoading}
                            error={projectsError}
                            query={search.trim()}
                            emptyMessage="NO ACTIVE PROJECTS."
                            onRetry={
                              timezone === null ? reloadProfile : data.reload
                            }
                            getKey={(project) => project.id}
                            renderItem={(project) => {
                              const selected = value.projectIds.includes(
                                project.id,
                              );

                              return (
                                <PanelRow
                                  name={project.name}
                                  color={project.color}
                                  lastUsedAt={project.lastUsedAt}
                                  timezone={timezone}
                                  selected={selected}
                                  disabled={projectsAtLimit && !selected}
                                  onToggle={() =>
                                    toggleId(
                                      "projectIds",
                                      project.id,
                                      PANEL_LIMITS.projects,
                                      projectIdSet,
                                    )
                                  }
                                />
                              );
                            }}
                          />
                        </div>
                      </TabPanel>
                    </TabPanels>
                  </TabGroup>
                </KeybindScope>
              </DialogPanel>
            </TransitionChild>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}
