// lib/ids.ts
import { collection, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";

export const ID_PREFIX = {
  category: "CAT",
  tag: "TAG",
  book: "BOOK",
  project: "PRJ",
  goal: "GOAL",
  session: "SES",
} as const;

export type EntityType = keyof typeof ID_PREFIX;

// doc(collection) with no path generates an ID locally, with no network call
export function newId(type: EntityType): string {
  return `${ID_PREFIX[type]}_${doc(collection(db, "_")).id}`;
}

export function isId(type: EntityType, id: string): boolean {
  return new RegExp(`^${ID_PREFIX[type]}_[A-Za-z0-9]{20}$`).test(id);
}
