"use client";

import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  CheckSquare,
  FilePlus2,
  FolderOpen,
  LayoutDashboard,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
} from "lucide-react";
import { SAMPLE_COMPARISON, SAMPLE_DOCUMENTS, type SampleDocumentBundle } from "@/lib/samples";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./ThemeToggle";

export type DashboardView = "overview" | "add" | "library" | "actions";

const SIDEBAR_COLLAPSED_KEY = "plaindoc-sidebar-collapsed-v1";

interface DashboardSidebarProps {
  activeView: DashboardView;
  inSession: boolean;
  activeSampleId?: string | null;
  historyCount: number;
  openActionsCount: number;
  user: User | null;
  firebaseConfigured: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (view: DashboardView) => void;
  onOpenSample: (sample: SampleDocumentBundle) => void;
  onOpenSampleCompare: () => void;
  onOpenSettings: () => void;
  onSignIn: () => Promise<void>;
}

export function DashboardSidebar({
  activeView,
  inSession,
  activeSampleId,
  historyCount,
  openActionsCount,
  user,
  firebaseConfigured,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onOpenSample,
  onOpenSampleCompare,
  onOpenSettings,
  onSignIn,
}: DashboardSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
    } catch {}
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const navItems: Array<{
    id: DashboardView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "add", label: "Add document", icon: FilePlus2 },
    { id: "actions", label: "Pending actions", icon: CheckSquare, badge: openActionsCount || undefined },
    { id: "library", label: "Library", icon: FolderOpen, badge: historyCount || undefined },
  ];

  const handleNav = (view: DashboardView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const userInitial = (user?.displayName?.[0] || user?.email?.[0] || "U").toUpperCase();

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-[var(--surface)] border-r border-[var(--border)] select-none">
      {/* Brand Header */}
      <div
        className={cn(
          "flex h-14 items-center border-b border-[var(--border)] shrink-0",
          isCompact ? "justify-center px-2" : "justify-between px-4"
        )}
      >
        {isCompact ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => handleNav("overview")}
              className="flex items-center gap-2.5 cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--text)] text-[var(--bg)] text-xs font-bold tracking-tight">
                P
              </span>
              <span className="text-[15px] font-semibold tracking-tight text-[var(--text)]">
                PlainDoc
              </span>
            </button>
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-subtle)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {/* Navigation */}
      <div className={cn("flex-1 overflow-y-auto custom-scroll py-4 space-y-6", isCompact ? "px-2" : "px-3")}>
        <nav className="space-y-0.5" aria-label="Dashboard navigation">
          {!isCompact && (
            <p className="px-2.5 mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-subtle)]">
              Workspace
            </p>
          )}
          {navItems.map(({ id, label, icon: Icon, badge }) => {
            const isActive = !inSession && activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNav(id)}
                title={isCompact ? label : undefined}
                aria-label={label}
                className={cn(
                  "flex w-full items-center rounded-lg text-[13px] font-medium transition cursor-pointer",
                  isCompact ? "justify-center h-9 px-0" : "justify-between px-2.5 py-2",
                  isActive
                    ? "bg-[var(--surface-subtle)] text-[var(--text)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]/60 hover:text-[var(--text)]"
                )}
              >
                <span className={cn("flex items-center", !isCompact && "gap-2.5")}>
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-[var(--accent)]" : "text-[var(--text-subtle)]"
                    )}
                  />
                  {!isCompact && label}
                </span>
                {!isCompact && typeof badge === "number" && (
                  <span className="rounded-md bg-[var(--bg)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--text-muted)] border border-[var(--border)]">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick Examples (expanded mode) */}
        {!isCompact && (
          <div className="space-y-0.5">
            <p className="px-2.5 mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-subtle)]">
              Examples
            </p>
            {SAMPLE_DOCUMENTS.map((sample) => {
              const isSampleActive = inSession && activeSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    onOpenSample(sample);
                    onCloseMobile();
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition cursor-pointer",
                    isSampleActive
                      ? "bg-[var(--surface-subtle)] font-medium text-[var(--text)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]/60 hover:text-[var(--text)]"
                  )}
                >
                  <span className="truncate">
                    {sample.badge === "Legal"
                      ? "Rental lease"
                      : sample.badge === "Medical"
                      ? "Lab report"
                      : "Research paper"}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-[10px]",
                      isSampleActive ? "text-[var(--accent)] font-medium" : "text-[var(--text-subtle)]"
                    )}
                  >
                    {sample.badge}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                onOpenSampleCompare();
                onCloseMobile();
              }}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition cursor-pointer",
                inSession && activeSampleId === SAMPLE_COMPARISON.id
                  ? "bg-[var(--surface-subtle)] font-medium text-[var(--text)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]/60 hover:text-[var(--text)]"
              )}
            >
              <span className="truncate">Lease diff</span>
              <span
                className={cn(
                  "shrink-0 text-[10px]",
                  inSession && activeSampleId === SAMPLE_COMPARISON.id
                    ? "text-[var(--accent)] font-medium"
                    : "text-[var(--text-subtle)]"
                )}
              >
                Diff
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom User Account Footer */}
      <div
        className={cn(
          "border-t border-[var(--border)] py-3 shrink-0",
          isCompact ? "flex flex-col items-center gap-2 px-2" : "px-3 space-y-2"
        )}
      >
        {isCompact ? (
          <>
            {user ? (
              <button
                type="button"
                onClick={onOpenSettings}
                title={user.displayName || user.email || "Account & settings"}
                aria-label="Account and settings"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-xs font-semibold text-[var(--accent)] overflow-hidden cursor-pointer"
              >
                {user.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.photoURL} alt="" className="h-full w-full object-cover" />
                ) : (
                  userInitial
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (firebaseConfigured ? void onSignIn() : onOpenSettings())}
                title="Sign in"
                aria-label="Sign in"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:border-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
              </button>
            )}
            <ThemeToggle />
          </>
        ) : user ? (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenSettings();
                onCloseMobile();
              }}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 -ml-1 text-left transition hover:bg-[var(--surface-subtle)] cursor-pointer"
              title="Account & workspace settings"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-xs font-semibold text-[var(--accent)] overflow-hidden">
                {user.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.photoURL} alt="" className="h-full w-full object-cover" />
                ) : (
                  userInitial
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--text)]">
                  {user.displayName || "Account"}
                </p>
                <p className="truncate text-[11px] text-[var(--text-subtle)]">{user.email}</p>
              </div>
            </button>
            <ThemeToggle />
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                if (firebaseConfigured) {
                  void onSignIn();
                } else {
                  onOpenSettings();
                }
                onCloseMobile();
              }}
              className="flex w-full h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--text)] px-3 text-xs font-medium text-[var(--bg)] transition hover:opacity-90 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign in</span>
            </button>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  onOpenSettings();
                  onCloseMobile();
                }}
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Settings</span>
              </button>
              <ThemeToggle />
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent collapsible sidebar */}
      <aside
        className={cn(
          "no-print hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-150",
          collapsed ? "w-[60px]" : "w-[236px]"
        )}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Mobile slide-over drawer (always expanded) */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[260px] max-w-[85vw] h-full shadow-xl">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
