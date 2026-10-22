"use client";

import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import { cn } from "cn";
import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { ContentBadge } from "@/components/content/content-badge";
import { ContentHeader } from "@/components/content/content-header";
import { ContentList } from "@/components/content/content-list";
import { ContentRow } from "@/components/content/content-row";
import { LastUsed } from "@/components/last-used";
import { useShortcuts } from "@/components/shortcut";
import { useDebouncedValue } from "@/components/use-debounced-value";
import type { Category } from "@/lib/managers/category";
import type { Tag } from "@/lib/managers/tag";
import CategoryForm from "./_components/CategoryForm";
import ConfirmDialog from "./_components/ConfirmDialog";
import TagForm from "./_components/TagForm";
import { LoadingText, focusRing } from "./_components/ui";
import { formatRate } from "./_components/utils";
import { useTagsData, type SortBy } from "./_components/use-tags-data";

const tabClassName = ({ selected }: { selected: boolean }) =>
  cn(
    "flex-1 cursor-pointer p-2 text-center uppercase transition-colors",
    selected
      ? "bg-foreground text-background"
      : "text-foreground hover:bg-foreground/10",
    focusRing,
  );

const sortOptions = [
  { value: "name", label: "NAME" },
  { value: "lastUsed", label: "LAST USED" },
];

export default function Tags() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const [tabIndex, setTabIndex] = useState(0);
  const [tagSearch, setTagSearch] = useState("");
  const [categorySearch, setCategorySearch] = useState("");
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

  const tagQuery = useDebouncedValue(tagSearch);
  const categoryQuery = useDebouncedValue(categorySearch);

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

  const filterOptions = useMemo(
    () => [
      { value: "all", label: "ALL" },
      { value: "uncategorized", label: "UNCATEGORIZED" },
      ...categories.map((category) => ({
        value: category.id,
        label: category.name,
      })),
    ],
    [categories],
  );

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
    const term = tagQuery.trim().toLocaleLowerCase();

    const filtered = tags.filter((tag) => {
      if (activeFilter === "uncategorized") {
        if (tag.categoryId && categoryById.has(tag.categoryId)) {
          return false;
        }
      } else if (activeFilter !== "all" && tag.categoryId !== activeFilter) {
        return false;
      }

      if (!term) {
        return true;
      }

      const category = tag.categoryId
        ? categoryById.get(tag.categoryId)
        : undefined;

      return (
        tag.name.toLocaleLowerCase().includes(term) ||
        (category?.name.toLocaleLowerCase().includes(term) ?? false)
      );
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
  }, [tags, activeFilter, categoryById, sortBy, tagQuery]);

  const visibleCategories = useMemo(() => {
    const term = categoryQuery.trim().toLocaleLowerCase();

    if (!term) {
      return categories;
    }

    return categories.filter((category) =>
      category.name.toLocaleLowerCase().includes(term),
    );
  }, [categories, categoryQuery]);

  const openNewTag = useCallback(() => {
    setEditingTag(null);
    setTagFormSession((session) => session + 1);
    setTagFormOpen(true);
  }, []);

  const openEditTag = useCallback((tag: Tag) => {
    setEditingTag(tag);
    setTagFormSession((session) => session + 1);
    setTagFormOpen(true);
  }, []);

  const openNewCategory = useCallback(() => {
    setEditingCategory(null);
    setCategoryFormSession((session) => session + 1);
    setCategoryFormOpen(true);
  }, []);

  const openEditCategory = useCallback((category: Category) => {
    setEditingCategory(category);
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

  useShortcuts(
    {
      n: () => {
        if (tabIndex === 0) {
          openNewTag();
        } else {
          openNewCategory();
        }
      },
      "1": () => setTabIndex(0),
      "2": () => setTabIndex(1),
    },
    { enabled: !dialogOpen },
  );

  if (!uid) {
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-3 pt-16 pb-24 md:px-6">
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

  const tagState = loading
    ? "loading"
    : error
      ? "error"
      : visibleTags.length === 0
        ? tagQuery.trim()
          ? "no-matches"
          : "empty"
        : "ready";

  const categoryState = loading
    ? "loading"
    : error
      ? "error"
      : visibleCategories.length === 0
        ? categoryQuery.trim()
          ? "no-matches"
          : "empty"
        : "ready";

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 pt-16 pb-24 md:px-6">
      <TabGroup
        selectedIndex={tabIndex}
        onChange={(index) => {
          setTabIndex(index);
        }}
      >
        <TabList className="flex border border-foreground/20">
          <Tab className={tabClassName}>
            tags{" "}
            <span className="hidden text-xs opacity-60 md:inline">[1]</span>
          </Tab>
          <Tab className={tabClassName}>
            categories{" "}
            <span className="hidden text-xs opacity-60 md:inline">[2]</span>
          </Tab>
        </TabList>
        <TabPanels className="mt-2">
          <TabPanel className="focus:outline-none">
            <div className="flex flex-col">
              <ContentHeader
                onNew={openNewTag}
                count={{
                  shown: visibleTags.length,
                  total: tags.length,
                  singular: "TAG",
                  plural: "TAGS",
                }}
                search={{
                  value: tagSearch,
                  onChange: setTagSearch,
                  enabled: tabIndex === 0 && !dialogOpen,
                }}
                filter={{
                  label: "CATEGORY",
                  options: filterOptions,
                  value: activeFilter,
                  onChange: setTagFilter,
                }}
                sort={{
                  options: sortOptions,
                  value: sortBy,
                  onChange: (value) => setSortBy(value as SortBy),
                }}
              />

              <ContentList
                state={tagState}
                error={error}
                query={tagQuery.trim()}
                onRetry={reload}
                onClearSearch={() => setTagSearch("")}
                emptyMessage="No tags yet. Press N to create one."
              >
                <ul className="divide-y divide-foreground/20">
                  {visibleTags.map((tag) => {
                    const category = tag.categoryId
                      ? categoryById.get(tag.categoryId)
                      : undefined;
                    const rate = formatRate(tag.billingRate);

                    return (
                      <ContentRow
                        key={tag.id}
                        color={tag.color}
                        title={tag.name}
                        subtitle={
                          <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="whitespace-nowrap">
                              {category?.name ?? "UNCATEGORIZED"}
                            </span>
                            {tag.billable ? (
                              <ContentBadge>
                                billable{rate ? ` ${rate}` : ""}
                              </ContentBadge>
                            ) : null}
                          </span>
                        }
                        trailing={<LastUsed date={tag.lastUsedAt} />}
                        onOpen={() => openEditTag(tag)}
                        manage={{
                          ariaLabel: `Manage ${tag.name}`,
                          items: [
                            {
                              label: "Edit",
                              onSelect: () => openEditTag(tag),
                            },
                            {
                              label: "Delete",
                              onSelect: () => setDeletingTag(tag),
                            },
                          ],
                        }}
                      />
                    );
                  })}
                </ul>
              </ContentList>
            </div>
          </TabPanel>

          <TabPanel className="focus:outline-none">
            <div className="flex flex-col">
              <ContentHeader
                onNew={openNewCategory}
                count={{
                  shown: visibleCategories.length,
                  total: categories.length,
                  singular: "CATEGORY",
                  plural: "CATEGORIES",
                }}
                search={{
                  value: categorySearch,
                  onChange: setCategorySearch,
                  enabled: tabIndex === 1 && !dialogOpen,
                }}
              />

              <ContentList
                state={categoryState}
                error={error}
                query={categoryQuery.trim()}
                onRetry={reload}
                onClearSearch={() => setCategorySearch("")}
                emptyMessage="No categories yet. Press N to create one."
              >
                <ul className="divide-y divide-foreground/20">
                  {visibleCategories.map((category) => {
                    const count = tagCounts.get(category.id) ?? 0;

                    return (
                      <ContentRow
                        key={category.id}
                        color={category.color}
                        title={category.name}
                        trailing={
                          <span className="whitespace-nowrap uppercase">
                            {count} {count === 1 ? "tag" : "tags"}
                          </span>
                        }
                        onOpen={() => openEditCategory(category)}
                        manage={{
                          ariaLabel: `Manage ${category.name}`,
                          items: [
                            {
                              label: "Edit",
                              onSelect: () => openEditCategory(category),
                            },
                            {
                              label: "Delete",
                              onSelect: () => setDeletingCategory(category),
                            },
                          ],
                        }}
                      />
                    );
                  })}
                </ul>
              </ContentList>
            </div>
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
