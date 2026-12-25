"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, ArrowRight, Check, CheckCircle2, FileText, Menu, Plus, Search, Upload } from "lucide-react";
import type { User } from "firebase/auth";
import {
  isFirebaseConfigured,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
} from "@/lib/firebase/client";
import {
  createShareLink,
  deleteUserDocument,
  listUserShares,
  loadUserDocMeta,
  loadUserDocuments,
  revokeShare,
  saveUserDocMeta,
  saveUserDocument,
  syncUserProfile,
  type ShareRecord,
} from "@/lib/firebase/sync";
import { SAMPLE_COMPARISON, SAMPLE_DOCUMENTS, type SampleDocumentBundle } from "@/lib/samples";
import type {
  ChatMessage,
  CompareResult,
  HistoryEntry,
  IngestedDocument,
  OutputLanguage,
  SimplificationMode,
  SimplifiedOutput,
} from "@/lib/types";
import { makeId, makeSimplificationKey } from "@/lib/utils";
import { CommandPalette } from "./CommandPalette";
import { CompareUploadPanel } from "./CompareUploadPanel";
import { CompareView } from "./CompareView";
import { DashboardSidebar, type DashboardView } from "./DashboardSidebar";
import { LibraryTable } from "./LibraryTable";
import { MultiDocChatModal } from "./MultiDocChatModal";
import { SettingsModal } from "./SettingsModal";
import { ThemeToggle } from "./ThemeToggle";
import { ToastHost, type ToastItem } from "./ToastHost";
import { UploadHub } from "./UploadHub";
import { Workspace, type CustomActionItem } from "./Workspace";

const HISTORY_KEY = "plaindoc-history-v1";
const DOC_META_KEY = "plaindoc-doc-meta-v1";
const MAX_HISTORY_ITEMS = 12;

function sanitizeForStorage(entry: HistoryEntry): HistoryEntry {
  return {
    ...entry,
    document: {
      ...entry.document,
      binaryBase64: undefined,
      previewDataUrl: undefined,
      extractedText: entry.document.extractedText.slice(0, 60_000),
    },
  };
}

export function PlainDocApp() {
  const [aiConfigured, setAiConfigured] = useState(true);
  const [modelName, setModelName] = useState<string | null>(null);
  const [maxUploadMb, setMaxUploadMb] = useState(20);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [docMetaMap, setDocMetaMap] = useState<
    Record<
      string,
      {
        checkedActions?: Record<number, boolean>;
        notes?: string;
        customActions?: CustomActionItem[];
      }
    >
  >({});
  const [commandOpen, setCommandOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [multiChatDocs, setMultiChatDocs] = useState<HistoryEntry[] | null>(null);
  const [streamingStage, setStreamingStage] = useState<string | null>(null);
  const [streamingTldr, setStreamingTldr] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userShares, setUserShares] = useState<ShareRecord[]>([]);
  const firebaseReady = isFirebaseConfigured();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [actionFilter, setActionFilter] = useState<"all" | "high" | "dated">("all");
  const [groupActionsByDoc, setGroupActionsByDoc] = useState(false);
  const [globalDragOver, setGlobalDragOver] = useState(false);
  const dragDepthRef = useRef(0);

  const notify = (message: string) => {
    const id = makeId("toast");
    setToasts((prev) => [...prev.slice(-2), { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  };

  const [dashboardView, setDashboardView] = useState<DashboardView>("overview");
  const [addMode, setAddMode] = useState<"simplify" | "compare">("simplify");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [landingMode, setLandingMode] = useState<SimplificationMode>("plain");
  const [landingLanguage, setLandingLanguage] = useState<OutputLanguage>("English");
  const [ingestLoading, setIngestLoading] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);

  const [activeDoc, setActiveDoc] = useState<IngestedDocument | null>(null);
  const [simplifications, setSimplifications] = useState<Record<string, SimplifiedOutput>>({});
  const [activeMode, setActiveMode] = useState<SimplificationMode>("plain");
  const [activeLanguage, setActiveLanguage] = useState<OutputLanguage>("English");
  const [isSamplePreview, setIsSamplePreview] = useState(false);
  const [simplifyLoading, setSimplifyLoading] = useState(false);
  const [simplifyError, setSimplifyError] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [compareState, setCompareState] = useState<{
    docA?: IngestedDocument;
    docB?: IngestedDocument;
    titleA: string;
    titleB: string;
    result: CompareResult | null;
    isSamplePreview: boolean;
    sampleId?: string;
    loading: boolean;
    error: string | null;
  } | null>(null);

  const loadDocMeta = () => {
    try {
      const raw = localStorage.getItem(DOC_META_KEY);
      const parsed = raw
        ? (JSON.parse(raw) as Record<string, { checkedActions?: Record<number, boolean>; notes?: string }>)
        : {};
      setDocMetaMap(parsed && typeof parsed === "object" ? parsed : {});
    } catch {
      setDocMetaMap({});
    }
  };

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((data: { aiConfigured?: boolean; model?: string | null; maxUploadMb?: number }) => {
        if (typeof data.aiConfigured === "boolean") setAiConfigured(data.aiConfigured);
        if (typeof data.model === "string" || data.model === null) setModelName(data.model ?? null);
        if (typeof data.maxUploadMb === "number") setMaxUploadMb(data.maxUploadMb);
      })
      .catch(() => {});

    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as HistoryEntry[];
        if (Array.isArray(parsed)) {
          setHistory(parsed);
        }
      }
    } catch {}
    loadDocMeta();

    // Subscribe to Firebase Auth & hydrate cloud library when signed in
    const unsubscribe = subscribeToAuth(async (u) => {
      setFirebaseUser(u);
      if (!u) {
        setUserShares([]);
        return;
      }
      try {
        const [cloudDocs, cloudMeta, shares] = await Promise.all([
          loadUserDocuments(u.uid),
          loadUserDocMeta(u.uid),
          listUserShares(u.uid).catch(() => []),
        ]);
        if (cloudDocs.length > 0) {
          setHistory((prev) => {
            const byId = new Map<string, HistoryEntry>();
            for (const item of [...prev, ...cloudDocs]) {
              const existing = byId.get(item.document.id);
              if (!existing || new Date(item.updatedAt) > new Date(existing.updatedAt)) {
                byId.set(item.document.id, item);
              }
            }
            const merged = Array.from(byId.values())
              .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
              .slice(0, MAX_HISTORY_ITEMS);
            try {
              localStorage.setItem(HISTORY_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
        if (Object.keys(cloudMeta).length > 0) {
          setDocMetaMap((prev) => {
            const merged = { ...prev, ...cloudMeta };
            try {
              localStorage.setItem(DOC_META_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
        setUserShares(shares);
      } catch {
        // Stay local-first gracefully if Firestore is temporarily unreachable
      }
    });
    return unsubscribe;
  }, []);

  // Global Cmd+K / Ctrl+K command palette shortcut
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSettingsOpen(false);
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleGlobalKey);
    return () => window.removeEventListener("keydown", handleGlobalKey);
  }, []);

  // Global drag-anywhere file drop on dashboard views
  useEffect(() => {
    const allowGlobalDrop = () =>
      !activeDoc &&
      !compareState &&
      !(dashboardView === "add" && addMode === "compare") &&
      !commandOpen &&
      !settingsOpen;

    const hasFiles = (e: DragEvent) =>
      Boolean(e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files"));

    const onDragEnter = (e: DragEvent) => {
      if (!allowGlobalDrop() || !hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setGlobalDragOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!allowGlobalDrop() || !hasFiles(e)) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setGlobalDragOver(false);
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = 0;
      setGlobalDragOver(false);
      if (!allowGlobalDrop()) return;
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void handleUploadFile(file);
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  });

  const handleToggleThemeFromCommand = () => {
    const nextDark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("plaindoc-theme", nextDark ? "dark" : "light");
    } catch {}
    notify(nextDark ? "Switched to dark mode" : "Switched to light mode");
  };

  const handleExportAllJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      history,
      docMeta: docMetaMap,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "plaindoc-backup.json";
    a.click();
    URL.revokeObjectURL(url);
    notify("Backup exported as JSON");
  };

  const handleClearAllLocalData = () => {
    setHistory([]);
    setDocMetaMap({});
    try {
      localStorage.removeItem(HISTORY_KEY);
      localStorage.removeItem(DOC_META_KEY);
    } catch {}
    notify("All local data cleared");
  };

  // Refresh checklist meta whenever returning to dashboard
  useEffect(() => {
    if (!activeDoc && !compareState) {
      loadDocMeta();
    }
  }, [activeDoc, compareState]);

  const { stats, actionProgressMap, pendingActions, categoryBreakdown } = useMemo(() => {
    let words = 0;
    let minutesSaved = 0;
    let openActions = 0;
    const progressMap: Record<string, { done: number; total: number }> = {};
    const pending: Array<{
      docId: string;
      docTitle: string;
      actionIndex?: number;
      customActionId?: string;
      task: string;
      dueDateOrTiming?: string;
      priority: "high" | "medium" | "low";
      entry: HistoryEntry;
    }> = [];
    const catCounts = new Map<string, number>();

    for (const entry of history) {
      words += entry.document.wordCount || 0;
      if (entry.entryType === "comparison") {
        catCounts.set("diff", (catCounts.get("diff") ?? 0) + 1);
        continue;
      }
      const out =
        entry.simplifications[makeSimplificationKey(entry.activeMode, entry.activeLanguage)] ??
        Object.values(entry.simplifications)[0];
      minutesSaved += out?.estimatedReadMinutesSaved ?? 0;
      const cat = out?.detectedCategory ?? "general";
      catCounts.set(cat, (catCounts.get(cat) ?? 0) + 1);

      const items = out?.actionItems ?? [];
      const customItems = docMetaMap[entry.document.id]?.customActions ?? [];
      if (items.length > 0 || customItems.length > 0) {
        const checked = docMetaMap[entry.document.id]?.checkedActions ?? {};
        let done = 0;
        items.forEach((item, idx) => {
          if (checked[idx]) {
            done += 1;
          } else {
            openActions += 1;
            pending.push({
              docId: entry.document.id,
              docTitle: entry.document.title,
              actionIndex: idx,
              task: item.task,
              dueDateOrTiming: item.dueDateOrTiming,
              priority: item.priority,
              entry,
            });
          }
        });
        customItems.forEach((ca) => {
          if (ca.done) {
            done += 1;
          } else {
            openActions += 1;
            pending.push({
              docId: entry.document.id,
              docTitle: entry.document.title,
              customActionId: ca.id,
              task: ca.task,
              priority: ca.priority,
              entry,
            });
          }
        });
        progressMap[entry.document.id] = { done, total: items.length + customItems.length };
      }
    }

    const totalDocs = history.length || 1;
    const breakdown = Array.from(catCounts.entries())
      .map(([category, count]) => ({
        category,
        count,
        pct: Math.round((count / totalDocs) * 100),
      }))
      .sort((a, b) => b.count - a.count);

    return {
      stats: {
        docsCount: history.length,
        words,
        minutesSaved,
        openActions,
      },
      actionProgressMap: progressMap,
      pendingActions: pending,
      categoryBreakdown: breakdown,
    };
  }, [history, docMetaMap]);

  const handleTogglePendingAction = (
    docId: string,
    target: { actionIndex?: number; customActionId?: string }
  ) => {
    setDocMetaMap((prev) => {
      const current = prev[docId] ?? { checkedActions: {}, notes: "", customActions: [] };
      const nextEntry = { ...current };
      if (typeof target.actionIndex === "number") {
        nextEntry.checkedActions = {
          ...(current.checkedActions ?? {}),
          [target.actionIndex]: true,
        };
      } else if (target.customActionId) {
        nextEntry.customActions = (current.customActions ?? []).map((ca) =>
          ca.id === target.customActionId ? { ...ca, done: true } : ca
        );
      }
      const next = { ...prev, [docId]: nextEntry };
      try {
        localStorage.setItem(DOC_META_KEY, JSON.stringify(next));
      } catch {}
      if (firebaseUser) {
        void saveUserDocMeta(firebaseUser.uid, docId, nextEntry).catch(() => {});
      }
      return next;
    });
    notify("Action item marked complete");
  };

  const handleSignIn = async () => {
    const u = await signInWithGoogle();
    await syncUserProfile(u, { defaultMode: landingMode, defaultLanguage: landingLanguage }).catch(
      () => {}
    );
    notify(`Signed in as ${u.displayName || u.email}`);
  };

  const handleSignOut = async () => {
    await signOutUser();
    setFirebaseUser(null);
    setUserShares([]);
    notify("Signed out");
  };

  const handleCreateDocShare = async () => {
    if (!activeDoc) return;
    const out = simplifications[makeSimplificationKey(activeMode, activeLanguage)];
    if (!out) return;
    if (!firebaseReady || !firebaseUser) {
      setSettingsOpen(true);
      notify("Sign in with Google to create shareable links");
      return;
    }
    try {
      const created = await createShareLink({
        ownerId: firebaseUser.uid,
        kind: "document",
        title: activeDoc.title,
        language: activeLanguage,
        mode: activeMode,
        payload: out,
      });
      await navigator.clipboard.writeText(created.url).catch(() => {});
      setUserShares(await listUserShares(firebaseUser.uid).catch(() => userShares));
      notify("Share link copied to clipboard");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not create share link");
    }
  };

  const handleCreateCompareShare = async () => {
    if (!compareState?.result) return;
    if (!firebaseReady || !firebaseUser) {
      setSettingsOpen(true);
      notify("Sign in with Google to create shareable links");
      return;
    }
    try {
      const created = await createShareLink({
        ownerId: firebaseUser.uid,
        kind: "comparison",
        title: `${compareState.titleA} → ${compareState.titleB}`,
        language: activeLanguage,
        payload: {
          titleA: compareState.titleA,
          titleB: compareState.titleB,
          result: compareState.result,
        },
      });
      await navigator.clipboard.writeText(created.url).catch(() => {});
      setUserShares(await listUserShares(firebaseUser.uid).catch(() => userShares));
      notify("Share link copied to clipboard");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not create share link");
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    try {
      await revokeShare(shareId);
      setUserShares((prev) => prev.map((s) => (s.id === shareId ? { ...s, revoked: true } : s)));
      notify("Share link revoked");
    } catch {
      notify("Could not revoke link");
    }
  };

  const handleCopyShareUrl = (shareId: string) => {
    const url = `${window.location.origin}/share/${shareId}`;
    void navigator.clipboard.writeText(url);
    notify("Share link copied");
  };

  const persistHistory = (entry: HistoryEntry) => {
    const clean = sanitizeForStorage(entry);
    setHistory((prev) => {
      const next = [clean, ...prev.filter((item) => item.document.id !== clean.document.id)].slice(
        0,
        MAX_HISTORY_ITEMS
      );
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    if (firebaseUser) {
      void saveUserDocument(firebaseUser.uid, clean).catch(() => {});
    }
  };

  const runSimplify = async (
    doc: IngestedDocument,
    mode: SimplificationMode,
    language: OutputLanguage,
    existingCache: Record<string, SimplifiedOutput> = simplifications,
    existingChat: ChatMessage[] = chatMessages
  ) => {
    const key = makeSimplificationKey(mode, language);
    if (existingCache[key]) {
      setSimplifyError(null);
      return;
    }

    setSimplifyLoading(true);
    setSimplifyError(null);
    setStreamingStage("Reading document…");
    setStreamingTldr(null);
    try {
      const res = await fetch("/api/simplify/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: doc.title,
          mimeType: doc.mimeType,
          extractedText: doc.extractedText,
          binaryBase64: doc.binaryBase64,
          sampleId: doc.sampleId,
          mode,
          language,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string; hint?: string };
        throw new Error(
          errData.hint ? `${errData.error} ${errData.hint}` : errData.error || "Simplification failed."
        );
      }

      if (!res.body) {
        throw new Error("Streaming response was empty.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalOutput: SimplifiedOutput | null = null;
      let samplePreview = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const evt = JSON.parse(line) as {
            type?: string;
            stage?: string;
            tldr?: string;
            output?: SimplifiedOutput;
            isSamplePreview?: boolean;
            error?: string;
          };
          if (evt.type === "status" && evt.stage) {
            setStreamingStage(evt.stage);
          } else if (evt.type === "tldr" && evt.tldr) {
            setStreamingTldr(evt.tldr);
          } else if (evt.type === "error") {
            throw new Error(evt.error || "Simplification failed.");
          } else if (evt.type === "done" && evt.output) {
            finalOutput = evt.output;
            samplePreview = Boolean(evt.isSamplePreview);
          }
        }
      }

      if (!finalOutput) {
        throw new Error("Simplification ended unexpectedly. Please try again.");
      }

      const updatedCache = { ...existingCache, [key]: finalOutput };
      setSimplifications(updatedCache);
      setIsSamplePreview(samplePreview);
      persistHistory({
        document: doc,
        simplifications: updatedCache,
        activeMode: mode,
        activeLanguage: language,
        chatMessages: existingChat,
        isSamplePreview: samplePreview,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setSimplifyError(err instanceof Error ? err.message : "Failed to simplify document.");
    } finally {
      setSimplifyLoading(false);
      setStreamingStage(null);
      setStreamingTldr(null);
    }
  };

  const openDocument = async (doc: IngestedDocument) => {
    setCompareState(null);
    setActiveDoc(doc);
    setSimplifications({});
    setActiveMode(landingMode);
    setActiveLanguage(landingLanguage);
    setIsSamplePreview(false);
    setChatMessages([]);
    setChatError(null);
    setSimplifyError(null);
    await runSimplify(doc, landingMode, landingLanguage, {}, []);
  };

  const handleUploadFile = async (file: File) => {
    setIngestLoading(true);
    setIngestError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/ingest", { method: "POST", body: fd });
      const data = (await res.json()) as { document?: IngestedDocument; error?: string };
      if (!res.ok || !data.document) {
        throw new Error(data.error || "Could not read that file.");
      }
      await openDocument(data.document);
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setIngestLoading(false);
    }
  };

  const handlePasteText = async (text: string, title?: string) => {
    setIngestLoading(true);
    setIngestError(null);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "text", text, title }),
      });
      const data = (await res.json()) as { document?: IngestedDocument; error?: string };
      if (!res.ok || !data.document) {
        throw new Error(data.error || "Could not process pasted text.");
      }
      await openDocument(data.document);
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : "Failed to process text.");
    } finally {
      setIngestLoading(false);
    }
  };

  const handleSubmitUrl = async (url: string) => {
    setIngestLoading(true);
    setIngestError(null);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "url", url }),
      });
      const data = (await res.json()) as { document?: IngestedDocument; error?: string };
      if (!res.ok || !data.document) {
        throw new Error(data.error || "Could not fetch that URL.");
      }
      await openDocument(data.document);
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : "Failed to fetch URL.");
    } finally {
      setIngestLoading(false);
    }
  };

  const runCompare = async (
    docA: IngestedDocument,
    docB: IngestedDocument,
    language: OutputLanguage,
    sampleId?: string
  ) => {
    setCompareState((prev) => (prev ? { ...prev, loading: true, error: null } : null));
    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docA: {
            title: docA.title,
            mimeType: docA.mimeType,
            extractedText: docA.extractedText,
            binaryBase64: docA.binaryBase64,
          },
          docB: {
            title: docB.title,
            mimeType: docB.mimeType,
            extractedText: docB.extractedText,
            binaryBase64: docB.binaryBase64,
          },
          language,
          sampleId,
        }),
      });
      const data = (await res.json()) as {
        result?: CompareResult;
        isSamplePreview?: boolean;
        error?: string;
        hint?: string;
      };
      if (!res.ok || !data.result) {
        throw new Error(data.hint ? `${data.error} ${data.hint}` : data.error || "Comparison failed.");
      }
      const compareResult = data.result;
      setCompareState((prev) =>
        prev
          ? {
              ...prev,
              result: compareResult,
              isSamplePreview: Boolean(data.isSamplePreview),
              loading: false,
            }
          : null
      );
      if (!sampleId) {
        persistHistory({
          document: {
            id: `cmp_${docA.id}_${docB.id}`.slice(0, 48),
            title: `${docA.title} → ${docB.title}`,
            sourceType: "file",
            mimeType: "text/plain",
            wordCount: (docA.wordCount || 0) + (docB.wordCount || 0),
            extractedText: "",
            createdAt: new Date().toISOString(),
          },
          simplifications: {},
          activeMode: "plain",
          activeLanguage: language,
          chatMessages: [],
          isSamplePreview: Boolean(data.isSamplePreview),
          entryType: "comparison",
          comparison: {
            titleA: docA.title,
            titleB: docB.title,
            result: compareResult,
          },
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setCompareState((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : "Comparison failed.",
            }
          : null
      );
    }
  };

  const handleSubmitCompare = async (fileA: File, fileB: File) => {
    setIngestLoading(true);
    setIngestError(null);
    try {
      const uploadOne = async (file: File) => {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/ingest", { method: "POST", body: fd });
        const data = (await res.json()) as { document?: IngestedDocument; error?: string };
        if (!res.ok || !data.document) throw new Error(data.error || `Could not read ${file.name}.`);
        return data.document;
      };
      const [docA, docB] = await Promise.all([uploadOne(fileA), uploadOne(fileB)]);
      setActiveDoc(null);
      setCompareState({
        docA,
        docB,
        titleA: docA.title,
        titleB: docB.title,
        result: null,
        isSamplePreview: false,
        loading: true,
        error: null,
      });
      setActiveLanguage(landingLanguage);
      await runCompare(docA, docB, landingLanguage);
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : "Failed to compare files.");
    } finally {
      setIngestLoading(false);
    }
  };

  const handleOpenSampleCompare = () => {
    setActiveDoc(null);
    setActiveLanguage("English");
    setCompareState({
      titleA: SAMPLE_COMPARISON.titleA,
      titleB: SAMPLE_COMPARISON.titleB,
      result: SAMPLE_COMPARISON.result,
      isSamplePreview: !aiConfigured,
      sampleId: SAMPLE_COMPARISON.id,
      loading: false,
      error: null,
    });
  };

  const handleOpenSample = (sample: SampleDocumentBundle) => {
    const initialCache: Record<string, SimplifiedOutput> = {
      [makeSimplificationKey("eli5", "English")]: sample.precomputed.eli5,
      [makeSimplificationKey("plain", "English")]: sample.precomputed.plain,
      [makeSimplificationKey("executive", "English")]: sample.precomputed.executive,
      [makeSimplificationKey("study", "English")]: sample.precomputed.study,
    };
    setCompareState(null);
    setActiveDoc(sample.document);
    setSimplifications(initialCache);
    setActiveMode(landingMode);
    setActiveLanguage("English");
    setIsSamplePreview(!aiConfigured);
    setChatMessages([]);
    setChatError(null);
    setSimplifyError(null);

    if (landingLanguage !== "English" && aiConfigured) {
      setActiveLanguage(landingLanguage);
      void runSimplify(sample.document, landingMode, landingLanguage, initialCache, []);
    }
  };

  const handleOpenHistory = (entry: HistoryEntry) => {
    if (entry.entryType === "comparison" && entry.comparison) {
      setActiveDoc(null);
      setActiveLanguage(entry.activeLanguage);
      setCompareState({
        titleA: entry.comparison.titleA,
        titleB: entry.comparison.titleB,
        result: entry.comparison.result,
        isSamplePreview: Boolean(entry.isSamplePreview),
        loading: false,
        error: null,
      });
      return;
    }
    setCompareState(null);
    setActiveDoc(entry.document);
    setSimplifications(entry.simplifications);
    setActiveMode(entry.activeMode);
    setActiveLanguage(entry.activeLanguage);
    setIsSamplePreview(Boolean(entry.isSamplePreview));
    setChatMessages(entry.chatMessages ?? []);
    setChatError(null);
    setSimplifyError(null);
  };

  const handleRenameHistory = (id: string, newTitle: string) => {
    setHistory((prev) => {
      const next = prev.map((item) =>
        item.document.id === id
          ? { ...item, document: { ...item.document, title: newTitle } }
          : item
      );
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    notify(`Renamed to "${newTitle}"`);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.document.id !== id);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    if (firebaseUser) {
      void deleteUserDocument(firebaseUser.uid, id).catch(() => {});
    }
    notify("Removed from library");
  };

  const handleClearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {}
    notify("Library cleared");
  };

  const handleModeChange = (nextMode: SimplificationMode) => {
    setActiveMode(nextMode);
    if (activeDoc) {
      void runSimplify(activeDoc, nextMode, activeLanguage, simplifications, chatMessages);
    }
  };

  const handleLanguageChange = (nextLang: OutputLanguage) => {
    setActiveLanguage(nextLang);
    if (activeDoc) {
      void runSimplify(activeDoc, activeMode, nextLang, simplifications, chatMessages);
    }
  };

  const handleAskQuestion = async (question: string) => {
    if (!activeDoc) return;
    const userMsg: ChatMessage = {
      id: makeId("msg"),
      role: "user",
      content: question,
      createdAt: new Date().toISOString(),
    };
    const nextMessages = [...chatMessages, userMsg];
    setChatMessages(nextMessages);
    setChatLoading(true);
    setChatError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: activeDoc.title,
          mimeType: activeDoc.mimeType,
          extractedText: activeDoc.extractedText,
          binaryBase64: activeDoc.binaryBase64,
          question,
          history: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          language: activeLanguage,
        }),
      });
      const data = (await res.json()) as { answer?: string; citations?: string[]; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || "Could not answer that question.");
      }
      const aiMsg: ChatMessage = {
        id: makeId("msg"),
        role: "assistant",
        content: data.answer,
        citations: data.citations,
        createdAt: new Date().toISOString(),
      };
      const updatedChat = [...nextMessages, aiMsg];
      setChatMessages(updatedChat);
      persistHistory({
        document: activeDoc,
        simplifications,
        activeMode,
        activeLanguage,
        chatMessages: updatedChat,
        isSamplePreview,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Failed to ask question.");
    } finally {
      setChatLoading(false);
    }
  };

  const handleExplainSelection = async (selection: string) => {
    if (!activeDoc) throw new Error("No active document.");
    const res = await fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentTitle: activeDoc.title,
        selection,
        surroundingContext: activeDoc.extractedText.slice(0, 3500),
        language: activeLanguage,
      }),
    });
    const data = (await res.json()) as {
      plainMeaning?: string;
      analogy?: string;
      whyItMatters?: string;
      error?: string;
    };
    if (!res.ok || !data.plainMeaning) {
      throw new Error(data.error || "Could not explain this selection.");
    }
    return {
      plainMeaning: data.plainMeaning,
      analogy: data.analogy ?? "",
      whyItMatters: data.whyItMatters ?? "",
    };
  };

  const handleNavigate = (view: DashboardView) => {
    setActiveDoc(null);
    setCompareState(null);
    setIngestError(null);
    setDashboardView(view);
  };

  const inSession = Boolean(activeDoc || compareState);

  const viewMeta: Record<DashboardView, { title: string; subtitle: string }> = {
    overview: {
      title: "Overview",
      subtitle: "Track your simplified documents, time saved, and upcoming reminders.",
    },
    add: {
      title: "Add document",
      subtitle: "Simplify a single document or compare two versions side by side.",
    },
    actions: {
      title: "Pending actions",
      subtitle: "Unchecked reminders and deadlines across all your saved documents.",
    },
    library: {
      title: "Library",
      subtitle: "Documents and comparisons saved across your workspace.",
    },
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Persistent Left Dashboard Sidebar */}
      <DashboardSidebar
        activeView={dashboardView}
        inSession={inSession}
        activeSampleId={compareState?.sampleId ?? activeDoc?.sampleId ?? null}
        historyCount={history.length}
        openActionsCount={stats.openActions}
        user={firebaseUser}
        firebaseConfigured={firebaseReady}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={handleNavigate}
        onOpenSample={handleOpenSample}
        onOpenSampleCompare={handleOpenSampleCompare}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignIn={handleSignIn}
      />

      {/* Right Main Area */}
      <div className="flex min-w-0 flex-1 flex-col h-screen overflow-hidden">
        {compareState ? (
          <CompareView
            titleA={compareState.titleA}
            titleB={compareState.titleB}
            result={compareState.result}
            language={activeLanguage}
            isLoading={compareState.loading}
            error={compareState.error}
            isSamplePreview={compareState.isSamplePreview}
            aiConfigured={aiConfigured}
            onBack={() => setCompareState(null)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onNotify={notify}
            onShareLink={handleCreateCompareShare}
            onLanguageChange={(nextLang) => {
              setActiveLanguage(nextLang);
              if (compareState.docA && compareState.docB) {
                void runCompare(compareState.docA, compareState.docB, nextLang, compareState.sampleId);
              }
            }}
            onRetry={() => {
              if (compareState.docA && compareState.docB) {
                void runCompare(compareState.docA, compareState.docB, activeLanguage, compareState.sampleId);
              }
            }}
          />
        ) : activeDoc ? (
          <Workspace
            document={activeDoc}
            output={simplifications[makeSimplificationKey(activeMode, activeLanguage)] ?? null}
            mode={activeMode}
            language={activeLanguage}
            isLoading={simplifyLoading}
            error={simplifyError}
            isSamplePreview={isSamplePreview}
            aiConfigured={aiConfigured}
            chatMessages={chatMessages}
            chatLoading={chatLoading}
            chatError={chatError}
            onBack={() => setActiveDoc(null)}
            backLabel={dashboardView === "library" ? "Library" : "Overview"}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onNotify={notify}
            streamingStage={streamingStage}
            streamingTldr={streamingTldr}
            onShareLink={handleCreateDocShare}
            onModeChange={handleModeChange}
            onLanguageChange={handleLanguageChange}
            onAskQuestion={handleAskQuestion}
            onExplainSelection={handleExplainSelection}
            onRetrySimplify={() =>
              void runSimplify(activeDoc, activeMode, activeLanguage, simplifications, chatMessages)
            }
          />
        ) : (
          <>
            {/* Dashboard Top Header Bar */}
            <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] cursor-pointer"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate text-sm sm:text-[15px] font-semibold text-[var(--text)]">
                    {viewMeta[dashboardView].title}
                  </h1>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  className="hidden sm:inline-flex h-8 w-52 items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text-subtle)] transition hover:border-[var(--text-muted)] hover:text-[var(--text-muted)] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Search className="h-3.5 w-3.5" />
                    <span>Search or jump…</span>
                  </span>
                  <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 font-mono text-[10px]">
                    ⌘K
                  </kbd>
                </button>
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  aria-label="Search or jump"
                  className="sm:hidden inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
                {dashboardView !== "add" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddMode("simplify");
                      handleNavigate("add");
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--text)] px-3 text-xs font-medium text-[var(--bg)] transition hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add document</span>
                  </button>
                )}
                <div className="lg:hidden">
                  <ThemeToggle />
                </div>
              </div>
            </header>

            {/* Dashboard Scroll Content */}
            <main className="flex-1 overflow-y-auto custom-scroll">
              <div className="p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-5">
              {/* Page subtitle */}
              <div className="flex flex-wrap items-end justify-between gap-2">
                <p className="text-sm text-[var(--text-muted)]">
                  {viewMeta[dashboardView].subtitle}
                </p>
              </div>

              {dashboardView === "overview" && (
                <>
                  {/* KPI Stat Cards */}
                  <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    {[
                      {
                        label: "Saved documents",
                        value: stats.docsCount.toLocaleString(),
                        note: stats.docsCount === 0 ? "Open Library" : "View in Library →",
                        onClick: () => handleNavigate("library"),
                      },
                      {
                        label: "Words processed",
                        value: stats.words.toLocaleString(),
                        note: "Across recent docs",
                      },
                      {
                        label: "Est. time saved",
                        value: `${stats.minutesSaved} min`,
                        note: "Reading time reduced",
                      },
                      {
                        label: "Open action items",
                        value: stats.openActions.toLocaleString(),
                        note: stats.openActions > 0 ? "View pending actions →" : "All caught up",
                        onClick: () => handleNavigate("actions"),
                      },
                    ].map((stat) =>
                      stat.onClick ? (
                        <button
                          key={stat.label}
                          type="button"
                          onClick={stat.onClick}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 sm:px-5 sm:py-4 text-left transition hover:border-[var(--text-muted)] cursor-pointer"
                        >
                          <p className="text-xs font-medium text-[var(--text-subtle)]">
                            {stat.label}
                          </p>
                          <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[var(--text)]">
                            {stat.value}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-subtle)]">{stat.note}</p>
                        </button>
                      ) : (
                        <div
                          key={stat.label}
                          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 sm:px-5 sm:py-4"
                        >
                          <p className="text-xs font-medium text-[var(--text-subtle)]">
                            {stat.label}
                          </p>
                          <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[var(--text)]">
                            {stat.value}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-subtle)]">{stat.note}</p>
                        </div>
                      )
                    )}
                  </section>

                  {/* Main 12-col Dashboard Bento Grid */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
                    {/* Left Primary Column */}
                    <div className="xl:col-span-8 space-y-5">
                      <LibraryTable
                        entries={history}
                        actionProgressMap={actionProgressMap}
                        onOpen={handleOpenHistory}
                        onDelete={handleDeleteHistory}
                        compact
                        onViewAll={() => handleNavigate("library")}
                        quickStartItems={[
                          ...SAMPLE_DOCUMENTS.map((s) => ({
                            label:
                              s.badge === "Legal"
                                ? "Rental lease"
                                : s.badge === "Medical"
                                ? "Lab report"
                                : "Research paper",
                            onClick: () => handleOpenSample(s),
                          })),
                          { label: "Lease diff", onClick: handleOpenSampleCompare },
                        ]}
                      />
                    </div>

                    {/* Right Utility Column */}
                    <div className="xl:col-span-4 space-y-4">
                      {/* Category Breakdown Bar (only when saved docs exist) */}
                      {categoryBreakdown.length > 0 && (
                        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 sm:px-5 py-3.5 space-y-2.5">
                          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                            Document mix
                          </h2>
                          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)] gap-0.5">
                            {categoryBreakdown.map((seg, idx) => (
                              <div
                                key={seg.category}
                                style={{ width: `${Math.max(seg.pct, 6)}%` }}
                                className={
                                  idx === 0
                                    ? "bg-[var(--accent)]"
                                    : idx === 1
                                    ? "bg-[var(--text)]/60"
                                    : "bg-[var(--text-subtle)]/40"
                                }
                                title={`${seg.category}: ${seg.count}`}
                              />
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)] capitalize">
                            {categoryBreakdown.map((seg) => (
                              <span key={seg.category} className="tabular-nums">
                                {seg.category}{" "}
                                <span className="text-[var(--text-subtle)]">{seg.count}</span>
                              </span>
                            ))}
                          </div>
                        </section>
                      )}
                      {/* Examples Panel */}
                      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                        <div className="border-b border-[var(--border)] px-4 sm:px-5 py-3.5">
                          <h2 className="text-sm font-semibold text-[var(--text)]">Try an example</h2>
                          <p className="text-[11px] text-[var(--text-subtle)] mt-0.5">
                            Open pre-loaded demos instantly
                          </p>
                        </div>
                        <div className="divide-y divide-[var(--border)]">
                          {SAMPLE_DOCUMENTS.map((sample) => (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() => handleOpenSample(sample)}
                              className="group flex w-full items-start justify-between gap-3 px-4 sm:px-5 py-3.5 text-left transition hover:bg-[var(--surface-subtle)]/40 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-[13px] font-medium text-[var(--text)] truncate">
                                    {sample.badge === "Legal"
                                      ? "Oakridge Lease"
                                      : sample.badge === "Medical"
                                      ? "Metabolic Lab Panel"
                                      : "Sparse-Route Paper"}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-xs text-[var(--text-subtle)] line-clamp-1">
                                  {sample.subtitle}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                                <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                                  {sample.badge}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-[var(--text-subtle)] group-hover:text-[var(--accent)] transition" />
                              </div>
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={handleOpenSampleCompare}
                            className="group flex w-full items-start justify-between gap-3 px-4 sm:px-5 py-3.5 text-left transition hover:bg-[var(--surface-subtle)]/40 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <span className="text-[13px] font-medium text-[var(--text)] truncate block">
                                Lease Renewal Diff
                              </span>
                              <p className="mt-0.5 text-xs text-[var(--text-subtle)] line-clamp-1">
                                See rent hikes, fee changes &amp; diff summary
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                              <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                                Diff
                              </span>
                              <ArrowRight className="h-3.5 w-3.5 text-[var(--text-subtle)] group-hover:text-[var(--accent)] transition" />
                            </div>
                          </button>
                        </div>
                      </section>
                    </div>
                  </div>
                </>
              )}

              {dashboardView === "add" && (
                <div className="space-y-5">
                  {/* Unified Add Document mode selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-4xl">
                    <button
                      type="button"
                      onClick={() => {
                        setIngestError(null);
                        setAddMode("simplify");
                      }}
                      className={
                        addMode === "simplify"
                          ? "flex items-start gap-3.5 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)]/50 p-4 text-left transition cursor-pointer"
                          : "flex items-start gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--text-muted)] cursor-pointer"
                      }
                    >
                      <span
                        className={
                          addMode === "simplify"
                            ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white dark:text-[var(--bg)]"
                            : "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                        }
                      >
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text)]">
                          Simplify a document
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          Turn a PDF, Word doc, spreadsheet, slide deck, image, text, or link into clear takeaways.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIngestError(null);
                        setAddMode("compare");
                      }}
                      className={
                        addMode === "compare"
                          ? "flex items-start gap-3.5 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)]/50 p-4 text-left transition cursor-pointer"
                          : "flex items-start gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--text-muted)] cursor-pointer"
                      }
                    >
                      <span
                        className={
                          addMode === "compare"
                            ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white dark:text-[var(--bg)]"
                            : "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                        }
                      >
                        <ArrowLeftRight className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text)]">
                          Compare two versions
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          Spot substantive changes, price shifts, and stricter clauses between v1 and v2.
                        </p>
                      </div>
                    </button>
                  </div>

                  {addMode === "simplify" ? (
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                      <div className="xl:col-span-8">
                        <UploadHub
                          mode={landingMode}
                          language={landingLanguage}
                          onModeChange={setLandingMode}
                          onLanguageChange={setLandingLanguage}
                          onSubmitFile={handleUploadFile}
                          onSubmitText={handlePasteText}
                          onSubmitUrl={handleSubmitUrl}
                          isLoading={ingestLoading}
                          error={ingestError}
                          maxUploadMb={maxUploadMb}
                        />
                      </div>
                      <div className="xl:col-span-4 space-y-4">
                        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                          <div className="border-b border-[var(--border)] px-5 py-3">
                            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                              What you&apos;ll get
                            </h2>
                          </div>
                          <ul className="divide-y divide-[var(--border)]/70 px-5 text-xs text-[var(--text-muted)]">
                            {[
                              "Bottom-line TL;DR streamed right away",
                              "Key figures, lab ranges, or timeline",
                              "Section-by-section breakdown & flow map",
                              "Watch-outs & jargon tooltips",
                              "Grounded Q&A with source highlights",
                            ].map((item) => (
                              <li key={item} className="flex items-center gap-2.5 py-2.5">
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </section>
                        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--text-muted)] space-y-1.5">
                          <p className="font-semibold text-[var(--text)]">Supported formats</p>
                          <p className="leading-relaxed">
                            PDF (including scanned), DOCX, PPTX, XLSX, CSV, TXT, MD, HTML, PNG, JPG, WEBP, GIF, and public links.
                          </p>
                        </section>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                      <div className="xl:col-span-8">
                        <CompareUploadPanel
                          language={landingLanguage}
                          onLanguageChange={setLandingLanguage}
                          onSubmitCompare={handleSubmitCompare}
                          isLoading={ingestLoading}
                          error={ingestError}
                          maxUploadMb={maxUploadMb}
                        />
                      </div>
                      <div className="xl:col-span-4">
                        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                          <div className="border-b border-[var(--border)] px-5 py-3.5">
                            <h2 className="text-sm font-semibold text-[var(--text)]">
                              Sample comparison
                            </h2>
                          </div>
                          <div className="p-5 space-y-3">
                            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                              Preview how PlainDoc highlights rent increases, fee additions, and stricter renewal clauses between two lease versions.
                            </p>
                            <button
                              type="button"
                              onClick={handleOpenSampleCompare}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition hover:border-[var(--text-muted)] cursor-pointer"
                            >
                              Open lease comparison
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </section>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {dashboardView === "actions" && (() => {
                const highCount = pendingActions.filter((a) => a.priority === "high").length;
                const datedCount = pendingActions.filter((a) => Boolean(a.dueDateOrTiming)).length;
                const filteredPending = pendingActions.filter((a) => {
                  if (actionFilter === "high") return a.priority === "high";
                  if (actionFilter === "dated") return Boolean(a.dueDateOrTiming);
                  return true;
                });

                const groupedPending: Array<{
                  docId: string;
                  docTitle: string;
                  entry: HistoryEntry;
                  items: typeof filteredPending;
                }> = [];
                if (groupActionsByDoc) {
                  const map = new Map<string, (typeof groupedPending)[number]>();
                  for (const item of filteredPending) {
                    const existing = map.get(item.docId);
                    if (existing) existing.items.push(item);
                    else
                      map.set(item.docId, {
                        docId: item.docId,
                        docTitle: item.docTitle,
                        entry: item.entry,
                        items: [item],
                      });
                  }
                  groupedPending.push(...map.values());
                }

                const renderActionRow = (item: (typeof filteredPending)[number], showDocLink: boolean) => (
                  <div
                    key={`${item.docId}-${item.customActionId ?? item.actionIndex}`}
                    className="flex items-start gap-3 px-4 sm:px-5 py-3.5 transition hover:bg-[var(--surface-subtle)]/35"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleTogglePendingAction(item.docId, {
                          actionIndex: item.actionIndex,
                          customActionId: item.customActionId,
                        })
                      }
                      aria-label={`Mark "${item.task}" complete`}
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[var(--text-subtle)]/50 text-transparent transition hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text)] leading-snug">
                        {item.task}
                      </p>
                      {(showDocLink || item.dueDateOrTiming) && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-subtle)]">
                          {showDocLink && (
                            <button
                              type="button"
                              onClick={() => handleOpenHistory(item.entry)}
                              className="hover:text-[var(--accent)] underline decoration-[var(--border)] underline-offset-2 cursor-pointer"
                            >
                              {item.docTitle}
                            </button>
                          )}
                          {item.dueDateOrTiming && (
                            <span className="tabular-nums">
                              {showDocLink ? `· ${item.dueDateOrTiming}` : item.dueDateOrTiming}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <span
                      className={
                        item.priority === "high"
                          ? "shrink-0 text-[11px] font-medium capitalize text-[var(--danger)]"
                          : item.priority === "medium"
                          ? "shrink-0 text-[11px] font-medium capitalize text-[var(--warn)]"
                          : "shrink-0 text-[11px] font-medium capitalize text-[var(--text-subtle)]"
                      }
                    >
                      {item.priority}
                    </span>
                  </div>
                );

                return (
                  <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 sm:px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-[var(--text)]">
                          All pending actions
                        </h2>
                        <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                          {filteredPending.length}
                        </span>
                      </div>

                      {pendingActions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                            {(
                              [
                                { id: "all", label: "All", count: pendingActions.length },
                                { id: "high", label: "High priority", count: highCount },
                                { id: "dated", label: "With deadline", count: datedCount },
                              ] as const
                            ).map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setActionFilter(f.id)}
                                className={
                                  actionFilter === f.id
                                    ? "inline-flex items-center gap-1 rounded-md bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] cursor-pointer border border-[var(--border)]"
                                    : "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer border border-transparent"
                                }
                              >
                                <span>{f.label}</span>
                                <span className="text-[10px] tabular-nums opacity-75">{f.count}</span>
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setGroupActionsByDoc((prev) => !prev)}
                            className={
                              groupActionsByDoc
                                ? "h-7 rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 text-xs font-medium text-[var(--accent)] cursor-pointer"
                                : "h-7 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                            }
                          >
                            Group by doc
                          </button>
                        </div>
                      )}
                    </div>

                    {pendingActions.length === 0 ? (
                      <div className="px-5 py-12 text-center">
                        <CheckCircle2 className="mx-auto h-6 w-6 text-[var(--ok)] mb-2.5" />
                        <p className="text-sm font-medium text-[var(--text)]">All caught up</p>
                        <p className="mt-1 text-xs text-[var(--text-subtle)]">
                          There are no unchecked action items across your saved documents.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleNavigate("library")}
                          className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--text)] transition hover:border-[var(--text-muted)] cursor-pointer"
                        >
                          Open Library
                        </button>
                      </div>
                    ) : filteredPending.length === 0 ? (
                      <div className="px-5 py-10 text-center">
                        <p className="text-sm font-medium text-[var(--text)]">
                          No matching reminders
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-subtle)]">
                          Switch back to All to see your other pending items.
                        </p>
                      </div>
                    ) : groupActionsByDoc ? (
                      <div className="divide-y divide-[var(--border)]">
                        {groupedPending.map((group) => (
                          <div key={group.docId}>
                            <div className="flex items-center justify-between bg-[var(--bg)]/60 px-4 sm:px-5 py-2 border-b border-[var(--border)]/70">
                              <button
                                type="button"
                                onClick={() => handleOpenHistory(group.entry)}
                                className="text-xs font-semibold text-[var(--text)] hover:text-[var(--accent)] cursor-pointer truncate"
                              >
                                {group.docTitle}
                              </button>
                              <span className="text-[11px] tabular-nums text-[var(--text-subtle)]">
                                {group.items.length} open
                              </span>
                            </div>
                            <div className="divide-y divide-[var(--border)]/70">
                              {group.items.map((item) => renderActionRow(item, false))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border)]">
                        {filteredPending.map((item) => renderActionRow(item, true))}
                      </div>
                    )}
                  </section>
                );
              })()}

              {dashboardView === "library" && (
                <LibraryTable
                  entries={history}
                  actionProgressMap={actionProgressMap}
                  onOpen={handleOpenHistory}
                  onDelete={handleDeleteHistory}
                  onRename={handleRenameHistory}
                  onClearAll={handleClearHistory}
                  onAskAcross={(picked) => setMultiChatDocs(picked)}
                />
              )}
              </div>
            </main>
          </>
        )}
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        history={history}
        onNavigate={handleNavigate}
        onOpenHistory={handleOpenHistory}
        onOpenSample={handleOpenSample}
        onOpenSampleCompare={handleOpenSampleCompare}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleTheme={handleToggleThemeFromCommand}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        aiConfigured={aiConfigured}
        modelName={modelName}
        maxUploadMb={maxUploadMb}
        historyCount={history.length}
        defaultMode={landingMode}
        defaultLanguage={landingLanguage}
        onDefaultModeChange={setLandingMode}
        onDefaultLanguageChange={setLandingLanguage}
        onExportAllJson={handleExportAllJson}
        onClearAllData={handleClearAllLocalData}
        firebaseConfigured={firebaseReady}
        user={firebaseUser}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        shares={userShares}
        onRevokeShare={handleRevokeShare}
        onCopyShareUrl={handleCopyShareUrl}
      />

      <ToastHost
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      <MultiDocChatModal
        open={Boolean(multiChatDocs)}
        onClose={() => setMultiChatDocs(null)}
        documents={multiChatDocs ?? []}
        language={landingLanguage}
      />

      {/* Global drag-anywhere drop overlay */}
      {globalDragOver && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg)]/85 backdrop-blur-xs p-6 pointer-events-none">
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface)]/90 px-12 py-14 text-center shadow-lg">
            <Upload className="h-8 w-8 text-[var(--accent)] mb-3" />
            <p className="text-base font-semibold text-[var(--text)]">Drop file to simplify</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              PDF, Word, slides, spreadsheets, images, or plain text
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
