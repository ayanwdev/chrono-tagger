import { FirebaseError } from "firebase/app";
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { newId } from "@/lib/id";

export type Category = {
  id: string;
  name: string;
  color: string;
  createdAt: Date;
  modifiedAt: Date;
  deletedAt: Date | null;
};

export type CreateCategoryInput = {
  name: string;
  color: string;
};

export type UpdateCategoryInput = {
  name?: string;
  color?: string;
};

export type CategoryErrorCode =
  | "validation"
  | "duplicate-name"
  | "not-found"
  | "permission-denied"
  | "network"
  | "unknown";

export class CategoryError extends Error {
  constructor(
    public code: CategoryErrorCode,
    message: string,
    public field?: "name" | "color",
  ) {
    super(message);
    this.name = "CategoryError";
  }
}

export type CategoryManager = {
  createCategory: (input: CreateCategoryInput) => Promise<Category>;
  updateCategory: (id: string, input: UpdateCategoryInput) => Promise<Category>;
  deleteCategory: (id: string) => Promise<void>;
  getCategory: (id: string) => Promise<Category | null>;
  listCategories: () => Promise<Category[]>;
};

const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

function mapFirebaseError(err: unknown): CategoryError {
  if (err instanceof CategoryError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "permission-denied":
        return new CategoryError(
          "permission-denied",
          "You do not have permission to perform this action.",
        );
      case "unavailable":
      case "deadline-exceeded":
        return new CategoryError(
          "network",
          "Network error. Check your connection and try again.",
        );
    }
  }

  return new CategoryError(
    "unknown",
    "Something went wrong. Please try again.",
  );
}

function normalizeName(name: unknown): string {
  const trimmed = typeof name === "string" ? name.trim() : "";

  if (trimmed.length < 1 || trimmed.length > 32) {
    throw new CategoryError(
      "validation",
      "Name must be 1-32 characters.",
      "name",
    );
  }

  return trimmed;
}

function normalizeColor(color: unknown): string {
  const value = typeof color === "string" ? color.trim() : "";

  if (!COLOR_RE.test(value)) {
    throw new CategoryError(
      "validation",
      "Color must be a hex value like #RRGGBB.",
      "color",
    );
  }

  return value.toUpperCase();
}

function toDate(value: unknown): Date {
  return value instanceof Timestamp ? value.toDate() : new Date(0);
}

function toCategory(id: string, data: DocumentData): Category {
  return {
    id,
    name: typeof data.name === "string" ? data.name : "",
    color: typeof data.color === "string" ? data.color : "",
    createdAt: toDate(data.createdAt),
    modifiedAt: toDate(data.modifiedAt),
    deletedAt:
      data.deletedAt instanceof Timestamp ? data.deletedAt.toDate() : null,
  };
}

function isDeleted(data: DocumentData): boolean {
  return data.deletedAt !== null && data.deletedAt !== undefined;
}

export function createCategoryManager(uid: string): CategoryManager {
  const ownerId = typeof uid === "string" ? uid.trim() : "";

  if (!ownerId) {
    throw new CategoryError("validation", "User id is required.");
  }

  const categoriesRef = collection(db, "users", ownerId, "categories");

  const getActiveCategories = async (): Promise<
    QueryDocumentSnapshot<DocumentData>[]
  > => {
    const snapshot = await getDocs(
      query(categoriesRef, where("deletedAt", "==", null)),
    );
    return snapshot.docs;
  };

  const assertUniqueName = async (
    name: string,
    excludeId?: string,
  ): Promise<void> => {
    const docs = await getActiveCategories();
    const target = name.toLowerCase();

    const duplicate = docs.find(
      (category) =>
        category.id !== excludeId &&
        String(category.data().name ?? "")
          .trim()
          .toLowerCase() === target,
    );

    if (duplicate) {
      throw new CategoryError(
        "duplicate-name",
        "A category with this name already exists.",
        "name",
      );
    }
  };

  const getActiveCategory = async (id: string): Promise<Category> => {
    const snapshot = await getDoc(doc(categoriesRef, id));

    if (!snapshot.exists()) {
      throw new CategoryError("not-found", "Category not found.");
    }

    const data = snapshot.data();

    if (isDeleted(data)) {
      throw new CategoryError("not-found", "Category not found.");
    }

    return toCategory(snapshot.id, data);
  };

  const createCategory = async (
    input: CreateCategoryInput,
  ): Promise<Category> => {
    const name = normalizeName(input?.name);
    const color = normalizeColor(input?.color);

    try {
      await assertUniqueName(name);

      const id = newId("category");

      await setDoc(doc(categoriesRef, id), {
        name,
        color,
        createdAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
        deletedAt: null,
      });

      const now = new Date();

      return {
        id,
        name,
        color,
        createdAt: now,
        modifiedAt: now,
        deletedAt: null,
      };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const updateCategory = async (
    id: string,
    input: UpdateCategoryInput,
  ): Promise<Category> => {
    const name =
      input?.name === undefined ? undefined : normalizeName(input.name);
    const color =
      input?.color === undefined ? undefined : normalizeColor(input.color);

    try {
      const category = await getActiveCategory(id);

      if (name !== undefined) {
        await assertUniqueName(name, id);
      }

      const nextName = name ?? category.name;
      const nextColor = color ?? category.color;

      await updateDoc(doc(categoriesRef, id), {
        name: nextName,
        color: nextColor,
        modifiedAt: serverTimestamp(),
      });

      return {
        ...category,
        name: nextName,
        color: nextColor,
        modifiedAt: new Date(),
      };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const deleteCategory = async (id: string): Promise<void> => {
    try {
      await getActiveCategory(id);

      await updateDoc(doc(categoriesRef, id), {
        deletedAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const getCategory = async (id: string): Promise<Category | null> => {
    try {
      const snapshot = await getDoc(doc(categoriesRef, id));

      if (!snapshot.exists()) return null;

      const data = snapshot.data();

      if (isDeleted(data)) return null;

      return toCategory(snapshot.id, data);
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listCategories = async (): Promise<Category[]> => {
    try {
      const docs = await getActiveCategories();

      return docs
        .map((category) => toCategory(category.id, category.data()))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  return {
    createCategory,
    updateCategory,
    deleteCategory,
    getCategory,
    listCategories,
  };
}
