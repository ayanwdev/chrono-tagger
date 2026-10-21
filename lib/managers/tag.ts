import { FirebaseError } from "firebase/app";
import {
  Timestamp,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
  type QueryConstraint,
  type Transaction,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { isId, newId } from "@/lib/id";

export type Tag = {
  id: string;
  name: string;
  categoryId?: string;
  color?: string;
  billable: boolean;
  billingRate?: number;
  lastUsedAt: Date | null;
  createdAt: Date;
  modifiedAt: Date;
  deletedAt: Date | null;
};

export type CreateTagInput = {
  name: string;
  categoryId?: string;
  color?: string;
  billable: boolean;
  billingRate?: number;
};

export type UpdateTagInput = {
  name?: string;
  categoryId?: string | null;
  color?: string | null;
  billable?: boolean;
  billingRate?: number;
};

export type ListTagsOptions = {
  categoryId?: string;
  sortBy?: "name" | "lastUsed";
};

export type TagErrorCode =
  | "validation"
  | "duplicate-name"
  | "not-found"
  | "category-not-found"
  | "permission-denied"
  | "network"
  | "unknown";

export class TagError extends Error {
  constructor(
    public code: TagErrorCode,
    message: string,
    public field?: "name" | "categoryId" | "color" | "billable" | "billingRate",
  ) {
    super(message);
    this.name = "TagError";
  }
}

export type TagManager = {
  createTag: (input: CreateTagInput) => Promise<Tag>;
  updateTag: (id: string, input: UpdateTagInput) => Promise<Tag>;
  deleteTag: (id: string) => Promise<void>;
  getTag: (id: string) => Promise<Tag | null>;
  listTags: (options?: ListTagsOptions) => Promise<Tag[]>;
  listRecentTags: (limitCount?: number) => Promise<Tag[]>;
};

const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

function mapFirebaseError(err: unknown): TagError {
  if (err instanceof TagError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "permission-denied":
        return new TagError(
          "permission-denied",
          "You do not have permission to perform this action.",
        );
      case "unavailable":
      case "deadline-exceeded":
        return new TagError(
          "network",
          "Network error. Check your connection and try again.",
        );
      case "not-found":
        return new TagError("not-found", "Tag not found.");
    }
  }

  return new TagError("unknown", "Something went wrong. Please try again.");
}

function normalizeName(name: unknown): string {
  const trimmed = typeof name === "string" ? name.trim() : "";

  if (trimmed.length < 1 || trimmed.length > 32) {
    throw new TagError("validation", "Name must be 1-32 characters.", "name");
  }

  return trimmed;
}

function normalizeColor(color: unknown): string {
  const value = typeof color === "string" ? color.trim() : "";

  if (!COLOR_RE.test(value)) {
    throw new TagError(
      "validation",
      "Color must be a hex value like #RRGGBB.",
      "color",
    );
  }

  return value.toUpperCase();
}

function normalizeCategoryId(value: unknown): string {
  const id = typeof value === "string" ? value.trim() : "";

  if (!isId("category", id)) {
    throw new TagError("validation", "Category id is invalid.", "categoryId");
  }

  return id;
}

function normalizeBillable(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new TagError(
      "validation",
      "Billable must be true or false.",
      "billable",
    );
  }

  return value;
}

function normalizeBillingRate(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new TagError(
      "validation",
      "Billing rate must be a non-negative integer.",
      "billingRate",
    );
  }

  return value;
}

function toDate(value: unknown): Date {
  return value instanceof Timestamp ? value.toDate() : new Date(0);
}

function toTag(id: string, data: DocumentData): Tag {
  const tag: Tag = {
    id,
    name: typeof data.name === "string" ? data.name : "",
    billable: data.billable === true,
    lastUsedAt:
      data.lastUsedAt instanceof Timestamp ? data.lastUsedAt.toDate() : null,
    createdAt: toDate(data.createdAt),
    modifiedAt: toDate(data.modifiedAt),
    deletedAt:
      data.deletedAt instanceof Timestamp ? data.deletedAt.toDate() : null,
  };

  if (typeof data.categoryId === "string") tag.categoryId = data.categoryId;
  if (typeof data.color === "string") tag.color = data.color;
  if (typeof data.billingRate === "number") tag.billingRate = data.billingRate;

  return tag;
}

function isDeleted(data: DocumentData): boolean {
  return data.deletedAt !== null && data.deletedAt !== undefined;
}

export function createTagManager(uid: string): TagManager {
  const ownerId = typeof uid === "string" ? uid.trim() : "";

  if (!ownerId) {
    throw new TagError("validation", "User id is required.");
  }

  const tagsRef = collection(db, "users", ownerId, "tags");
  const categoriesRef = collection(db, "users", ownerId, "categories");

  const assertCategoryExists = async (categoryId: string): Promise<void> => {
    const snapshot = await getDoc(doc(categoriesRef, categoryId));

    if (!snapshot.exists() || isDeleted(snapshot.data())) {
      throw new TagError(
        "category-not-found",
        "Category not found.",
        "categoryId",
      );
    }
  };

  const assertCategoryExistsInTransaction = async (
    transaction: Transaction,
    categoryId: string,
  ): Promise<void> => {
    const snapshot = await transaction.get(doc(categoriesRef, categoryId));

    if (!snapshot.exists() || isDeleted(snapshot.data())) {
      throw new TagError(
        "category-not-found",
        "Category not found.",
        "categoryId",
      );
    }
  };

  const assertUniqueName = async (nameLower: string): Promise<void> => {
    const snapshot = await getDocs(
      query(tagsRef, where("nameLower", "==", nameLower)),
    );

    const duplicate = snapshot.docs.find((tag) => !isDeleted(tag.data()));

    if (duplicate) {
      throw new TagError(
        "duplicate-name",
        "A tag with this name already exists.",
        "name",
      );
    }
  };

  const createTag = async (input: CreateTagInput): Promise<Tag> => {
    const name = normalizeName(input?.name);
    const billable = normalizeBillable(input?.billable);
    const categoryId =
      input?.categoryId === undefined
        ? undefined
        : normalizeCategoryId(input.categoryId);
    const color =
      input?.color === undefined ? undefined : normalizeColor(input.color);
    let billingRate: number | undefined;

    if (billable) {
      billingRate = normalizeBillingRate(input?.billingRate);
    } else if (input?.billingRate !== undefined) {
      throw new TagError(
        "validation",
        "Billing rate cannot be set for non-billable tags.",
        "billingRate",
      );
    }

    try {
      if (categoryId !== undefined) {
        await assertCategoryExists(categoryId);
      }

      const nameLower = name.toLowerCase();
      await assertUniqueName(nameLower);

      const id = newId("tag");
      const tag: Tag = {
        id,
        name,
        billable,
        lastUsedAt: null,
        createdAt: new Date(),
        modifiedAt: new Date(),
        deletedAt: null,
      };

      if (categoryId !== undefined) tag.categoryId = categoryId;
      if (color !== undefined) tag.color = color;
      if (billingRate !== undefined) tag.billingRate = billingRate;

      await setDoc(doc(tagsRef, id), {
        name,
        nameLower,
        ...(categoryId !== undefined ? { categoryId } : {}),
        ...(color !== undefined ? { color } : {}),
        billable,
        ...(billingRate !== undefined ? { billingRate } : {}),
        lastUsedAt: null,
        createdAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
        deletedAt: null,
      });

      return tag;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const updateTag = async (id: string, input: UpdateTagInput): Promise<Tag> => {
    const name =
      input?.name === undefined ? undefined : normalizeName(input.name);
    const categoryIdProvided = input?.categoryId !== undefined;
    const categoryId = categoryIdProvided
      ? input.categoryId === null
        ? null
        : normalizeCategoryId(input.categoryId)
      : undefined;
    const colorProvided = input?.color !== undefined;
    const color = colorProvided
      ? input.color === null
        ? null
        : normalizeColor(input.color)
      : undefined;
    const billable =
      input?.billable === undefined
        ? undefined
        : normalizeBillable(input.billable);
    const billingRate =
      input?.billingRate === undefined
        ? undefined
        : normalizeBillingRate(input.billingRate);

    try {
      const candidates =
        name === undefined
          ? []
          : (
              await getDocs(
                query(tagsRef, where("nameLower", "==", name.toLowerCase())),
              )
            ).docs
              .filter((tag) => tag.id !== id)
              .map((tag) => tag.ref);

      return await runTransaction(db, async (transaction) => {
        const tagRef = doc(tagsRef, id);
        const snapshot = await transaction.get(tagRef);

        if (!snapshot.exists() || isDeleted(snapshot.data())) {
          throw new TagError("not-found", "Tag not found.");
        }

        const existing = toTag(id, snapshot.data());

        if (name !== undefined) {
          const nameLower = name.toLowerCase();

          for (const candidate of candidates) {
            const candidateSnapshot = await transaction.get(candidate);

            if (
              candidateSnapshot.exists() &&
              !isDeleted(candidateSnapshot.data()) &&
              candidateSnapshot.data().nameLower === nameLower
            ) {
              throw new TagError(
                "duplicate-name",
                "A tag with this name already exists.",
                "name",
              );
            }
          }
        }

        const nextName = name ?? existing.name;
        const nextCategoryId = categoryIdProvided
          ? (categoryId ?? undefined)
          : existing.categoryId;
        const nextColor = colorProvided ? (color ?? undefined) : existing.color;
        const nextBillable = billable ?? existing.billable;
        let nextBillingRate: number | undefined;

        if (!nextBillable && billingRate !== undefined) {
          throw new TagError(
            "validation",
            "Billing rate cannot be set for non-billable tags.",
            "billingRate",
          );
        }

        if (nextBillable) {
          nextBillingRate =
            billingRate ??
            (existing.billable ? existing.billingRate : undefined);

          if (nextBillingRate === undefined) {
            throw new TagError(
              "validation",
              "Billing rate is required for billable tags.",
              "billingRate",
            );
          }
        }

        if (nextCategoryId !== undefined) {
          await assertCategoryExistsInTransaction(transaction, nextCategoryId);
        }

        transaction.update(tagRef, {
          name: nextName,
          nameLower: nextName.toLowerCase(),
          categoryId:
            nextCategoryId === undefined ? deleteField() : nextCategoryId,
          color: nextColor === undefined ? deleteField() : nextColor,
          billable: nextBillable,
          billingRate: nextBillable ? nextBillingRate : deleteField(),
          modifiedAt: serverTimestamp(),
        });

        const tag: Tag = {
          id,
          name: nextName,
          billable: nextBillable,
          lastUsedAt: existing.lastUsedAt,
          createdAt: existing.createdAt,
          modifiedAt: new Date(),
          deletedAt: null,
        };

        if (nextCategoryId !== undefined) tag.categoryId = nextCategoryId;
        if (nextColor !== undefined) tag.color = nextColor;
        if (nextBillingRate !== undefined) tag.billingRate = nextBillingRate;

        return tag;
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const deleteTag = async (id: string): Promise<void> => {
    try {
      await runTransaction(db, async (transaction) => {
        const tagRef = doc(tagsRef, id);
        const snapshot = await transaction.get(tagRef);

        if (!snapshot.exists() || isDeleted(snapshot.data())) {
          throw new TagError("not-found", "Tag not found.");
        }

        transaction.update(tagRef, {
          deletedAt: serverTimestamp(),
          modifiedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const getTag = async (id: string): Promise<Tag | null> => {
    try {
      const snapshot = await getDoc(doc(tagsRef, id));

      if (!snapshot.exists()) return null;
      if (isDeleted(snapshot.data())) return null;

      return toTag(snapshot.id, snapshot.data());
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listTags = async ({
    categoryId,
    sortBy = "name",
  }: ListTagsOptions = {}): Promise<Tag[]> => {
    try {
      const constraints: QueryConstraint[] = [where("deletedAt", "==", null)];

      if (categoryId !== undefined) {
        constraints.push(
          where("categoryId", "==", normalizeCategoryId(categoryId)),
        );
      }

      constraints.push(
        sortBy === "lastUsed"
          ? orderBy("lastUsedAt", "desc")
          : orderBy("name", "asc"),
      );

      const snapshot = await getDocs(query(tagsRef, ...constraints));

      return snapshot.docs.map((tag) => toTag(tag.id, tag.data()));
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listRecentTags = async (limitCount = 10): Promise<Tag[]> => {
    if (!Number.isInteger(limitCount) || limitCount < 1) {
      throw new TagError("validation", "Limit must be a positive integer.");
    }

    try {
      const snapshot = await getDocs(
        query(
          tagsRef,
          where("deletedAt", "==", null),
          where("lastUsedAt", "!=", null),
          orderBy("lastUsedAt", "desc"),
          limit(limitCount),
        ),
      );

      return snapshot.docs.map((tag) => toTag(tag.id, tag.data()));
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  return {
    createTag,
    updateTag,
    deleteTag,
    getTag,
    listTags,
    listRecentTags,
  };
}
