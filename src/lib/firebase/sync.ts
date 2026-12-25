import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import type {
  CompareResult,
  HistoryEntry,
  OutputLanguage,
  SimplifiedOutput,
  SimplificationMode,
} from "../types";
import { getFirebaseDb } from "./client";

export interface SyncedDocMeta {
  checkedActions?: Record<number, boolean>;
  notes?: string;
  customActions?: Array<{
    id: string;
    task: string;
    priority: "high" | "medium" | "low";
    done?: boolean;
  }>;
  updatedAt?: string;
}

export interface ShareRecord {
  id: string;
  ownerId: string;
  kind: "document" | "comparison";
  title: string;
  language: OutputLanguage;
  mode?: SimplificationMode;
  payload: SimplifiedOutput | { titleA: string; titleB: string; result: CompareResult };
  revoked: boolean;
  createdAt: string;
}

function stripLargeFields(entry: HistoryEntry): Record<string, unknown> {
  const { binaryBase64: _b, previewDataUrl: _p, ...cleanDoc } = entry.document;
  void _b;
  void _p;
  const payload: Record<string, unknown> = {
    title: entry.document.title.slice(0, 300),
    entryType: entry.entryType ?? "document",
    activeMode: entry.activeMode,
    activeLanguage: entry.activeLanguage,
    isSamplePreview: Boolean(entry.isSamplePreview),
    updatedAt: entry.updatedAt,
    document: {
      ...cleanDoc,
      title: entry.document.title.slice(0, 300),
      extractedText: (entry.document.extractedText ?? "").slice(0, 60_000),
    },
    simplifications: entry.simplifications ?? {},
    chatMessages: (entry.chatMessages ?? []).slice(-30),
  };
  if (entry.comparison) {
    payload.comparison = entry.comparison;
  }
  return payload;
}

export async function syncUserProfile(
  user: User,
  defaults: { defaultMode: SimplificationMode; defaultLanguage: OutputLanguage }
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await setDoc(
    doc(db, "users", user.uid),
    {
      displayName: user.displayName ?? "",
      email: user.email ?? "",
      defaultMode: defaults.defaultMode,
      defaultLanguage: defaults.defaultLanguage,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function saveUserDocument(uid: string, entry: HistoryEntry): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await setDoc(
    doc(db, "users", uid, "documents", entry.document.id),
    stripLargeFields(entry),
    { merge: true }
  );
}

export async function loadUserDocuments(uid: string): Promise<HistoryEntry[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const snap = await getDocs(collection(db, "users", uid, "documents"));
  const items: HistoryEntry[] = [];
  snap.forEach((docSnap) => {
    const data = docSnap.data();
    if (!data?.document) return;
    items.push({
      document: data.document,
      simplifications: data.simplifications ?? {},
      activeMode: data.activeMode ?? "plain",
      activeLanguage: data.activeLanguage ?? "English",
      chatMessages: data.chatMessages ?? [],
      isSamplePreview: Boolean(data.isSamplePreview),
      entryType: data.entryType ?? "document",
      comparison: data.comparison ?? undefined,
      updatedAt: data.updatedAt ?? new Date().toISOString(),
    });
  });
  return items.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function deleteUserDocument(uid: string, docId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await deleteDoc(doc(db, "users", uid, "documents", docId));
}

export async function saveUserDocMeta(
  uid: string,
  docId: string,
  meta: SyncedDocMeta
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await setDoc(
    doc(db, "users", uid, "docMeta", docId),
    {
      checkedActions: meta.checkedActions ?? {},
      notes: (meta.notes ?? "").slice(0, 50_000),
      customActions: (meta.customActions ?? []).slice(0, 200),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function loadUserDocMeta(uid: string): Promise<Record<string, SyncedDocMeta>> {
  const db = getFirebaseDb();
  if (!db) return {};
  const snap = await getDocs(collection(db, "users", uid, "docMeta"));
  const map: Record<string, SyncedDocMeta> = {};
  snap.forEach((docSnap) => {
    map[docSnap.id] = docSnap.data() as SyncedDocMeta;
  });
  return map;
}

export async function createShareLink(params: {
  ownerId: string;
  kind: "document" | "comparison";
  title: string;
  language: OutputLanguage;
  mode?: SimplificationMode;
  payload: ShareRecord["payload"];
}): Promise<{ shareId: string; url: string }> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error("Sign in with Firebase configured to create shareable links.");
  }
  const shareId = `sh_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await setDoc(doc(db, "shares", shareId), {
    ownerId: params.ownerId,
    kind: params.kind,
    title: params.title.slice(0, 300),
    language: params.language,
    mode: params.mode ?? "plain",
    payload: params.payload,
    revoked: false,
    createdAt: new Date().toISOString(),
  });
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return { shareId, url: `${origin}/share/${shareId}` };
}

export async function getShareById(shareId: string): Promise<ShareRecord | null> {
  const db = getFirebaseDb();
  if (!db) return null;
  const snap = await getDoc(doc(db, "shares", shareId));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (data.revoked) return null;
  return {
    id: snap.id,
    ownerId: data.ownerId,
    kind: data.kind,
    title: data.title,
    language: data.language,
    mode: data.mode,
    payload: data.payload,
    revoked: Boolean(data.revoked),
    createdAt: data.createdAt,
  };
}

export async function listUserShares(uid: string): Promise<ShareRecord[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const q = query(
    collection(db, "shares"),
    where("ownerId", "==", uid),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  const list: ShareRecord[] = [];
  snap.forEach((docSnap) => {
    const data = docSnap.data();
    list.push({
      id: docSnap.id,
      ownerId: data.ownerId,
      kind: data.kind,
      title: data.title,
      language: data.language,
      mode: data.mode,
      payload: data.payload,
      revoked: Boolean(data.revoked),
      createdAt: data.createdAt,
    });
  });
  return list;
}

export async function revokeShare(shareId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await updateDoc(doc(db, "shares", shareId), { revoked: true });
}
