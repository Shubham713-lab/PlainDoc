"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DropdownOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
}

interface DropdownMenuProps<T extends string = string> {
  value: T;
  options: readonly DropdownOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  align?: "left" | "right";
  placement?: "bottom" | "top";
  compact?: boolean;
  className?: string;
  menuClassName?: string;
}

export function DropdownMenu<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  align = "right",
  placement = "bottom",
  compact = false,
  className,
  menuClassName,
}: DropdownMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={rootRef} className={cn("relative shrink-0", className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md border text-xs font-medium whitespace-nowrap transition cursor-pointer",
          compact ? "h-7 px-2" : "h-8 px-2.5",
          open
            ? "border-[var(--text-muted)] bg-[var(--surface-subtle)] text-[var(--text)]"
            : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--text-muted)]"
        )}
      >
        <span>{selected?.label ?? value}</span>
        <ChevronDown
          className={cn(
            "h-3 w-3 text-[var(--text-subtle)] transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            "absolute z-40 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-md text-xs max-h-64 overflow-y-auto custom-scroll",
            align === "right" ? "right-0" : "left-0",
            placement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
            options.some((o) => o.description) ? "w-56" : "w-44",
            menuClassName
          )}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-start justify-between gap-2 rounded-md px-2.5 text-left transition cursor-pointer",
                  opt.description ? "py-2" : "py-1.5 items-center",
                  active
                    ? "bg-[var(--surface-subtle)] text-[var(--text)] font-medium"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]/60 hover:text-[var(--text)]"
                )}
              >
                <div className="min-w-0">
                  <div className={cn("truncate", opt.description && "font-medium text-[var(--text)]")}>
                    {opt.label}
                  </div>
                  {opt.description && (
                    <div className="mt-0.5 text-[11px] font-normal text-[var(--text-subtle)] leading-snug">
                      {opt.description}
                    </div>
                  )}
                </div>
                {active && (
                  <Check
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 text-[var(--accent)]",
                      opt.description && "mt-0.5"
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
