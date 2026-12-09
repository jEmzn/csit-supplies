"use client";

import { FEEDBACK_TEXT } from "@/constants/feedback";
import { LAYOUT_TEXT } from "@/constants/layout";
import { createContext, useContext, useId, useMemo, type ReactNode } from "react";
import { Bell, CheckCircle2, CircleAlert, Info, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/shadcn/button";
import { Toaster } from "@/components/ui/shadcn/sonner";
import { cn } from "@/lib/cn";

type ToastKind = "success" | "error" | "info";
type ToastApi = Record<ToastKind, (message: string) => void> & {
  incoming: (title: string, keywords: string, onOpen: () => void) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const feedbackIcon = { success: CheckCircle2, error: CircleAlert, info: Info };
const cardStyle = "flex w-full items-center gap-3 rounded-xl border border-line bg-white/90 p-4 text-sm text-ink shadow-pop backdrop-blur-sm";

function DismissToast({ id }: { id: string | number }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="-my-1 -me-1 size-8 shrink-0"
      aria-label={FEEDBACK_TEXT.dismissToast}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => toast.dismiss(id)}
    >
      <X aria-hidden />
    </Button>
  );
}

export function ToastProvider({ children, duration = 5000 }: { children: ReactNode; duration?: number }) {
  const toasterId = useId();
  const incomingId = `${toasterId}-incoming`;
  const api = useMemo<ToastApi>(() => {
    const show = (kind: ToastKind, message: string) => {
      const Icon = feedbackIcon[kind];
      toast.custom((id) => (
        <div
          role={kind === "error" ? "alert" : "status"}
          data-testid="toast"
          data-kind={kind}
          className={cardStyle}
        >
          <Icon aria-hidden className={cn("size-5 shrink-0", kind === "error" ? "text-danger-600" : kind === "success" ? "text-success-700" : "text-primary")} />
          <span className="flex-1">{message}</span>
          <DismissToast id={id} />
        </div>
      ), { toasterId, duration: duration > 0 ? duration : Infinity, unstyled: true });
    };
    return {
      success: (message) => show("success", message),
      error: (message) => show("error", message),
      info: (message) => show("info", message),
      incoming: (title, keywords, onOpen) => {
        toast.custom((id) => (
          <div className={cn(cardStyle, "gap-2 border-s-4 border-s-accent-500 py-2 pe-2 ps-3")} data-testid="incoming-toast">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-100 text-primary">
              <Bell className="size-4" aria-hidden />
            </span>
            <button
              type="button"
              className="min-w-0 flex-1 rounded-md p-1 text-start hover:bg-primary-50"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => {
                toast.dismiss(id);
                onOpen();
              }}
            >
              <span className="block font-semibold text-primary">{title}</span>
              <span className="block truncate text-muted">{keywords}</span>
            </button>
            <DismissToast id={id} />
          </div>
        ), { toasterId: incomingId, duration: duration > 0 ? duration + 1500 : Infinity, unstyled: true });
      },
    };
  }, [duration, incomingId, toasterId]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Toaster
        id={toasterId}
        position="top-center"
        offset={{ top: "50dvh" }}
        mobileOffset={{ top: "50dvh", left: 12, right: 12 }}
        visibleToasts={1}
        toastOptions={{ classNames: { toast: "centered-feedback-toast" } }}
      />
      <Toaster
        id={incomingId}
        position="top-right"
        offset={{ top: "calc(var(--app-header-height) + 12px)", right: 16 }}
        mobileOffset={{ top: "calc(var(--app-header-height) + 8px)", left: 12, right: 12 }}
        visibleToasts={2}
        containerAriaLabel={LAYOUT_TEXT.notifications}
        hotkey={["altKey", "shiftKey", "KeyN"]}
      />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error(FEEDBACK_TEXT.missingToastProvider);
  return ctx;
}
