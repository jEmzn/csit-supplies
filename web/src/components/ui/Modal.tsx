"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";
import { cn } from "@/lib/cn";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ModalProps {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Prevent closing via backdrop / Esc (e.g. while a request is in flight). */
  busy?: boolean;
  size?: "sm" | "md" | "lg";
  testId?: string;
}

/** In-app dialog (replaces window.alert / confirm). Esc closes, focus is trapped and restored. */
export function Modal({ open, title, onClose, children, footer, busy, size = "md", testId = "modal" }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>("[data-autofocus]") ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === "Tab" && panel) {
        const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (nodes.length === 0) return;
        const firstEl = nodes[0];
        const lastEl = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" data-testid={`${testId}-root`}>
      <div
        className="absolute inset-0 bg-primary-900/60"
        aria-hidden
        onClick={() => !busy && onClose()}
        data-testid={`${testId}-backdrop`}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid={testId}
        className={cn(
          "relative flex max-h-[92vh] w-full flex-col rounded-t-lg bg-surface shadow-pop sm:rounded-lg",
          size === "sm" && "sm:max-w-md",
          size === "md" && "sm:max-w-lg",
          size === "lg" && "sm:max-w-2xl",
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-bold text-primary-800">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => !busy && onClose()}
            aria-label="ปิดหน้าต่าง"
            className="-m-2 rounded-md p-2 text-muted hover:bg-primary-50"
          >
            <span aria-hidden className="text-xl leading-none">&times;</span>
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-3 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Shared confirmation dialog used for cancel / acknowledge / prepare / update status / receive. */
export function ConfirmModal({
  open, title, message, children, confirmLabel = "ยืนยัน", cancelLabel = "กลับ", tone = "primary", loading, onConfirm, onCancel,
}: ConfirmModalProps) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      busy={loading}
      size="sm"
      testId="confirm-modal"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading} data-testid="confirm-modal-cancel">
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            loading={loading}
            data-testid="confirm-modal-confirm"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <p className="text-ink">{message}</p>}
      {children}
    </Modal>
  );
}
