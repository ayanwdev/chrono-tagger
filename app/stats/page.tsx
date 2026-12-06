"use client";

import {
  Button,
  Tab,
  TabGroup,
  TabList,
  TabPanel,
  TabPanels,
} from "@headlessui/react";
import { cn } from "cn";
import { useCallback, useMemo, useState } from "react";
import ConfirmDialog from "@/app/tags/_components/ConfirmDialog";
import { useAuth } from "@/components/auth-provider";
import { ContentHeader } from "@/components/content/content-header";
import { ContentList } from "@/components/content/content-list";
import SessionForm from "@/components/content/content-form/session-form";
import { useProfileTimezone } from "@/components/panel-data";
import { useKeybind } from "@/components/keybinds/use-keybind";
import Shortcut from "@/components/shortcut";
import { StatsDashboard } from "@/components/stats/stats-dashboard";
import { StatsSessionEntry } from "@/components/stats/stats-session-entry";
import {
  useStatsLog,
  type CountedFilter,
} from "@/components/stats/use-stats-log";
import { useDebouncedValue } from "@/components/use-debounced-value";
import { ErrorBanner, LoadingText, focusRing } from "@/components/ui";
import { useItemLookups } from "@/lib/hooks/use-item-lookups";
import { createSessionManager, type Session } from "@/lib/managers/session";
import type { StatsRange } from "@/lib/stats-range";

const pageClassName =
  "mx-auto flex w-full max-w-6xl flex-1 flex-col px-3 pt-16 pb-24 md:px-6";

const tabClassName = ({ selected }: { selected: boolean }) =>
  cn(
    "flex flex-1 cursor-pointer items-center justify-center gap-1 p-2 text-center uppercase transition-colors",
    selected
      ? "bg-foreground text-background"
      : "text-foreground hover:bg-foreground/10",
    focusRing,
  );

const rangeOptions: { value: StatsRange; label: string }[] = [
  { value: "LAST_7D", label: "LAST 7D" },
  { value: "LAST_30D", label: "LAST 30D" },
  { value: "THIS_MONTH", label: "THIS MONTH" },
  { value: "THIS_YEAR", label: "THIS YEAR" },
  { value: "ALL", label: "ALL TIME" },
];

const countedOptions: { value: CountedFilter; label: string }[] = [
  { value: "all", label: "ALL" },
  { value: "counted", label: "COUNTED" },
  { value: "not-counted", label: "NOT COUNTED" },
];

export default function Stats() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { timezone, loading, error, reload } = useProfileTimezone(uid, true);

  if (!uid || loading) {
    return (
      <main className={pageClassName}>
        <LoadingText />
      </main>
    );
  }

  if (error || !timezone) {
    return (
      <main className={pageClassName}>
        <ErrorBanner
          message={error ?? "Could not load your timezone."}
          onRetry={reload}
        />
      </main>
    );
  }

  return (
    <main className={pageClassName}>
      <h1 className="text-lg uppercase">stats</h1>
      <p className="mb-3 text-xs text-foreground/60 uppercase">last 365 days</p>
      <StatsTabs uid={uid} timezone={timezone} />
    </main>
  );
}

function StatsTabs({ uid, timezone }: { uid: string; timezone: string }) {
  const [tabIndex, setTabIndex] = useState(0);
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<StatsRange>("LAST_30D");
  const [counted, setCounted] = useState<CountedFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [editing, setEditing] = useState<Session | null>(null);
  const [deleting, setDeleting] = useState<Session | null>(null);

  const dialogOpen = formOpen || deleting !== null;
  const query = useDebouncedValue(search);
  const itemLookups = useItemLookups({
    tags: true,
    books: true,
    projects: true,
  });
  const { tags, books, categories, projects, status } = itemLookups;
  // Keep the object identity stable so memoized rows skip re-renders.
  const lookups = useMemo(
    () => ({ tags, books, categories, projects, status }),
    [tags, books, categories, projects, status],
  );

  const log = useStatsLog({
    uid,
    timezone,
    lookups,
    range,
    counted,
    query,
    enabled: tabIndex === 1,
  });

  // Registered at the page level: TabPanels stay mounted, so a shortcut
  // registered inside a panel would also fire on the dashboard.
  const openNew = useCallback(() => {
    setEditing(null);
    setFormSession((session) => session + 1);
    setFormOpen(true);
  }, []);

  useKeybind("stats.tab-dashboard", () => setTabIndex(0));
  useKeybind("stats.tab-log", () => setTabIndex(1));
  useKeybind("content.new", openNew, {
    enabled: tabIndex === 1 && !dialogOpen,
  });

  const openEdit = useCallback((session: Session) => {
    setEditing(session);
    setFormSession((current) => current + 1);
    setFormOpen(true);
  }, []);

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setEditing(null);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!deleting) {
      return;
    }

    // The live subscription drops the row. ConfirmDialog owns the busy state
    // and shows the error banner on failure.
    await createSessionManager(uid, timezone).deleteSession(deleting.id);
  }, [deleting, uid, timezone]);

  const isFiltered = search.trim().length > 0 || counted !== "all";
  const noMatchQuery = search.trim()
    ? search.trim()
    : counted === "not-counted"
      ? "NOT COUNTED"
      : counted === "counted"
        ? "COUNTED"
        : "";

  const state = log.loading
    ? "loading"
    : log.error
      ? "error"
      : log.matched === 0
        ? isFiltered
          ? "no-matches"
          : "empty"
        : "ready";

  return (
    <>
      <TabGroup selectedIndex={tabIndex} onChange={setTabIndex}>
        <TabList className="flex border border-foreground/20">
          <Tab className={tabClassName}>
            dashboard <Shortcut id="stats.tab-dashboard" />
          </Tab>
          <Tab className={tabClassName}>
            log <Shortcut id="stats.tab-log" />
          </Tab>
        </TabList>

        <TabPanels className="mt-2">
          <TabPanel className="focus:outline-none">
            <StatsDashboard uid={uid} timezone={timezone} />
          </TabPanel>
          <TabPanel className="focus:outline-none">
            <div className="flex flex-col">
              <ContentHeader
                onNew={openNew}
                count={{
                  shown: log.matched,
                  total: log.totalLoaded,
                  singular: "SESSION",
                  plural: "SESSIONS",
                }}
                search={{
                  value: search,
                  onChange: setSearch,
                  enabled: tabIndex === 1 && !dialogOpen,
                }}
                filters={[
                  {
                    label: "RANGE",
                    options: rangeOptions,
                    value: range,
                    onChange: (value) => setRange(value as StatsRange),
                  },
                  {
                    label: "SHOW",
                    options: countedOptions,
                    value: counted,
                    onChange: (value) => setCounted(value as CountedFilter),
                  },
                ]}
              />

              {log.truncated ? (
                <p className="border-x border-b border-foreground/20 p-2 text-xs text-foreground/60 uppercase">
                  showing the newest 2000 sessions in this range
                </p>
              ) : null}

              <ContentList
                state={state}
                error={log.error}
                query={noMatchQuery}
                onRetry={log.retry}
                onClearSearch={() => {
                  setSearch("");
                  setCounted("all");
                }}
                emptyMessage="NO SESSIONS IN THIS RANGE."
              >
                <ul className="divide-y divide-foreground/20">
                  {log.sessions.map((session) => (
                    <StatsSessionEntry
                      key={session.id}
                      session={session}
                      lookups={lookups}
                      timezone={timezone}
                      onEdit={() => openEdit(session)}
                      onDelete={() => setDeleting(session)}
                    />
                  ))}
                </ul>

                {log.hasMore ? (
                  <div className="flex justify-center border-t border-foreground/20 p-2">
                    <Button
                      type="button"
                      onClick={log.showMore}
                      className={cn(
                        "min-h-11 cursor-pointer border border-foreground/20 px-3 py-1 text-xs uppercase hover:bg-foreground hover:text-background md:min-h-0",
                        focusRing,
                      )}
                    >
                      load more
                    </Button>
                  </div>
                ) : null}
              </ContentList>
            </div>
          </TabPanel>
        </TabPanels>
      </TabGroup>

      <SessionForm
        key={`session-form-${formSession}`}
        open={formOpen}
        session={editing}
        onClose={closeForm}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Delete session"
        description="THE SESSION IS REMOVED FROM YOUR LOG AND STATS. TIME COUNTED ON ITS PROJECTS IS SUBTRACTED."
        confirmLabel="delete"
        onConfirm={handleDelete}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
