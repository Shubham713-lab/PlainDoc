"use client";

import { useEffect, useState } from "react";
import { Download, Link2, LogIn, LogOut, Trash2, X } from "lucide-react";
import type { User } from "firebase/auth";
import type { ShareRecord } from "@/lib/firebase/sync";
import {
  OUTPUT_LANGUAGES,
  SIMPLIFICATION_MODES,
  type OutputLanguage,
  type SimplificationMode,
} from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";
import { DropdownMenu } from "./DropdownMenu";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  aiConfigured: boolean;
  modelName: string | null;
  maxUploadMb: number;
  historyCount: number;
  defaultMode: SimplificationMode;
  defaultLanguage: OutputLanguage;
  onDefaultModeChange: (mode: SimplificationMode) => void;
  onDefaultLanguageChange: (language: OutputLanguage) => void;
  onExportAllJson: () => void;
  onClearAllData: () => void;
  firebaseConfigured: boolean;
  user: User | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  shares: ShareRecord[];
  onRevokeShare: (shareId: string) => Promise<void>;
  onCopyShareUrl: (shareId: string) => void;
}

function measureLocalStorageBytes(): number {
  if (typeof window === "undefined") return 0;
  try {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("plaindoc-")) {
        total += (key.length + (localStorage.getItem(key)?.length ?? 0)) * 2;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

export function SettingsModal({
  open,
  onClose,
  aiConfigured,
  modelName,
  maxUploadMb,
  historyCount,
  defaultMode,
  defaultLanguage,
  onDefaultModeChange,
  onDefaultLanguageChange,
  onExportAllJson,
  onClearAllData,
  firebaseConfigured,
  user,
  onSignIn,
  onSignOut,
  shares,
  onRevokeShare,
  onCopyShareUrl,
}: SettingsModalProps) {
  const [storageBytes, setStorageBytes] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStorageBytes(measureLocalStorageBytes());
    setConfirmReset(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace settings"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--text)]">Workspace settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-[var(--border)] text-xs max-h-[75vh] overflow-y-auto custom-scroll">
          {/* Account & Cloud Sync (Firebase) */}
          <div className="p-5 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              Account &amp; cloud sync
            </p>
            {!firebaseConfigured ? (
              <p className="text-[11px] leading-relaxed text-[var(--text-subtle)]">
                Add <code className="font-mono text-[var(--text)]">NEXT_PUBLIC_FIREBASE_*</code>{" "}
                values in <code className="font-mono">.env.local</code> (and Netlify env vars) to enable Google Sign-In, cross-device Firestore sync, and shareable links.
              </p>
            ) : user ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--text)]">
                      {user.displayName || "Signed in"}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-subtle)]">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setAuthBusy(true);
                      setAuthError(null);
                      try {
                        await onSignOut();
                      } catch (err) {
                        setAuthError(err instanceof Error ? err.message : "Sign out failed.");
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <LogOut className="h-3 w-3" />
                    Sign out
                  </button>
                </div>

                {shares.filter((s) => !s.revoked).length > 0 && (
                  <div className="pt-2 border-t border-[var(--border)]/70 space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
                      Active share links
                    </p>
                    {shares
                      .filter((s) => !s.revoked)
                      .slice(0, 5)
                      .map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="truncate text-[var(--text)]">{s.title}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onCopyShareUrl(s.id)}
                              className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              <Link2 className="h-3 w-3" />
                              Copy
                            </button>
                            <button
                              type="button"
                              onClick={() => void onRevokeShare(s.id)}
                              className="text-[var(--text-subtle)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              Revoke
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthBusy(true);
                  setAuthError(null);
                  try {
                    await onSignIn();
                  } catch (err) {
                    setAuthError(err instanceof Error ? err.message : "Could not sign in.");
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="inline-flex h-8 items-center gap-2 rounded-lg bg-[var(--text)] px-3.5 font-medium text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
                {authBusy ? "Signing in…" : "Sign in with Google"}
              </button>
            )}
            {authError && <p className="text-[11px] text-[var(--danger)]">{authError}</p>}
          </div>

          {/* AI Connection Status */}
          <div className="p-5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              AI engine
            </p>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Status</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text)]">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    aiConfigured ? "bg-[var(--ok)]" : "bg-[var(--warn)]"
                  )}
                />
                {aiConfigured ? "Live AI ready" : "Preview mode (no API key)"}
              </span>
            </div>
            {modelName && (
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Model</span>
                <code className="font-mono text-[11px] text-[var(--text)]">{modelName}</code>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Upload limit</span>
              <span className="tabular-nums text-[var(--text)]">{maxUploadMb} MB per file</span>
            </div>
          </div>

          {/* Defaults */}
          <div className="p-5 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              Defaults for new documents
            </p>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[var(--text-muted)]">Reading style</span>
              <DropdownMenu
                value={defaultMode}
                options={SIMPLIFICATION_MODES.map((m) => ({
                  value: m.id,
                  label: m.label,
                  description: m.description,
                }))}
                onChange={onDefaultModeChange}
                ariaLabel="Default reading style"
                compact
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[var(--text-muted)]">Output language</span>
              <DropdownMenu
                value={defaultLanguage}
                options={OUTPUT_LANGUAGES.map((lang) => ({ value: lang, label: lang }))}
                onChange={onDefaultLanguageChange}
                ariaLabel="Default output language"
                compact
              />
            </div>
          </div>

          {/* Local Storage & Data */}
          <div className="p-5 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-subtle)]">
              Local data &amp; privacy
            </p>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Saved items</span>
              <span className="tabular-nums text-[var(--text)]">{historyCount} documents</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Browser storage used</span>
              <span className="tabular-nums text-[var(--text)]">{formatBytes(storageBytes)}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-subtle)]">
              Documents are processed ephemerally on the server. Saved summaries, checklists, and notes stay solely in this browser.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onExportAllJson}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-medium text-[var(--text)] transition hover:border-[var(--text-muted)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
                Export backup (.json)
              </button>

              {confirmReset ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllData();
                      setStorageBytes(0);
                      setConfirmReset(false);
                    }}
                    className="h-8 rounded-lg bg-[var(--danger)] px-3 font-medium text-white hover:opacity-90 cursor-pointer"
                  >
                    Confirm erase
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-8 rounded-lg border border-[var(--border)] px-2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-medium text-[var(--text-muted)] transition hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear local data
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
