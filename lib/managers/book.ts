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
} from "firebase/firestore";
import { normalizeColor as normalizeHexColor } from "@/lib/colors";
import { db } from "@/lib/firebase";
import { newId } from "@/lib/id";

export type Book = {
  id: string;
  name: string;
  authors: string[];
  color?: string;
  lastUsedAt: Date | null;
  createdAt: Date;
  modifiedAt: Date;
  deletedAt: Date | null;
};

export type CreateBookInput = {
  name: string;
  authors: string[];
  color?: string;
};

export type UpdateBookInput = {
  name?: string;
  authors?: string[];
  color?: string | null;
};

export type ListBooksOptions = {
  sortBy?: "name" | "lastUsed";
  search?: string;
};

export type BookErrorCode =
  "validation" | "not-found" | "permission-denied" | "network" | "unknown";

export class BookError extends Error {
  constructor(
    public code: BookErrorCode,
    message: string,
    public field?: "name" | "authors" | "color",
  ) {
    super(message);
    this.name = "BookError";
  }
}

export type BookManager = {
  createBook: (input: CreateBookInput) => Promise<Book>;
  updateBook: (id: string, input: UpdateBookInput) => Promise<Book>;
  deleteBook: (id: string) => Promise<void>;
  getBook: (id: string) => Promise<Book | null>;
  listBooks: (options?: ListBooksOptions) => Promise<Book[]>;
  listRecentBooks: (limitCount?: number) => Promise<Book[]>;
};

const MAX_AUTHORS = 10;

function mapFirebaseError(err: unknown): BookError {
  if (err instanceof BookError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "permission-denied":
        return new BookError(
          "permission-denied",
          "You do not have permission to perform this action.",
        );
      case "unavailable":
      case "deadline-exceeded":
        return new BookError(
          "network",
          "Network error. Check your connection and try again.",
        );
      case "not-found":
        return new BookError("not-found", "Book not found.");
    }
  }

  return new BookError("unknown", "Something went wrong. Please try again.");
}

function normalizeName(name: unknown): string {
  const trimmed = typeof name === "string" ? name.trim() : "";

  if (trimmed.length < 1 || trimmed.length > 64) {
    throw new BookError("validation", "Name must be 1-64 characters.", "name");
  }

  return trimmed;
}

function normalizeColor(color: unknown): string {
  const value = normalizeHexColor(color);

  if (value === null) {
    throw new BookError(
      "validation",
      "Color must be a hex value like #RRGGBB.",
      "color",
    );
  }

  return value;
}

function normalizeAuthors(authors: unknown): string[] {
  if (!Array.isArray(authors)) {
    throw new BookError("validation", "Authors must be a list.", "authors");
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const author of authors) {
    if (typeof author !== "string") {
      throw new BookError(
        "validation",
        "Each author must be a string.",
        "authors",
      );
    }

    const trimmed = author.trim();

    if (trimmed.length === 0) continue;

    if (trimmed.length > 64) {
      throw new BookError(
        "validation",
        "Each author must be 1-64 characters.",
        "authors",
      );
    }

    const key = trimmed.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);
    normalized.push(trimmed);
  }

  if (normalized.length < 1 || normalized.length > MAX_AUTHORS) {
    throw new BookError(
      "validation",
      `Authors must contain 1-${MAX_AUTHORS} items.`,
      "authors",
    );
  }

  return normalized;
}

function toDate(value: unknown): Date {
  return value instanceof Timestamp ? value.toDate() : new Date(0);
}

function toBook(id: string, data: DocumentData): Book {
  const book: Book = {
    id,
    name: typeof data.name === "string" ? data.name : "",
    authors: Array.isArray(data.authors)
      ? data.authors.filter(
          (author): author is string => typeof author === "string",
        )
      : [],
    lastUsedAt:
      data.lastUsedAt instanceof Timestamp ? data.lastUsedAt.toDate() : null,
    createdAt: toDate(data.createdAt),
    modifiedAt: toDate(data.modifiedAt),
    deletedAt:
      data.deletedAt instanceof Timestamp ? data.deletedAt.toDate() : null,
  };

  if (typeof data.color === "string") book.color = data.color;

  return book;
}

function isDeleted(data: DocumentData): boolean {
  return data.deletedAt !== null && data.deletedAt !== undefined;
}

function matchesSearch(book: Book, search: string): boolean {
  const target = search.toLowerCase();

  return (
    book.name.toLowerCase().includes(target) ||
    book.authors.some((author) => author.toLowerCase().includes(target))
  );
}

export function createBookManager(uid: string): BookManager {
  const ownerId = typeof uid === "string" ? uid.trim() : "";

  if (!ownerId) {
    throw new BookError("validation", "User id is required.");
  }

  const booksRef = collection(db, "users", ownerId, "books");

  const createBook = async (input: CreateBookInput): Promise<Book> => {
    const name = normalizeName(input?.name);
    const authors = normalizeAuthors(input?.authors);
    const color =
      input?.color === undefined ? undefined : normalizeColor(input.color);

    try {
      const id = newId("book");
      const now = new Date();

      await setDoc(doc(booksRef, id), {
        name,
        authors,
        ...(color !== undefined ? { color } : {}),
        lastUsedAt: null,
        createdAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
        deletedAt: null,
      });

      return {
        id,
        name,
        authors,
        ...(color !== undefined ? { color } : {}),
        lastUsedAt: null,
        createdAt: now,
        modifiedAt: now,
        deletedAt: null,
      };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const updateBook = async (
    id: string,
    input: UpdateBookInput,
  ): Promise<Book> => {
    const name =
      input?.name === undefined ? undefined : normalizeName(input.name);
    const authors =
      input?.authors === undefined
        ? undefined
        : normalizeAuthors(input.authors);
    const colorProvided = input?.color !== undefined;
    const color = colorProvided
      ? input.color === null
        ? null
        : normalizeColor(input.color)
      : undefined;

    try {
      return await runTransaction(db, async (transaction) => {
        const bookRef = doc(booksRef, id);
        const snapshot = await transaction.get(bookRef);

        if (!snapshot.exists() || isDeleted(snapshot.data())) {
          throw new BookError("not-found", "Book not found.");
        }

        const existing = toBook(id, snapshot.data());
        const nextName = normalizeName(name ?? existing.name);
        const nextAuthors = normalizeAuthors(authors ?? existing.authors);
        const nextColor = colorProvided
          ? (color ?? undefined)
          : existing.color === undefined
            ? undefined
            : normalizeColor(existing.color);

        transaction.update(bookRef, {
          name: nextName,
          authors: nextAuthors,
          ...(colorProvided
            ? { color: nextColor === undefined ? deleteField() : nextColor }
            : {}),
          modifiedAt: serverTimestamp(),
        });

        return {
          id: existing.id,
          name: nextName,
          authors: nextAuthors,
          ...(nextColor !== undefined ? { color: nextColor } : {}),
          lastUsedAt: existing.lastUsedAt,
          createdAt: existing.createdAt,
          modifiedAt: new Date(),
          deletedAt: existing.deletedAt,
        };
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const deleteBook = async (id: string): Promise<void> => {
    try {
      await runTransaction(db, async (transaction) => {
        const bookRef = doc(booksRef, id);
        const snapshot = await transaction.get(bookRef);

        if (!snapshot.exists() || isDeleted(snapshot.data())) {
          throw new BookError("not-found", "Book not found.");
        }

        transaction.update(bookRef, {
          deletedAt: serverTimestamp(),
          modifiedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const getBook = async (id: string): Promise<Book | null> => {
    try {
      const snapshot = await getDoc(doc(booksRef, id));

      if (!snapshot.exists()) return null;
      if (isDeleted(snapshot.data())) return null;

      return toBook(snapshot.id, snapshot.data());
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listBooks = async ({
    sortBy = "name",
    search,
  }: ListBooksOptions = {}): Promise<Book[]> => {
    if (sortBy !== "name" && sortBy !== "lastUsed") {
      throw new BookError("validation", "Sort must be name or lastUsed.");
    }

    if (search !== undefined && typeof search !== "string") {
      throw new BookError("validation", "Search must be a string.");
    }

    try {
      const constraints: QueryConstraint[] = [where("deletedAt", "==", null)];

      if (sortBy === "lastUsed") {
        constraints.push(orderBy("lastUsedAt", "desc"));
      }

      const snapshot = await getDocs(query(booksRef, ...constraints));
      let books = snapshot.docs.map((book) => toBook(book.id, book.data()));

      if (sortBy === "name") {
        books = books.sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
        );
      }

      const term = search?.trim();

      if (term) {
        books = books.filter((book) => matchesSearch(book, term));
      }

      return books;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listRecentBooks = async (limitCount = 10): Promise<Book[]> => {
    if (!Number.isInteger(limitCount) || limitCount < 1) {
      throw new BookError("validation", "Limit must be a positive integer.");
    }

    try {
      const snapshot = await getDocs(
        query(
          booksRef,
          where("deletedAt", "==", null),
          where("lastUsedAt", "!=", null),
          orderBy("lastUsedAt", "desc"),
          limit(limitCount),
        ),
      );

      return snapshot.docs.map((book) => toBook(book.id, book.data()));
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  return {
    createBook,
    updateBook,
    deleteBook,
    getBook,
    listBooks,
    listRecentBooks,
  };
}

/**
 * Security Rules note:
 * `color` is optional, must be a string matching '^#[0-9A-F]{6}$' when
 * present, and must not be required on create.
 *
 * Indexes: unchanged. No new indexes are needed.
 */
