"use client";

import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import { cn } from "cn";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import type { Category } from "@/lib/managers/category";
import type { Tag } from "@/lib/managers/tag";
import CategoryForm from "./_components/CategoryForm";
import CategoryList from "./_components/CategoryList";
import ConfirmDialog from "./_components/ConfirmDialog";
import TagForm from "./_components/TagForm";
import TagList from "./_components/TagList";
import { LoadingText, focusRing } from "./_components/ui";
import { isTypingTarget } from "./_components/utils";
import { useTagsData, type SortBy } from "./_components/use-tags-data";

const tabClassName = ({ selected }: { selected: boolean }) =>
  cn(
    "flex-1 cursor-pointer p-2 text-center uppercase transition-colors",
    selected
      ? "bg-foreground text-background"
      : "text-foreground hover:bg-foreground/10",
    focusRing,
  );

export default function Tags() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const [tabIndex, setTabIndex] = useState(0);
  const [tagFilter, setTagFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortBy>("name");

  const [tagFormOpen, setTagFormOpen] = useState(false);
  const [tagFormSession, setTagFormSession] = useState(0);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [deletingTag, setDeletingTag] = useState<Tag | null>(null);
  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [categoryFormSession, setCategoryFormSession] = useState(0);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(
    null,
  );

  const { tags, categories, loading, error, reload, managers } = useTagsData(
    uid,
    sortBy,
  );

  const dialogOpen =
    tagFormOpen ||
    categoryFormOpen ||
    deletingTag !== null ||
    deletingCategory !== null;

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const activeFilter =
    tagFilter === "all" ||
    tagFilter === "uncategorized" ||
    categoryById.has(tagFilter)
      ? tagFilter
      : "all";

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();

    for (const category of categories) {
      counts.set(category.id, 0);
    }

    for (const tag of tags) {
      if (tag.categoryId && counts.has(tag.categoryId)) {
        counts.set(tag.categoryId, (counts.get(tag.categoryId) ?? 0) + 1);
      }
    }

    return counts;
  }, [categories, tags]);

  const visibleTags = useMemo(() => {
    const filtered = tags.filter((tag) => {
      if (activeFilter === "all") {
        return true;
      }

      if (activeFilter === "uncategorized") {
        return !tag.categoryId || !categoryById.has(tag.categoryId);
      }

      return tag.categoryId === activeFilter;
    });

    return filtered.sort((a, b) => {
      if (sortBy === "lastUsed") {
        const aTime = a.lastUsedAt?.getTime() ?? -1;
        const bTime = b.lastUsedAt?.getTime() ?? -1;

        if (aTime !== bTime) {
          return bTime - aTime;
        }
      }

      return a.name.localeCompare(b.name);
    });
  }, [tags, activeFilter, categoryById, sortBy]);

  const openNewTag = useCallback(() => {
    setEditingTag(null);
    setTagFormSession((session) => session + 1);
    setTagFormOpen(true);
  }, []);

  const openNewCategory = useCallback(() => {
    setEditingCategory(null);
    setCategoryFormSession((session) => session + 1);
    setCategoryFormOpen(true);
  }, []);

  const handleCreateCategoryFromTag = useCallback(() => {
    setTagFormOpen(false);
    setEditingTag(null);
    setTabIndex(1);
  }, []);

  const handleTagSaved = useCallback(() => {
    setTagFormOpen(false);
    setEditingTag(null);
    reload();
  }, [reload]);

  const handleCategorySaved = useCallback(() => {
    setCategoryFormOpen(false);
    setEditingCategory(null);
    reload();
  }, [reload]);

  const handleDeleteTag = useCallback(async () => {
    if (!managers || !deletingTag) {
      return;
    }

    await managers.tags.deleteTag(deletingTag.id);
    reload();
  }, [managers, deletingTag, reload]);

  const handleDeleteCategory = useCallback(async () => {
    if (!managers || !deletingCategory) {
      return;
    }

    await managers.categories.deleteCategory(deletingCategory.id);
    reload();
  }, [managers, deletingCategory, reload]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        dialogOpen ||
        isTypingTarget(event.target)
      ) {
        return;
      }

      if (event.key.toLowerCase() === "n") {
        event.preventDefault();

        if (tabIndex === 0) {
          openNewTag();
        } else {
          openNewCategory();
        }

        return;
      }

      if (event.key === "1") {
        event.preventDefault();
        setTabIndex(0);
      } else if (event.key === "2") {
        event.preventDefault();
        setTabIndex(1);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [dialogOpen, tabIndex, openNewTag, openNewCategory]);

  if (!uid) {
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col p-4 pt-16 pb-24">
        <LoadingText />
      </main>
    );
  }

  const categoryTagCount = deletingCategory
    ? (tagCounts.get(deletingCategory.id) ?? 0)
    : 0;

  const categoryDeleteMessage =
    categoryTagCount === 1
      ? "1 TAG USES THIS CATEGORY. IT WILL SHOW AS UNCATEGORIZED. TAGS ARE NOT MODIFIED."
      : `${categoryTagCount} TAGS USE THIS CATEGORY. THEY WILL SHOW AS UNCATEGORIZED. TAGS ARE NOT MODIFIED.`;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 p-4 pt-16 pb-24">
      <TabGroup selectedIndex={tabIndex} onChange={setTabIndex}>
        <TabList className="flex border border-foreground/20">
          <Tab className={tabClassName}>
            tags <span className="text-xs opacity-60">[1]</span>
          </Tab>
          <Tab className={tabClassName}>
            categories <span className="text-xs opacity-60">[2]</span>
          </Tab>
        </TabList>
        <TabPanels className="mt-2">
          <TabPanel className="focus:outline-none">
            <TagList
              tags={visibleTags}
              categories={categories}
              filter={activeFilter}
              sortBy={sortBy}
              loading={loading}
              error={error}
              onFilterChange={setTagFilter}
              onSortChange={setSortBy}
              onRetry={reload}
              onCreate={openNewTag}
              onEdit={(tag) => {
                setEditingTag(tag);
                setTagFormSession((session) => session + 1);
                setTagFormOpen(true);
              }}
              onDelete={setDeletingTag}
            />
          </TabPanel>
          <TabPanel className="focus:outline-none">
            <CategoryList
              categories={categories}
              tagCounts={tagCounts}
              loading={loading}
              error={error}
              onRetry={reload}
              onCreate={openNewCategory}
              onEdit={(category) => {
                setEditingCategory(category);
                setCategoryFormSession((session) => session + 1);
                setCategoryFormOpen(true);
              }}
              onDelete={setDeletingCategory}
            />
          </TabPanel>
        </TabPanels>
      </TabGroup>

      {managers ? (
        <>
          <TagForm
            key={`tag-form-${tagFormSession}`}
            open={tagFormOpen}
            tag={editingTag}
            categories={categories}
            manager={managers.tags}
            onClose={() => {
              setTagFormOpen(false);
              setEditingTag(null);
            }}
            onSaved={handleTagSaved}
            onCreateCategory={handleCreateCategoryFromTag}
          />
          <CategoryForm
            key={`category-form-${categoryFormSession}`}
            open={categoryFormOpen}
            category={editingCategory}
            manager={managers.categories}
            onClose={() => {
              setCategoryFormOpen(false);
              setEditingCategory(null);
            }}
            onSaved={handleCategorySaved}
          />
          <ConfirmDialog
            open={deletingTag !== null}
            title="Delete tag"
            description={
              deletingTag
                ? `"${deletingTag.name}" will be removed from your tags.`
                : ""
            }
            confirmLabel="delete"
            onConfirm={handleDeleteTag}
            onClose={() => setDeletingTag(null)}
          />
          <ConfirmDialog
            open={deletingCategory !== null}
            title="Delete category"
            description={
              deletingCategory
                ? `${categoryDeleteMessage} "${deletingCategory.name}" will be removed.`
                : ""
            }
            confirmLabel="delete"
            onConfirm={handleDeleteCategory}
            onClose={() => setDeletingCategory(null)}
          />
        </>
      ) : null}
    </main>
  );
}
